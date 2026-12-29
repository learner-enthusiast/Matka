import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import {
  ingestRequestSchema,
  paths,
  type IngestResponse,
  type RunEvent,
} from "@matka/protocol";
import { beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { ApiError, createApi } from "../src/auth/api.ts";
import type { Credentials } from "../src/auth/store.ts";
import { StorageError } from "../src/local/files.ts";
import { Outbox } from "../src/sync/outbox.ts";
import { accountKey } from "../src/sync/account.ts";
import { Uploader } from "../src/sync/uploader.ts";
import { temporaryHome } from "./helpers.ts";

type Reply = {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
  /** Handles the request but never answers. */
  drop?: true;
  hang?: true;
};
type Seen = { path: string; token: string | undefined; body: unknown };

/** A real HTTP server with scripted answers. Commits when it has no script. */
async function scripted(...script: Reply[]) {
  const seen: Seen[] = [];
  const read = async (request: IncomingMessage) => {
    let text = "";
    for await (const chunk of request) text += String(chunk);
    return JSON.parse(text) as unknown;
  };
  const server = createServer((request, response) => {
    void (async () => {
      const body = await read(request);
      const path = request.url ?? "";
      seen.push({ path, token: request.headers.authorization, body });
      const reply = script.shift();
      if (reply?.hang) return;
      if (reply?.drop) {
        request.socket.destroy();
        return;
      }
      response.writeHead(reply?.status ?? 200, {
        "content-type": "application/json",
        ...reply?.headers,
      });
      response.end(JSON.stringify(reply?.body ?? agree(path, body)));
    })();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  const { port } = server.address() as AddressInfo;
  return { origin: `http://127.0.0.1:${String(port)}`, seen };
}
function agree(path: string, body: unknown) {
  if (path === paths.endRun) return { status: "ended" };
  const { events } = ingestRequestSchema.parse(body);
  return {
    status: "committed",
    committedSeq: events.at(-1)?.seq ?? "",
    ...{ accepted: events.length, duplicates: 0 },
  } satisfies IngestResponse;
}

let outbox: Outbox;
beforeEach(() => {
  outbox = new Outbox(join(temporaryHome(), "outbox.db"));
  // Runs last, after the uploaders of the test have stopped.
  onTestFinished(() => {
    outbox.close();
  });
});
const credentials = (server: string, digit = "1"): Credentials => ({
  ...{ version: 1, server, webOrigin: "https://matka.example" },
  token: "matka_dev_" + digit.repeat(43),
  deviceId: "00000000-0000-4000-8000-00000000000d",
  expiresAt: "2099-01-01T00:00:00.000Z",
});
const event = (body: RunEvent["event"]) => ({
  id: randomUUID(),
  occurredAt: new Date().toISOString(),
  status: "working" as const,
  event: body,
});
function share(account: Credentials, tracked = "t1") {
  const id = randomUUID();
  const startedAt = new Date().toISOString();
  outbox.start({
    run: { id, agent: "codex", agentSessionId: "session-1", startedAt },
    ...{ tracked, account: accountKey(account) },
    first: event({ type: "tracking.started" }),
  });
  return id;
}
const add = (tracked = "t1") =>
  outbox.append(tracked, event({ type: "prompt.submitted" }));
type Overrides = Partial<ConstructorParameters<typeof Uploader>[0]>;
function begin(account: Credentials | undefined, overrides: Overrides = {}) {
  const uploader = new Uploader({
    outbox,
    credentials: () => Promise.resolve(account),
    api: (server) => createApi(server, { timeoutMs: 1_000 }),
    minIntervalMs: 1,
    // Retries after 10 ms, 20 ms, 40 ms and so on.
    random: () => 0.01,
    ...overrides,
  });
  onTestFinished(() => uploader.stop(0));
  return uploader;
}
const delivered = () =>
  vi.waitFor(() => {
    expect(outbox.totals().queued).toBe(0);
  });
const sequences = ({ body }: Seen) =>
  ingestRequestSchema.parse(body).events.map(({ seq }) => seq);

test("does nothing at all while nothing is shared", async () => {
  const { origin, seen } = await scripted();
  const read = vi.fn(() => Promise.resolve(credentials(origin)));
  begin(undefined, { credentials: read });
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(seen).toEqual([]);
  expect(read).not.toHaveBeenCalled();
});

test("a lost answer is repeated exactly, and only then forgotten", async () => {
  const { origin, seen } = await scripted({ drop: true }, { status: 500 });
  const account = credentials(origin);
  share(account);
  add();
  const uploader = begin(account);
  await vi.waitFor(() => {
    expect(uploader.status()).toMatchObject({ state: "retrying" });
  });
  await delivered();
  expect(seen).toHaveLength(3);
  expect(seen[1]).toEqual(seen[0]);
  expect(seen[2]).toEqual(seen[0]);
  expect(seen[0]?.token).toBe("Bearer " + account.token);
  expect(uploader.status()).toMatchObject({ state: "ready", problem: null });
  add();
  uploader.wake();
  await delivered();
  expect(seen.slice(3).map(sequences)).toEqual([["3"]]);
});

test("waits as long as the server asks, whatever arrives meanwhile", async () => {
  const { origin, seen } = await scripted({
    ...{ status: 429, body: { error: "rate_limited" } },
    headers: { "retry-after": "1" },
  });
  const account = credentials(origin);
  share(account);
  const started = Date.now();
  const uploader = begin(account);
  await vi.waitFor(() => {
    expect(uploader.status().problem).toBe("rate_limited");
  });
  for (let count = 0; count < 5; count++) {
    add();
    uploader.wake();
  }
  await vi.waitFor(
    () => {
      expect(outbox.totals().queued).toBe(0);
    },
    { timeout: 3_000 },
  );
  expect(Date.now() - started).toBeGreaterThanOrEqual(1_000);
  // Everything that gathered goes together.
  expect(seen.map(sequences)).toEqual([["1"], ["1", "2", "3", "4", "5", "6"]]);
});

test("the retry delay grows, stays bounded and is random", async () => {
  let now = 1_000_000;
  const delays: number[] = [];
  const account = credentials("https://matka.example");
  share(account);
  const retry = () => {
    const at = Date.parse(uploader.status().retryAt ?? "");
    delays.push(at - now);
    now = at + 1;
    uploader.wake();
  };
  const uploader: Uploader = begin(account, {
    now: () => now,
    random: () => 1,
    api: () => ({
      endRun: () => Promise.reject(new ApiError("unreachable")),
      ingest: () => {
        setTimeout(retry, 1);
        return Promise.reject(new ApiError("unreachable"));
      },
    }),
  });
  await vi.waitFor(() => {
    expect(delays.length).toBeGreaterThan(11);
  });
  expect(delays.slice(0, 5)).toEqual([1_000, 2_000, 4_000, 8_000, 16_000]);
  expect(Math.max(...delays)).toBe(60_000);
});

test("a rejected credential pauses delivery and keeps the events", async () => {
  const refusal = { status: 401, body: { error: "unauthorized" } };
  const { origin, seen } = await scripted(refusal);
  const account = credentials(origin);
  share(account);
  const uploader = begin(account);
  await vi.waitFor(() => {
    expect(uploader.status()).toMatchObject({
      ...{ state: "paused", problem: "unauthorized", retryAt: null },
    });
  });
  add();
  uploader.wake();
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(seen).toHaveLength(1);
  expect(outbox.totals().queued).toBe(2);
});

test("an expired or unreadable credential is not used", async () => {
  const { origin, seen } = await scripted();
  const expired = {
    ...credentials(origin),
    expiresAt: "2020-01-01T00:00:00.000Z",
  };
  share(expired);
  let answer = () => Promise.resolve<Credentials | undefined>(expired);
  const uploader = begin(undefined, { credentials: () => answer() });
  await vi.waitFor(() => {
    expect(uploader.status().problem).toBe("unauthorized");
  });
  answer = () => Promise.reject(new StorageError("unsafe"));
  uploader.wake();
  await vi.waitFor(() => {
    expect(uploader.status().problem).toBe("credentials");
  });
  expect(outbox.totals().queued).toBe(1);
  expect(seen).toEqual([]);
});

test("another account, server or pairing never receives queued events", async () => {
  const { origin, seen } = await scripted();
  const before = credentials(origin, "1");
  share(before);
  // Same device and server, but paired again.
  begin(credentials(origin, "2"));
  await delivered();
  expect(outbox.isEmpty()).toBe(true);
  expect(seen).toEqual([]);
});

test("logging out deletes queued events", async () => {
  const { origin, seen } = await scripted();
  share(credentials(origin));
  begin(undefined);
  await delivered();
  expect(seen).toEqual([]);
});

test("redirects never receive the credential", async () => {
  const other = await scripted();
  const { origin } = await scripted({
    ...{ status: 307, headers: { location: other.origin + paths.events } },
  });
  const account = credentials(origin);
  share(account);
  const uploader = begin(account, { random: () => 1 });
  await vi.waitFor(() => {
    expect(uploader.status().problem).toBe("unexpected");
  });
  expect(other.seen).toEqual([]);
  expect(outbox.totals().queued).toBe(1);
});

test.each([
  [409, { status: "conflict", reason: "event_mismatch" }],
  [409, { status: "gap", expectedSeq: "1" }],
  [400, { error: "invalid_request" }],
  [413, { error: "payload_too_large" }],
])("a permanent refusal %i stops one run only", async (status, body) => {
  const { origin, seen } = await scripted({ status, body });
  const account = credentials(origin);
  const refused = share(account, "t1");
  add("t1");
  const other = share(account, "t2");
  begin(account);
  await delivered();
  expect(outbox.summary("t1")).toEqual({
    ...{ runId: refused, state: "blocked", queued: 2 },
  });
  expect(outbox.summary("t2")).toMatchObject({ runId: other, state: "active" });
  // Kept with the reason, but no longer waiting.
  expect(outbox.totals().queued).toBe(0);
  expect(seen).toHaveLength(2);
});

test("answers that make no sense do not count as confirmation", async () => {
  const { origin } = await scripted(
    { body: { status: "committed" } },
    {
      body: {
        ...{ status: "committed", committedSeq: "7" },
        ...{ accepted: 1, duplicates: 0 },
      },
    },
    { body: "<html>" },
  );
  const account = credentials(origin);
  share(account);
  const problems = new Set<string | null>();
  const uploader = begin(account);
  await vi.waitFor(
    () => {
      problems.add(uploader.status().problem);
      expect(outbox.totals().queued).toBe(0);
    },
    { interval: 1 },
  );
  expect(problems).toContain("unexpected");
});

test("withdrawing cancels the request and then ends the run", async () => {
  const { origin, seen } = await scripted({ hang: true });
  const account = credentials(origin);
  const id = share(account);
  add();
  const uploader = begin(account);
  await vi.waitFor(() => {
    expect(seen).toHaveLength(1);
  });
  uploader.cancel(outbox.discard("t1", "unshared"));
  await vi.waitFor(() => {
    expect(outbox.isEmpty()).toBe(true);
  });
  expect(seen[1]).toMatchObject({
    path: paths.endRun,
    body: { v: 1, runId: id, reason: "unshared" },
  });
  // Cancelling was no failure.
  expect(uploader.status().problem).toBeNull();
});

test("stopping delivers quickly, or keeps the rest for later", async () => {
  const online = await scripted();
  const account = credentials(online.origin);
  share(account);
  const uploader = begin(account, { minIntervalMs: 50 });
  await delivered();
  for (let count = 0; count < 150; count++) add();
  outbox.finishAll("daemon_stopped");
  await uploader.stop(2_000);
  expect(outbox.isEmpty()).toBe(true);
  expect(online.seen.at(-1)?.path).toBe(paths.endRun);

  const silent = await scripted({ hang: true });
  const waiting = credentials(silent.origin);
  share(waiting, "t2");
  const second = begin(waiting);
  const started = Date.now();
  await second.stop(200);
  expect(Date.now() - started).toBeLessThan(900);
  expect(outbox.totals().queued).toBe(1);
});

test("only a server that knows subagents hears which one it was", async () => {
  const server = await scripted();
  const account = credentials(server.origin);
  share(account);
  const body: RunEvent["event"] = {
    ...{ type: "tool.finished", category: "agent", subagent: true },
    ...{ by: "a1", started: "a2" },
  };
  const link = { open: true, refused: false, takesSubagents: false };
  const uploader = begin(account, { link });
  const sent = () =>
    server.seen.flatMap(({ body: one }) =>
      ingestRequestSchema.parse(one).events.map(({ event: item }) => item),
    );
  outbox.append("t1", event(body));
  uploader.wake();
  await vi.waitFor(() => {
    expect(sent()).toHaveLength(2);
  });
  expect(sent()[1]).toEqual({
    ...{ type: "tool.finished", category: "agent", subagent: true },
  });
  // The machine kept it all along, so nothing is lost for a newer server.
  link.takesSubagents = true;
  outbox.append("t1", event(body));
  uploader.wake();
  await vi.waitFor(() => {
    expect(sent()[2]).toEqual(body);
  });
});
