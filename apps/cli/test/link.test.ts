import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import {
  cliVersionSchema,
  machineFrameSchema,
  socketCloseCodes,
  VERSION_HEADER,
  type IngestRequest,
} from "@matka/protocol";
import { beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { WebSocketServer, type WebSocket } from "ws";
import metadata from "../package.json" with { type: "json" };
import type { Credentials } from "../src/auth/store.ts";
import { linkApi } from "../src/link/api.ts";
import { accountKey } from "../src/sync/account.ts";
import { DeviceLink, type LinkTimings } from "../src/link/connection.ts";

type Frame = Record<string, unknown> & { type: string };
type Refusal = { status: number; headers?: Record<string, string> };

/** The server's side, with scripted refusals. Checks every frame it gets. */
async function gateway(options: { ready?: boolean; protocol?: boolean } = {}) {
  const refusals: Refusal[] = [];
  const requests: { headers: IncomingMessage["headers"]; at: number }[] = [];
  const sockets: WebSocket[] = [];
  const frames: Frame[] = [];
  const state = {
    ...{ refusals, requests, sockets, frames, generation: "" },
    /** Answers a frame. Nothing is answered by default. */
    answer: (() => undefined) as (frame: Frame) => object | undefined,
    say(message: object, socket = sockets.at(-1)) {
      socket?.send(JSON.stringify(message));
    },
  };
  const server = createServer();
  const upgrades = new WebSocketServer({ noServer: true });
  server.on("upgrade", (request, socket, head) => {
    requests.push({ headers: request.headers, at: performance.now() });
    const refusal = refusals.shift();
    if (refusal) {
      const headers = Object.entries(refusal.headers ?? {});
      socket.end(
        [
          `HTTP/1.1 ${String(refusal.status)} No`,
          ...headers.map(([name, value]) => `${name}: ${value}`),
          ...["Connection: close", "Content-Length: 0", "", ""],
        ].join("\r\n"),
      );
      return;
    }
    upgrades.handleUpgrade(request, socket, head, (ws) => {
      sockets.push(ws);
      ws.on("error", () => undefined);
      ws.on("message", (data: Buffer) => {
        const frame = machineFrameSchema.parse(
          JSON.parse(data.toString("utf8")),
        ) as Frame;
        frames.push(frame);
        const answer = state.answer(frame);
        if (answer) state.say(answer, ws);
      });
      state.generation = randomUUID();
      if (options.ready !== false)
        state.say({
          ...{ v: 2, type: "ready", generation: state.generation },
          deviceId: randomUUID(),
        });
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => {
    for (const socket of sockets) socket.terminate();
    server.closeAllConnections();
    server.close();
  });
  const { port } = server.address() as AddressInfo;
  return Object.assign(state, { origin: `http://127.0.0.1:${String(port)}` });
}
type Gateway = Awaited<ReturnType<typeof gateway>>;

const credentials = (server: string, digit = "1"): Credentials => ({
  ...{ version: 1, server, webOrigin: "https://matka.example" },
  token: "matka_dev_" + digit.repeat(43),
  deviceId: "00000000-0000-4000-8000-00000000000d",
  expiresAt: "2099-01-01T00:00:00.000Z",
});
const fast: LinkTimings = { baseMs: 20, maxMs: 80, unpairedMs: 30 };
let account: Credentials | undefined;
function open(server: Gateway, timings: LinkTimings = {}) {
  account ??= credentials(server.origin);
  const link = new DeviceLink({
    credentials: () => Promise.resolve(account),
    timings: { ...fast, ...timings },
  });
  onTestFinished(() => {
    link.stop();
  });
  link.start();
  return link;
}
const becomes = (link: DeviceLink, state: string) =>
  vi.waitFor(
    () => {
      expect(link.status().state).toBe(state);
    },
    { timeout: 3_000, interval: 2 },
  );
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
beforeEach(() => {
  account = undefined;
});

test("connects at once and stays, without any session or message", async () => {
  const server = await gateway();
  const link = open(server);
  await becomes(link, "connected");
  const { headers } = server.requests[0] ?? {};
  expect(headers?.authorization).toBe("Bearer " + String(account?.token));
  expect(headers?.["sec-websocket-protocol"]).toBe("matka.v2");
  await pause(300);
  expect(server.requests).toHaveLength(1);
  expect(server.frames).toEqual([]);
  // Nothing that a person sees contains the credential.
  expect(JSON.stringify(link.status())).not.toContain("matka_dev_");
  link.stop();
  await vi.waitFor(() => {
    expect(server.sockets[0]?.readyState).toBe(3);
  });
  await pause(150);
  expect(server.requests).toHaveLength(1);
});

test("says which version connects, as it changes with every update", async () => {
  const server = await gateway();
  const link = open(server);
  await becomes(link, "connected");
  const [request] = server.requests;
  expect(cliVersionSchema.parse(request?.headers[VERSION_HEADER])).toBe(
    metadata.version,
  );
});
test("tries again without a limit, more slowly, one at a time", async () => {
  const server = await gateway();
  server.refusals.push(...Array.from({ length: 6 }, () => ({ status: 503 })));
  const link = open(server, { baseMs: 40, maxMs: 160 });
  await becomes(link, "waiting");
  expect(link.status()).toMatchObject({ reason: "unavailable" });
  await becomes(link, "connected");
  const gaps = server.requests
    .slice(1)
    .map(({ at }, index) => at - (server.requests[index]?.at ?? 0));
  // Half of each delay is certain: 40, 80, then never more than 160.
  for (const [index, least] of [20, 40, 80, 80, 80, 80].entries()) {
    expect(gaps[index]).toBeGreaterThanOrEqual(least - 2);
    expect(gaps[index]).toBeLessThan(160 + 120);
  }
  expect(link.status()).toMatchObject({ reason: null, reconnects: 0 });
});

test("waits as long as the server asks", async () => {
  const server = await gateway();
  server.refusals.push({ status: 429, headers: { "retry-after": "1" } });
  const link = open(server);
  await becomes(link, "waiting");
  expect(link.status().reason).toBe("rate_limited");
  await becomes(link, "connected");
  const [first, second] = server.requests;
  expect((second?.at ?? 0) - (first?.at ?? 0)).toBeGreaterThanOrEqual(995);
});

test.each([401, 403])(
  "after %i it uses the credential no more, but a new one at once",
  async (status) => {
    const server = await gateway();
    server.refusals.push({ status });
    const link = open(server);
    await becomes(link, "refused");
    // Looks for a new pairing meanwhile, without asking the server.
    await pause(150);
    expect(server.requests).toHaveLength(1);
    account = credentials(server.origin, "2");
    await link.refresh();
    await becomes(link, "connected");
    expect(server.requests[1]?.headers.authorization).toContain("2222");
  },
);

test("access that ends while connected is final, and so is an expired one", async () => {
  const server = await gateway();
  const link = open(server);
  await becomes(link, "connected");
  server.sockets[0]?.close(socketCloseCodes.unauthorized);
  await becomes(link, "refused");
  account = {
    ...credentials(server.origin, "3"),
    expiresAt: "2020-01-01T00:00:00.000Z",
  };
  // The server decides that, not the clock of this computer.
  server.refusals.push({ status: 401 });
  await link.refresh();
  await becomes(link, "refused");
  await pause(100);
  expect(link.status()).toMatchObject({ reason: "expired" });
  expect(server.requests).toHaveLength(2);
});

test("a renewed credential is used at once, by the same pairing", async () => {
  const server = await gateway();
  const link = open(server);
  await becomes(link, "connected");
  const old = credentials(server.origin);
  const token = "matka_dev_" + "9".repeat(43);
  account = { ...old, token, pairing: accountKey(old) };
  expect(accountKey(account)).toBe(accountKey(old));
  await link.renewed();
  await becomes(link, "connected");
  expect(server.requests.map(({ headers }) => headers.authorization)).toEqual([
    `Bearer ${old.token}`,
    `Bearer ${token}`,
  ]);
  link.stop();
  await link.renewed();
  expect(server.requests).toHaveLength(2);
});

test("a machine that is not paired waits quietly and connects once it is", async () => {
  const server = await gateway();
  const link = new DeviceLink({
    credentials: () => Promise.resolve(account),
    timings: fast,
  });
  onTestFinished(() => {
    link.stop();
  });
  link.start();
  await becomes(link, "unpaired");
  await pause(100);
  expect(server.requests).toEqual([]);
  // Found without being told, for a login from an older version.
  account = credentials(server.origin);
  await becomes(link, "connected");
  // Logged out.
  account = undefined;
  await link.refresh();
  await becomes(link, "unpaired");
  await vi.waitFor(() => {
    expect(server.sockets[0]?.readyState).toBe(3);
  });
});

test("notices a server that went silent, and one that never becomes ready", async () => {
  const server = await gateway();
  const link = open(server, { silenceMs: 150 });
  await becomes(link, "connected");
  const pings = setInterval(() => server.sockets[0]?.ping(), 40);
  await pause(400);
  expect(server.requests).toHaveLength(1);
  clearInterval(pings);
  await vi.waitFor(() => {
    expect(server.requests.length).toBeGreaterThan(1);
  });
  expect(link.status().reconnects).toBeGreaterThan(0);

  const mute = await gateway({ ready: false });
  account = credentials(mute.origin);
  const second = open(mute, { silenceMs: 60 });
  await vi.waitFor(() => {
    expect(mute.requests.length).toBeGreaterThan(1);
  });
  expect(second.open).toBe(false);
});

test("someone at the terminal need not wait for the next attempt", async () => {
  const server = await gateway();
  server.refusals.push({ status: 503 });
  const link = open(server, { baseMs: 60_000, maxMs: 60_000 });
  await becomes(link, "waiting");
  const [first, second] = [link.opened(2_000), link.opened(2_000)];
  await Promise.all([first, second]);
  expect(link.open).toBe(true);
  expect(server.sockets).toHaveLength(1);

  // A time that the server named is respected all the same.
  server.refusals.push({ status: 503, headers: { "retry-after": "60" } });
  const other = open(server, { baseMs: 60_000 });
  await becomes(other, "waiting");
  await other.opened(2_000);
  expect(other.status().state).toBe("waiting");
  expect(server.refusals).toEqual([]);
});

test("a short connection does not make it hurry again", async () => {
  const server = await gateway();
  const link = open(server, { baseMs: 30, maxMs: 1_000, stableMs: 10_000 });
  for (let n = 1; n <= 5; n++) {
    await vi.waitFor(
      () => {
        expect(server.sockets).toHaveLength(n);
      },
      { timeout: 3_000 },
    );
    // As when two daemons use the same copied credential.
    server.sockets[n - 1]?.close(socketCloseCodes.replaced);
    await becomes(link, "waiting");
  }
  expect(link.status().reason).toBe("replaced");
  const [first, last] = [server.requests[3]?.at, server.requests[4]?.at];
  expect((last ?? 0) - (first ?? 0)).toBeGreaterThan(110);
});

test("says so when the server is too old, and does not hammer it", async () => {
  const server = await gateway({ ready: false });
  const link = open(server, { maxMs: 5_000 });
  await vi.waitFor(() => {
    expect(server.sockets).toHaveLength(1);
  });
  server.say({ v: 1, type: "ready" });
  await becomes(link, "outdated");
  await pause(150);
  expect(server.requests).toHaveLength(1);
});

test("commands of a connection that was replaced count for nothing", async () => {
  const server = await gateway();
  const link = open(server);
  const seen: string[] = [];
  link.listen({ command: ({ commandId }) => seen.push(commandId) });
  await becomes(link, "connected");
  const command = (generation: string) => ({
    ...{ v: 2, type: "command", generation },
    command: {
      ...{ commandId: randomUUID(), deliveryId: randomUUID() },
      ...{ deviceId: randomUUID(), runId: randomUUID() },
      issuedAt: new Date().toISOString(),
      expiresAt: new Date().toISOString(),
      payload: {
        ...{ type: "answer", decision: { kind: "reply", text: "hello" } },
      },
    },
  });
  server.say(command(randomUUID()));
  const good = command(server.generation);
  server.say(good);
  await vi.waitFor(() => {
    expect(seen).toEqual([good.command.commandId]);
  });
});

const run: IngestRequest["run"] = {
  ...{ id: randomUUID(), agent: "codex", agentSessionId: "s" },
  startedAt: new Date().toISOString(),
};
const events = (seq = "1"): IngestRequest => ({
  ...{ v: 1, run },
  events: [
    {
      ...{ id: randomUUID(), seq, occurredAt: new Date().toISOString() },
      ...{ status: "working", event: { type: "tracking.started" } },
    },
  ],
});
const never = new AbortController().signal;
const about = (frame: Frame) => ({
  v: 1,
  id: frame["id"],
  digest: frame["digest"],
});

test("events count as delivered only when they are stored", async () => {
  const server = await gateway();
  const link = open(server);
  await becomes(link, "connected");
  const api = linkApi(link, { acceptMs: 100, persistMs: 60 })(server.origin);
  const token = String(account?.token);
  // Queued, still queued when asked, and stored in the end.
  let asked = 0;
  server.answer = (frame) =>
    frame.type === "batch"
      ? { ...about(frame), type: "batch_accepted" }
      : ++asked < 2
        ? { ...about(frame), type: "batch_accepted" }
        : { ...about(frame), type: "batch_persisted" };
  const body = events();
  expect(await api.ingest(token, body, never)).toMatchObject({
    ...{ status: "committed", committedSeq: "1" },
  });
  // Not sent again, because the server had it all the time.
  expect(server.frames.map(({ type }) => type)).toEqual([
    ...["batch", "batch_status", "batch_status"],
  ]);

  // The same events are the same batch, byte for byte.
  server.frames.length = 0;
  server.answer = () => undefined;
  await expect(api.ingest(token, body, never)).rejects.toMatchObject({
    failure: "unavailable",
  });
  server.answer = (frame) => ({ ...about(frame), type: "batch_persisted" });
  await api.ingest(token, body, never);
  expect(server.frames[1]).toEqual(server.frames[0]);
});

test("every other answer about events is understood", async () => {
  const server = await gateway();
  const link = open(server);
  await becomes(link, "connected");
  const api = linkApi(link)(server.origin);
  const token = String(account?.token);
  const reply = (extra: object) => {
    server.answer = (frame) => ({ ...about(frame), ...extra });
    return api.ingest(token, events(), never);
  };
  const refused = (reason: string) => ({ type: "batch_rejected", reason });
  expect(await reply(refused("gap"))).toMatchObject({ status: "gap" });
  expect(await reply(refused("run_closed"))).toEqual({
    ...{ status: "conflict", reason: "run_closed" },
  });
  expect(await reply(refused("conflict"))).toEqual({
    ...{ status: "conflict", reason: "event_mismatch" },
  });
  await expect(reply(refused("unauthorized"))).rejects.toMatchObject({
    failure: "unauthorized",
  });
  await expect(reply(refused("invalid"))).rejects.toMatchObject({
    rejected: true,
  });
  await expect(
    reply({ type: "batch_retry", reason: "queue_full", retryAfterMs: 700 }),
  ).rejects.toMatchObject({ failure: "unavailable", retryAfterMs: 700 });

  // Whoever waits when the connection breaks learns it at once.
  server.answer = () => {
    server.sockets[0]?.terminate();
    return undefined;
  };
  await expect(api.ingest(token, events(), never)).rejects.toMatchObject({
    failure: "unreachable",
  });
  await expect(
    api.endRun(
      token,
      {
        ...{ v: 1, runId: run.id, reason: "unshared" },
        endedAt: run.startedAt,
      },
      never,
    ),
  ).rejects.toMatchObject({ failure: "unreachable" });
});

test("never speaks for another account than the one that is connected", async () => {
  const server = await gateway();
  const link = open(server);
  await becomes(link, "connected");
  const other = credentials(server.origin, "9");
  await expect(
    linkApi(link)(server.origin).ingest(other.token, events(), never),
  ).rejects.toMatchObject({ failure: "unreachable" });
  await expect(
    linkApi(link)("https://other.example").ingest(
      ...[String(account?.token), events(), never],
    ),
  ).rejects.toMatchObject({ failure: "unreachable" });
  expect(server.frames).toEqual([]);
});

test("an answer overtakes terminal output that waits", async () => {
  const server = await gateway();
  const link = open(server);
  await becomes(link, "connected");
  const body = JSON.stringify("x".repeat(200_000));
  const batch = {
    v: 1 as const,
    type: "batch" as const,
    kind: "terminal" as const,
    ...{ body, digest: "a".repeat(64) },
  };
  const written = Array.from({ length: 6 }, () =>
    link.batches.send({ ...batch, id: randomUUID() }),
  );
  server.answer = (frame) =>
    frame.type === "request"
      ? { v: 2, type: "result", n: frame["n"], result: { status: "recorded" } }
      : undefined;
  const result = await link.call("report", {
    ...{ v: 1, id: randomUUID(), outcome: "received" },
  });
  expect(result).toEqual({ status: "recorded" });
  expect(await Promise.all(written)).toEqual(written.map(() => true));
  await vi.waitFor(() => {
    expect(server.frames).toHaveLength(7);
  });
  // After the one that was being written already.
  expect(server.frames[1]?.type).toBe("request");
});
