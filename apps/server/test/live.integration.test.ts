import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { request as httpRequest } from "node:http";
import type { DatabaseHandle } from "@matka/db";
import { sql } from "@matka/db/testing";
import { listen, type LiveState } from "@matka/client";
import {
  LIVE_PROTOCOL,
  liveCloseCodes,
  liveProtocols,
  paths,
  type LiveMessage,
  type LiveRequest,
  type Signal,
  type WatchedPage,
} from "@matka/protocol";
import {
  BatchService,
  LiveTickets,
  OUTPUT_START,
  type DevicePrincipal,
} from "@matka/services/auth";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { listenToOthers } from "../src/realtime/notices.ts";
import { terminalStream } from "./helpers/batches.ts";
import { connectSocket, device, until } from "./helpers/device.ts";
import {
  buildHarness,
  disposableDatabase,
  postgresReady,
  WEB_ORIGIN,
} from "./helpers/harness.ts";

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const settings = { terminalOutput: true, retentionDays: 30 };
const words = (pages: readonly WatchedPage[]) => {
  let text = "";
  for (const { page, reset } of pages) {
    if (reset) text = "";
    for (const { records } of page.items)
      for (const record of records)
        if (record.kind === "output") text += record.text;
  }
  return text;
};

it("a ticket works once, for a short time, for one person", () => {
  let now = 0;
  const tickets = new LiveTickets(() => now);
  const [first, second] = [tickets.issue("alice"), tickets.issue("bob")];
  expect(tickets.redeem(first)).toBe("alice");
  expect(tickets.redeem(first)).toBeUndefined();
  now = 30_000;
  expect(tickets.redeem(second)).toBeUndefined();
  // What nobody used is forgotten, and there is a limit as well.
  const early = tickets.issue("carol");
  for (let index = 0; index < 10_000; index++) tickets.issue("dave");
  expect(tickets.redeem(early)).toBeUndefined();
  expect(tickets.redeem(randomBytes(32).toString("base64url"))).toBeUndefined();
});

describe.runIf(await postgresReady())("the connection of a page", () => {
  let database: DatabaseHandle;
  let connectionString: string;
  let cleanup: () => Promise<void>;
  /** Machines and changes go here, and most pages to the other process. */
  let api: ReturnType<typeof buildHarness>;
  const open: { close: () => unknown }[] = [];
  let people = 0;
  beforeAll(async () => {
    ({ database, cleanup, connectionString } = await disposableDatabase());
    api = buildHarness(database);
  });
  afterEach(async () => {
    for (const one of open.splice(0).reverse()) await one.close();
  });
  afterAll(() => cleanup());

  /** Another server process, which hears of changes from PostgreSQL only. */
  async function process(options = {}) {
    const harness = buildHarness(database);
    const others = listenToOthers(connectionString, harness.auth);
    open.push(others);
    await others.ready();
    const server = await harness.listen({ live: options });
    open.push(server);
    return { harness, server };
  }
  type Server = Awaited<ReturnType<typeof process>>["server"];
  const askTicket = (server: Server, headers: Record<string, string>) =>
    fetch(server.origin + paths.liveTicket, { method: "POST", headers });
  async function ticketFor(server: Server, name: string) {
    const response = await askTicket(server, {
      ...api.bearer(`human.${name}`),
      origin: WEB_ORIGIN,
    });
    return ((await response.json()) as { ticket: string }).ticket;
  }
  /** The client that the web page and the phone app use. */
  function page(server: Server, name: string) {
    const abort = new AbortController();
    const signals: Signal[] = [];
    const states: LiveState[] = [];
    const live = listen({
      url: server.origin + paths.live,
      getToken: () => Promise.resolve(`human.${name}`),
      onSignal: (signal) => signals.push(signal),
      onState: (state) => states.push(state),
      signal: abort.signal,
      random: () => 0,
    });
    const close = async () => {
      abort.abort();
      await live.done;
    };
    open.push({ close });
    return {
      ...{ signals, states, close },
      ready: () => until(() => states.includes("live"), "live"),
      follow(sessionId: string, after?: string) {
        const pages: WatchedPage[] = [];
        const ended: true[] = [];
        const stop = live.watch(
          sessionId,
          { onPage: (one) => pages.push(one), onEnd: () => ended.push(true) },
          after,
        );
        return { pages, ended, stop, text: () => words(pages) };
      },
    };
  }
  /** The bare connection, to say what the client never would. */
  async function raw(
    server: Server,
    protocols: string[],
    headers: Record<string, string> = {},
    path: string = paths.live,
  ) {
    const socket = new WebSocket(
      server.origin.replace("http", "ws") + path,
      protocols,
      { headers },
    );
    open.push({
      close: () => {
        socket.terminate();
      },
    });
    const messages: LiveMessage[] = [];
    let closed: number | undefined;
    let refused: number | undefined;
    socket.on("message", (data: Buffer) => {
      messages.push(JSON.parse(data.toString()) as LiveMessage);
    });
    socket.on("close", (code) => (closed = code));
    socket.on("error", () => undefined);
    socket.on("unexpected-response", (request, response) => {
      refused = response.statusCode;
      request.destroy();
    });
    await until(
      () => socket.readyState === WebSocket.OPEN || refused,
      "handshake",
    );
    return {
      ...{ socket, messages, closed: () => closed, refused: () => refused },
      say: (message: LiveRequest) => {
        socket.send(JSON.stringify(message));
      },
    };
  }
  async function machine(name = `viewer${String(people++)}`) {
    const mine = await device(api, name);
    const person = api.human(name);
    await person.sessions.setLogSettings.mutate(settings);
    const by: DevicePrincipal = await api.auth.devices.authenticate(mine.token);
    /** Stored as a worker does, in a process where nobody listens. */
    const worker = new BatchService(database.db);
    const printing = async () => {
      const runId = await mine.run();
      const stream = terminalStream(runId);
      const print = async (...texts: string[]) => {
        for (const text of texts)
          expect(await worker.store(by, stream.batch({ text }))).toEqual({
            status: "persisted",
          });
      };
      return { runId, print };
    };
    return { ...{ name, mine, person, by, printing } };
  }

  it("refuses everything but a fresh ticket before the upgrade", async () => {
    const { harness, server } = await process({ perUser: 2 });
    const { token } = await harness.pair("careful");
    const evil = { origin: "https://evil.example" };
    expect((await askTicket(server, {})).status).toBe(401);
    expect((await askTicket(server, api.bearer(token))).status).toBe(401);
    expect(
      (await askTicket(server, { ...api.bearer("human.careful"), ...evil }))
        .status,
    ).toBe(403);
    const get = await fetch(server.origin + paths.liveTicket, {
      headers: api.bearer("human.careful"),
    });
    expect(get.status).toBe(404);

    const ticket = await ticketFor(server, "careful");
    const other = randomBytes(32).toString("base64url");
    const attempts: [number, string[], Record<string, string>?, string?][] = [
      [400, []],
      [400, [LIVE_PROTOCOL]],
      [400, liveProtocols(ticket).reverse()],
      [400, [...liveProtocols(ticket), "more"]],
      [400, liveProtocols(ticket.slice(1))],
      [400, liveProtocols("human")],
      [401, liveProtocols(other)],
      [403, liveProtocols(ticket), evil],
      // An address may end up in a log, so it is never looked at.
      [404, [LIVE_PROTOCOL], {}, `${paths.live}?ticket=${ticket}`],
    ];
    for (const [status, ...attempt] of attempts)
      expect((await raw(server, ...attempt)).refused()).toBe(status);
    // None of these used it up.
    const first = await raw(server, liveProtocols(ticket), {
      origin: WEB_ORIGIN,
    });
    expect(first.refused()).toBeUndefined();
    expect(first.socket.protocol).toBe(LIVE_PROTOCOL);
    expect((await raw(server, liveProtocols(ticket))).refused()).toBe(401);
    // A phone names the server itself.
    const phone = await raw(
      server,
      liveProtocols(await ticketFor(server, "careful")),
      { origin: server.origin },
    );
    expect(phone.refused()).toBeUndefined();
    const third = liveProtocols(await ticketFor(server, "careful"));
    expect((await raw(server, third)).refused()).toBe(429);
    phone.socket.close();
    await until(() => server.pages.size() === 1, "one page left");
    const text = harness.logs.lines.join("\n");
    for (const secret of [ticket, other, "human.careful", token])
      expect(text).not.toContain(secret);
  });

  it("answers a plain request to the address of the connection", async () => {
    const { server } = await process();
    const request = httpRequest(server.origin + paths.live);
    request.end();
    const [response] = (await once(request, "response")) as [
      { statusCode: number; resume: () => void },
    ];
    response.resume();
    expect(response.statusCode).toBe(404);
  });

  it("tells only the owner, whichever process committed the change", async () => {
    const { server } = await process();
    const { name, mine, person } = await machine();
    await mine.remote(true);
    const [me, stranger] = [page(server, name), page(server, "stranger")];
    await Promise.all([me.ready(), stranger.ready()]);
    expect(me.signals).toEqual([{ type: "ready" }]);
    const { id, runId } = await mine.ask();
    const asked = { type: "intervention", sessionId: runId, id };
    await until(() => me.signals.length >= 3, "question");
    expect(me.signals).toContainEqual({ type: "session", sessionId: runId });
    expect(me.signals).toContainEqual(asked);
    me.signals.length = 0;
    await person.interventions.decide.mutate({
      ...{ id, sessionId: runId },
      decision: { kind: "permission", action: "deny" },
    });
    await until(() => me.signals.length, "answer");
    expect(me.signals).toEqual([asked]);
    await person.devices.revoke.mutate({ deviceId: mine.deviceId });
    await until(
      () => me.signals.some(({ type }) => type === "devices"),
      "revoked",
    );
    expect(stranger.signals).toEqual([{ type: "ready" }]);
  });

  it("another process revokes a machine's connection at once", async () => {
    const { server } = await process();
    const { mine, person } = await machine();
    const client = await connectSocket(server.origin, mine.token);
    expect(client.frames).toHaveLength(1);
    await person.devices.revoke.mutate({ deviceId: mine.deviceId });
    await until(() => client.closed() !== undefined, "closed", 2_000);
  });

  it("shows which machines are connected, and says when that changes", async () => {
    const { harness, server } = await process();
    const { name, mine } = await machine();
    const runId = await mine.run();
    const person = harness.human(name);
    const connected = async () => {
      const [found] = await person.devices.list.query();
      const session = await person.sessions.get.query({ sessionId: runId });
      expect(session.machineConnected).toBe(found?.connected);
      return found?.connected;
    };
    const me = page(server, name);
    await me.ready();
    expect(await connected()).toBe(false);
    const client = await connectSocket(server.origin, mine.token);
    await until(() => me.signals.length === 2, "came");
    expect(await connected()).toBe(true);
    client.close();
    await until(() => me.signals.length === 3, "left");
    expect(await connected()).toBe(false);
    expect(me.signals.slice(1)).toEqual([
      { type: "devices" },
      { type: "devices" },
    ]);
  });

  it("ends without a new ticket, and with somebody else's", async () => {
    const { server } = await process({ authorityMs: 400 });
    const connect = async () =>
      raw(server, liveProtocols(await ticketFor(server, "renewing")));
    const [silent, renewed, wrong] = await Promise.all([
      ...[connect(), connect(), connect()],
    ]);
    if (!silent || !renewed || !wrong) throw new Error("not connected");
    const foreign = await ticketFor(server, "somebody");
    wrong.say({ type: "renew", ticket: foreign });
    await until(() => wrong.closed(), "wrong ticket");
    expect(wrong.closed()).toBe(liveCloseCodes.expired);
    for (let index = 0; index < 6; index++) {
      const ticket = await ticketFor(server, "renewing");
      renewed.say({ type: "renew", ticket });
      await pause(100);
    }
    expect(silent.closed()).toBe(liveCloseCodes.expired);
    expect(renewed.closed()).toBeUndefined();
    renewed.socket.send("{}");
    await until(() => renewed.closed(), "nonsense");
    expect(renewed.closed()).toBe(liveCloseCodes.invalid);
  });

  it("passes on output in order, once, and only to its owner", async () => {
    const { server } = await process();
    const { name, printing } = await machine();
    const [one, two] = [await printing(), await printing()];
    await one.print("a1 ", "a2 ");
    const [me, stranger] = [page(server, name), page(server, "stranger")];
    const [first, second] = [me.follow(one.runId), me.follow(two.runId)];
    const theirs = stranger.follow(one.runId);
    await until(() => first.pages.length && second.pages.length, "started");
    expect(first.text()).toBe("a1 a2 ");
    // At the same time, in two runs that share a folder and an owner.
    const texts = Array.from({ length: 30 }, (_, n) => `${String(n)} `);
    await Promise.all([one.print(...texts), two.print(...texts)]);
    await until(() => second.text().endsWith("29 "), "all of the second");
    await until(() => first.text().endsWith("29 "), "all of the first");
    expect(first.text()).toBe("a1 a2 " + texts.join(""));
    expect(second.text()).toBe(texts.join(""));
    expect(first.pages.filter(({ reset }) => reset)).toHaveLength(1);
    await until(() => theirs.ended.length, "refused");
    expect(theirs.pages).toEqual([]);
    // Nobody looks at it any more.
    second.stop();
    await two.print("late");
    await one.print("end");
    await until(() => first.text().endsWith("end"), "end");
    expect(second.text()).not.toContain("late");
  });

  it("continues after breaks without a gap or a repetition", async () => {
    const { server } = await process();
    const { name, printing } = await machine();
    const run = await printing();
    const me = page(server, name);
    await me.ready();
    const output = me.follow(run.runId);
    await until(() => output.pages.length, "started");
    let written = "";
    for (let round = 0; round < 5; round++) {
      const texts = Array.from(
        { length: 6 },
        (_, n) => `${String(round)}.${String(n)} `,
      );
      const printed = run.print(...texts);
      await pause(10 * round);
      server.cut();
      await printed;
      written += texts.join("");
    }
    await until(() => output.text() === written, "everything", 15_000);
    expect(
      me.states.filter((state) => state === "live").length,
    ).toBeGreaterThan(1);
    expect(output.pages.filter(({ reset }) => reset)).toHaveLength(1);
  });

  it("catches up when PostgreSQL's notices were lost", async () => {
    const { server } = await process();
    const { name, printing } = await machine();
    const run = await printing();
    const me = page(server, name);
    await me.ready();
    const output = me.follow(run.runId);
    await until(() => output.pages.length, "started");
    me.signals.length = 0;
    // Breaks the listening connections. The next second goes unheard.
    const { rowCount } = await database.db.execute(
      sql`SELECT pg_terminate_backend(pid) FROM pg_stat_activity
          WHERE datname = current_database() AND query LIKE 'LISTEN%'`,
    );
    expect(rowCount).toBeGreaterThan(0);
    await run.print("while deaf");
    await until(() => output.text() === "while deaf", "caught up");
    expect(me.signals).toContainEqual({ type: "ready" });
  });

  it("says nothing about what was rolled back", async () => {
    const { server } = await process();
    const { name, mine } = await machine();
    const me = page(server, name);
    await me.ready();
    // Fails after the first event was stored in the same transaction.
    const runId = await mine.run();
    await until(() => me.signals.length === 2, "run");
    await expect(
      mine.send(runId, [{ type: "session.ended" }, { type: "turn.completed" }]),
    ).rejects.toThrow();
    await pause(200);
    expect(me.signals).toHaveLength(2);
  });

  it("shows a page that is far behind the newest output instead", async () => {
    const { server } = await process({ catchUp: 2 });
    const { name, printing } = await machine();
    const run = await printing();
    await run.print(...Array.from({ length: 24 }, (_, n) => `${String(n)} `));
    const me = page(server, name);
    const output = me.follow(run.runId, OUTPUT_START);
    await until(() => output.text().endsWith("23 "), "newest");
    // Two pages of the backlog, then a fresh start.
    expect(output.pages.map(({ reset }) => reset)).toEqual([
      false,
      false,
      true,
    ]);
    await run.print("after");
    await until(() => output.text().endsWith("after"), "next");
  });

  it("does not store up what a slow page leaves unread", async () => {
    const { server } = await process({ maxBuffered: 1_000 });
    const { name, printing, by } = await machine();
    const run = await printing();
    const slow = await raw(
      server,
      liveProtocols(await ticketFor(server, name)),
    );
    await until(() => slow.messages.length, "ready");
    slow.socket.pause();
    slow.say({ type: "watch", sessionId: run.runId });
    const large = "x".repeat(8_000);
    for (let index = 0; index < 40; index++)
      await run.print(large, `mark${String(index)} `);
    slow.socket.resume();
    const text = () =>
      words(slow.messages.filter((message) => message.type === "terminal"));
    await until(() => text().endsWith("mark39 "), "all of it", 15_000);
    expect(slow.closed()).toBeUndefined();
    expect(by.userId).toBeTruthy();
  });

  it("starts anew when the owner deletes the output", async () => {
    const { server } = await process();
    const { name, person, printing } = await machine();
    const run = await printing();
    await run.print("secret plan ", "more ");
    const me = page(server, name);
    const output = me.follow(run.runId);
    await until(() => output.text() === "secret plan more ", "shown");
    await person.sessions.removeTerminal.mutate({ sessionId: run.runId });
    await until(() => output.text() === "", "gone");
    await run.print("new");
    await until(() => output.text() === "new", "continues");
  });

  it.each(["the page was not connected", "the notice was lost"])(
    "takes away what was deleted while %s",
    async (how) => {
      const { server } = await process();
      const { name, person, printing } = await machine();
      const run = await printing();
      await run.print("secret plan ", "more ");
      const remove = () =>
        person.sessions.removeTerminal.mutate({ sessionId: run.runId });
      if (how === "the notice was lost") {
        const output = page(server, name).follow(run.runId);
        await until(() => output.text() === "secret plan more ", "shown");
        await database.db.execute(
          sql`SELECT pg_terminate_backend(pid) FROM pg_stat_activity
              WHERE datname = current_database() AND query LIKE 'LISTEN%'`,
        );
        await remove();
        await until(() => output.text() === "", "gone");
        return;
      }
      const { items } = await person.sessions.terminal.query({
        sessionId: run.runId,
      });
      await remove();
      // Goes on after the last output that it got, which is no longer there.
      const again = page(server, name).follow(run.runId, items.at(-1)?.cursor);
      await until(() => again.pages.length, "an answer");
      expect(again.pages.map(({ reset }) => reset)).toEqual([true]);
      expect(again.text()).toBe("");
      await run.print("new");
      await until(() => again.text() === "new", "continues");
    },
  );

  it("limits how many sessions one page follows", async () => {
    const { server } = await process({ watched: 2 });
    const { name, printing } = await machine();
    const runs = [await printing(), await printing(), await printing()];
    const me = page(server, name);
    await me.ready();
    const [one, , three] = runs.map(({ runId }) => me.follow(runId));
    await until(() => three?.ended.length, "refused");
    expect(one?.ended).toEqual([]);
    one?.stop();
    const again = me.follow(runs[2]?.runId ?? "");
    await until(() => again.pages.length, "place is free");
  });

  it("lists what all machines did, page by page", async () => {
    const { name, person, mine } = await machine();
    const second = await device(api, name);
    const foreign = await machine();
    await foreign.mine.run();
    const runs = [await mine.run(), await second.run(), await mine.run()];
    for (const runId of [runs[0], runs[2]])
      await mine.send(runId ?? "", [
        { type: "session.started", source: "startup" },
        { type: "turn.completed" },
      ]);
    const all = [];
    let cursor: string | undefined;
    do {
      const { items, nextCursor } = await person.sessions.activity.query({
        ...{ limit: 2, cursor },
      });
      all.push(...items);
      cursor = nextCursor ?? undefined;
    } while (cursor);
    expect(all).toHaveLength(7);
    expect(new Set(all.map(({ id }) => id)).size).toBe(7);
    const times = all.map(({ receivedAt }) => receivedAt);
    expect(times).toEqual([...times].sort().reverse());
    const { items } = await person.sessions.activity.query({
      deviceId: second.deviceId,
    });
    expect(items.map(({ sessionId }) => sessionId)).toEqual([runs[1]]);
    expect(items[0]).toMatchObject({
      event: { type: "tracking.started" },
      machine: { id: second.deviceId },
    });
    const theirs = await person.sessions.activity.query({
      deviceId: foreign.mine.deviceId,
    });
    expect(theirs.items).toEqual([]);
  });
});
