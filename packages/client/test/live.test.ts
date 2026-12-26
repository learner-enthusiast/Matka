import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Signal, WatchedPage } from "@matka/protocol";
import { listen, type LiveState } from "../src/index.ts";
import { fakeLive } from "../src/testing.ts";

const session = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});
const pass = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
const status = (code: number) => () =>
  Promise.resolve(new Response("", { status: code }));
const offline = () => Promise.reject(new TypeError("offline"));

function start(fake = fakeLive()) {
  const states: LiveState[] = [];
  const signals: Signal[] = [];
  const abort = new AbortController();
  const getToken = vi.fn(() => Promise.resolve<string | null>("token"));
  const live = listen({
    ...{ url: "https://x.test/v1/live", getToken, signal: abort.signal },
    ...{ request: fake.fetch, Socket: fake.Socket, random: () => 1 },
    onSignal: (signal) => signals.push(signal),
    onState: (state) => states.push(state),
  });
  return { ...{ fake, states, signals, abort, getToken, live } };
}
const page = (cursor: string, reset = false) => ({
  ...{ type: "terminal", sessionId: session, reset, cursor },
  page: { items: [], more: false, collecting: true },
});

test("the token stays in a header, and only the ticket opens the socket", async () => {
  const { fake, states, signals } = start();
  await pass();
  expect(fake.tokens).toEqual(["Bearer token"]);
  const socket = fake.last();
  expect(socket.url).toBe("wss://x.test/v1/live");
  expect(socket.protocols).toEqual([
    "matka.live.v1",
    `matka.ticket.${"1".padStart(43, "t")}`,
  ]);
  expect(states).toEqual(["connecting", "live"]);
  socket.say({ type: "alive" });
  socket.say({ type: "something new" });
  socket.say({ type: "session", sessionId: session });
  expect(signals).toEqual([
    { type: "ready" },
    { type: "session", sessionId: session },
  ]);
});

test("a second refusal ends it, after a token that no cache has seen", async () => {
  const fake = fakeLive();
  fake.answers.push(status(401), status(401));
  const { states, getToken, live } = start(fake);
  await pass(2_000);
  await live.done;
  expect(getToken.mock.calls).toEqual([[false], [true]]);
  expect(states.at(-1)).toBe("ended");
  expect(fake.sockets).toHaveLength(0);
});

test("offline it waits longer each time, and starts over once it worked", async () => {
  const fake = fakeLive();
  const waits = [1, 2, 4, 8, 16, 30, 30];
  fake.answers.push(...waits.map(() => offline));
  const { states } = start(fake);
  await pass();
  for (const [index, seconds] of waits.entries()) {
    expect(fake.tokens).toHaveLength(index + 1);
    await pass(seconds * 1_000 - 1);
    expect(fake.tokens).toHaveLength(index + 1);
    await pass(1);
  }
  expect(states.at(-1)).toBe("live");
  fake.last().end();
  await pass(1_000);
  expect(fake.sockets).toHaveLength(2);
});

test("silence is a broken connection", async () => {
  const { fake, states } = start();
  await pass(30_000);
  fake.last().say({ type: "alive" });
  await pass(39_000);
  expect(fake.last().closed).toBe(false);
  await pass(1_000);
  expect(fake.sockets[0]?.closed).toBe(true);
  expect(states.at(-1)).toBe("offline");
});

test("it brings a new ticket every minute, and survives a failed one", async () => {
  const { fake, getToken } = start();
  const alive = setInterval(() => {
    fake.last().say({ type: "alive" });
  }, 15_000);
  await pass(60_000);
  expect(fake.last().sent.map(({ type }) => type)).toEqual(["renew"]);
  // The server is away for a moment. The connection still stands.
  fake.answers.push(offline, status(503));
  await pass(70_000);
  expect(fake.last().sent).toHaveLength(2);
  // The token of the cache just expired.
  fake.answers.push(status(401));
  await pass(60_001);
  expect(getToken.mock.calls.at(-1)).toEqual([true]);
  expect(fake.last().sent).toHaveLength(3);
  expect(fake.sockets).toHaveLength(1);
  // Signed out: nothing is kept open.
  getToken.mockResolvedValue(null);
  await pass(62_000);
  expect(fake.last().closed).toBe(true);
  clearInterval(alive);
});

test("watching goes on where it was, on every new connection", async () => {
  const { fake, live } = start();
  const pages: WatchedPage[] = [];
  // Before it is even connected.
  const stop = live.watch(session, {
    onPage: (one) => pages.push(one),
    onEnd: () => undefined,
  });
  await pass();
  expect(fake.last().sent).toEqual([{ type: "watch", sessionId: session }]);
  // Nothing was printed yet, and still it knows where it is.
  fake.last().say(page("start", true));
  fake.last().end();
  await pass(1_000);
  expect(fake.last().sent).toEqual([
    { type: "watch", sessionId: session, after: "start" },
  ]);
  fake.last().say(page("next"));
  expect(pages.map(({ cursor }) => cursor)).toEqual(["start", "next"]);
  stop();
  expect(fake.last().sent.at(-1)).toEqual({
    ...{ type: "unwatch", sessionId: session },
  });
  fake.last().say(page("late"));
  expect(pages).toHaveLength(2);
  fake.last().end();
  await pass(1_000);
  expect(fake.last().sent).toEqual([]);
});

test("a session that cannot be watched is not asked for again", async () => {
  const { fake, live } = start();
  const onEnd = vi.fn();
  live.watch(other, { onPage: () => undefined, onEnd }, "from");
  await pass();
  expect(fake.last().sent).toEqual([
    { type: "watch", sessionId: other, after: "from" },
  ]);
  fake.last().say({ type: "unwatched", sessionId: other });
  expect(onEnd).toHaveBeenCalledOnce();
  fake.last().end();
  await pass(1_000);
  expect(fake.last().sent).toEqual([]);
});

test("after the end nothing is open, asked or told", async () => {
  const { fake, abort, live, states, signals } = start();
  await pass();
  const said = [states.length, signals.length];
  abort.abort();
  await live.done;
  expect(fake.last().closed).toBe(true);
  await pass(300_000);
  expect(fake.tokens).toHaveLength(1);
  expect([states.length, signals.length]).toEqual(said);
  expect(vi.getTimerCount()).toBe(0);
});
