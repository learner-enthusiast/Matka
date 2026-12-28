import { randomUUID } from "node:crypto";
import {
  paths,
  type IngestRequest,
  type InterventionRequest,
  type RegisterRequest,
  type ReportRequest,
  type RunEvent,
  type ServerFrame,
  type SessionAgent,
} from "@matka/protocol";
import { WebSocket } from "ws";
import type { buildHarness } from "./harness.ts";

type Harness = ReturnType<typeof buildHarness>;
export const permission: Extract<InterventionRequest, { kind: "permission" }> =
  {
    kind: "permission",
    category: "shell",
    detail: "touch made.txt",
    allowed: ["approve", "deny"],
  };
export const question: InterventionRequest = {
  kind: "question",
  questions: [
    { text: "Which color?", options: [{ label: "Red" }], multiple: false },
  ],
};
export const until = async <T>(
  read: () => T | Promise<T>,
  label = "condition",
  ms = 5_000,
): Promise<NonNullable<Exclude<T, false>>> => {
  const end = Date.now() + ms;
  for (;;) {
    const value = await read();
    if (value) return value as NonNullable<Exclude<T, false>>;
    if (Date.now() > end) throw new Error(`Timed out: ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
};

/** A paired machine that speaks the contract, without a daemon. */
export async function device(harness: Harness, owner: string) {
  const { token, body } = await harness.pair(owner);
  const call = async (path: string, request: unknown, credential = token) => {
    const response = await harness.post(
      path,
      request,
      harness.bearer(credential),
    );
    return {
      http: response.status,
      body: (await response.json()) as Record<string, unknown>,
    };
  };
  const remote = (enabled: boolean) => call(paths.remote, { v: 1, enabled });
  const runs = new Map<string, IngestRequest["run"]>();
  async function run(agent: SessionAgent = "claude_code") {
    const id = randomUUID();
    const at = new Date().toISOString();
    const identity = { id, agent, agentSessionId: randomUUID(), startedAt: at };
    runs.set(id, identity);
    const result = await call(paths.events, {
      v: 1,
      run: identity,
      events: [
        {
          ...{ id: randomUUID(), seq: "1", occurredAt: at, status: "working" },
          event: { type: "tracking.started" },
        },
      ],
    });
    if (result.http !== 200) throw new Error("run was not stored");
    return id;
  }
  /** Events after the first one. */
  async function send(runId: string, bodies: RunEvent["event"][]) {
    const result = await call(paths.events, {
      ...{ v: 1, run: runs.get(runId) },
      events: bodies.map((event, index) => ({
        ...{ id: randomUUID(), seq: String(index + 2) },
        ...(event.type.startsWith("tracking.") ? {} : { hook: "SessionStart" }),
        occurredAt: new Date().toISOString(),
        status: event.type === "session.ended" ? "ended" : "working",
        event,
      })),
    });
    if (result.http !== 200) throw new Error("events were not stored");
  }
  const register = (
    runId: string,
    changes: Partial<RegisterRequest> = {},
    credential = token,
  ) =>
    call(
      paths.interventions,
      {
        ...{ v: 1, id: randomUUID(), runId, request: permission },
        ...{ ttlSeconds: 60, ...changes },
      },
      credential,
    );
  type Report = ReportRequest extends infer R
    ? R extends { v: 1 }
      ? Omit<R, "v">
      : never
    : never;
  const report = (request: Report) => call(paths.report, { v: 1, ...request });
  const end = (runId: string, reason = "unshared") =>
    call(paths.endRun, {
      ...{ v: 1, runId, reason, endedAt: new Date().toISOString() },
    });
  /** An open question of a new or given run. */
  async function ask(
    options: { runId?: string } & Partial<RegisterRequest> = {},
  ) {
    const { runId = await run(), ...changes } = options;
    const id = randomUUID();
    const result = await register(runId, { id, ...changes });
    if (result.http !== 200) throw new Error(JSON.stringify(result.body));
    return { id, runId };
  }
  const deviceId = (body["device"] as { id: string }).id;
  return {
    ...{ token, deviceId, call, remote, run, register, report, end, ask, send },
  };
}

export type Client = Awaited<ReturnType<typeof connectSocket>>;
export async function connectSocket(
  origin: string,
  token: string,
  headers: Record<string, string> = {},
  localAddress?: string,
) {
  const socket = new WebSocket(origin.replace("http", "ws") + paths.socket, {
    headers: { authorization: `Bearer ${token}`, ...headers },
    perMessageDeflate: false,
    ...(localAddress ? { localAddress } : {}),
  });
  const frames: ServerFrame[] = [];
  let closed: number | undefined;
  let refused: number | undefined;
  socket.on("message", (data: Buffer) =>
    frames.push(JSON.parse(data.toString("utf8")) as ServerFrame),
  );
  socket.on("close", (code) => (closed = code));
  socket.on("error", () => undefined);
  socket.on("unexpected-response", (request, response) => {
    refused = response.statusCode;
    request.destroy();
  });
  await until(
    () => frames.length || closed !== undefined || refused !== undefined,
    "socket",
  );
  return {
    socket,
    frames,
    closed: () => closed,
    refused: () => refused,
    sync: (ids: string[]) => {
      socket.send(JSON.stringify({ v: 1, type: "sync", ids }));
    },
    decisions: () => frames.filter((frame) => frame.type === "decision"),
    close: () => {
      socket.terminate();
    },
  };
}
