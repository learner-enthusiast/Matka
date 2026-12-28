import { randomUUID } from "node:crypto";
import { once } from "node:events";
import tls from "node:tls";
import type { DatabaseHandle } from "@matka/db";
import { eq, schema, sql } from "@matka/db/testing";
import { paths, socketCloseCodes } from "@matka/protocol";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { batchOf } from "./helpers/batches.ts";
import { device, permission, until } from "./helpers/device.ts";
import {
  buildHarness,
  disposableDatabase,
  postgresReady,
} from "./helpers/harness.ts";
import { linkSocket } from "./helpers/link.ts";
import { bash, machine, spoken, type Machine } from "./helpers/machine.ts";
import { testAuthority } from "./helpers/tls.ts";

const ready = await postgresReady();
const approve = { kind: "permission", action: "approve" } as const;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Real TLS, the upgrade handler that production uses and real PostgreSQL. The
 * authority that signed the certificate exists only here, and the daemon
 * checks certificates as always.
 */
describe.runIf(ready)("the connection of a machine over TLS", () => {
  let database: DatabaseHandle;
  let cleanup: () => Promise<void>;
  let harness: ReturnType<typeof buildHarness>;
  const authority = testAuthority();
  const trusted = tls.getCACertificates("default");
  const { ca } = authority;
  type Server = Awaited<ReturnType<typeof harness.listen>>;
  let server: Server;
  const open: { close: () => unknown }[] = [];
  let machines: Machine[] = [];
  let people = 0;

  const serve = async (options: Parameters<typeof harness.listen>[0] = {}) => {
    const made = await harness.listen(
      ...([options, 0, authority.issue("IP:127.0.0.1")] as const),
    );
    open.push(made);
    return made;
  };
  beforeAll(async () => {
    tls.setDefaultCACertificates([...trusted, ca]);
    ({ database, cleanup } = await disposableDatabase());
    harness = buildHarness(database);
    server = await harness.listen({}, 0, authority.issue("IP:127.0.0.1"));
  });
  afterEach(async () => {
    await Promise.all(machines.splice(0).map((one) => one.stop()));
    machines = [];
    for (const one of open.splice(0).reverse()) await one.close();
  });
  afterAll(async () => {
    tls.setDefaultCACertificates(trusted);
    await server.close();
    await cleanup();
    authority.remove();
  });

  async function connect(
    token: string | undefined,
    options: Parameters<typeof linkSocket>[2] = {},
    to: Server = server,
  ) {
    const socket = await linkSocket(to.origin, token, { ca, ...options });
    open.push(socket);
    return socket;
  }
  /** A paired machine with an open question, connected or not. */
  async function asking() {
    const owner = `linked${String(people++)}`;
    const mine = await device(harness, owner);
    await mine.remote(true);
    const question = await mine.ask({ ttlSeconds: 600 });
    const person = harness.human(owner);
    const decide = (target = question) =>
      person.interventions.decide.mutate({
        ...{ id: target.id, sessionId: target.runId, decision: approve },
      });
    const state = async (id = question.id) =>
      (await person.interventions.get.query({ id })).state;
    return { ...{ owner, mine, question, person, decide, state } };
  }

  it("upgrades a paired machine, and says 101 to nobody else", async () => {
    const { mine } = await asking();
    const good = await connect(mine.token);
    expect(good.upgraded()).toBe(true);
    expect(good.frames[0]).toMatchObject({
      ...{ v: 2, type: "ready", deviceId: mine.deviceId },
    });
    expect(good.socket.protocol).toBe("matka.v2");
    good.close();
    await until(() => server.sockets.size() === 0);

    const other = await asking();
    const { person } = other;
    const revoked = other.mine.token;
    await person.devices.revoke.mutate({ deviceId: other.mine.deviceId });
    const expired = await asking();
    await database.db
      .update(schema.deviceCredentials)
      .set({
        issuedAt: sql`now() - interval '2 days'`,
        expiresAt: sql`now() - interval '1 second'`,
      })
      .where(eq(schema.deviceCredentials.deviceId, expired.mine.deviceId));
    const token = mine.token;
    const wrong: [string, number, Parameters<typeof connect>][] = [
      ["no credential", 401, [undefined]],
      ["an unknown one", 401, ["matka_dev_" + "x".repeat(43)]],
      ["one that is no token", 401, ["' OR 1=1 --"]],
      ["one that lost its end", 401, [token.slice(0, -1)]],
      ["a person's token", 401, ["human.alice"]],
      ["a token of an agent", 401, ["oauth.alice"]],
      ["a revoked one", 401, [revoked]],
      ["an expired one", 401, [expired.mine.token]],
      [
        "another scheme",
        401,
        [undefined, { headers: { authorization: `Basic ${token}` } }],
      ],
      [
        "a cookie",
        401,
        [undefined, { headers: { cookie: `__session=${token}` } }],
      ],
      [
        "a browser",
        403,
        [token, { headers: { origin: "https://matka.example" } }],
      ],
      [
        "a token in the address",
        404,
        [undefined, { path: `${paths.socket}?token=${token}` }],
      ],
      ["another path", 404, [token, { path: "/v1/device/socket/" }]],
      ["an unknown contract", 400, [token, { protocol: "matka.v3" }]],
      ["a token as the contract", 400, [undefined, { protocol: token }]],
    ];
    const results = await Promise.all(
      wrong.map(async ([name, , args]) => {
        const socket = await connect(...args);
        return [name, socket.refused(), socket.upgraded()];
      }),
    );
    expect(results).toEqual(
      wrong.map(([name, status]) => [name, status, false]),
    );
    expect(server.sockets.size()).toBe(0);
    const written = harness.logs.lines.join("");
    for (const secret of [token, revoked, expired.mine.token, "Bearer"])
      expect(written).not.toContain(secret);
    expect(harness.logs.records("device refused").length).toBeGreaterThan(10);
  });

  it("refuses a handshake that is no WebSocket, after checking who asks", async () => {
    const { mine } = await asking();
    const raw = async (lines: string[]) => {
      const socket = tls.connect({ port: server.port, host: "127.0.0.1", ca });
      await once(socket, "secureConnect");
      socket.write([...lines, "", ""].join("\r\n"));
      let text = "";
      socket.on("data", (chunk) => (text += String(chunk)));
      await once(socket, "close");
      return Number(/^HTTP\/1\.1 (\d+)/u.exec(text)?.[1]);
    };
    const start = [`GET ${paths.socket} HTTP/1.1`, "Host: 127.0.0.1"];
    const upgrade = ["Connection: Upgrade", "Upgrade: websocket"];
    const auth = `Authorization: Bearer ${mine.token}`;
    const key = `Sec-WebSocket-Key: ${Buffer.alloc(16).toString("base64")}`;
    const version = "Sec-WebSocket-Version: 13";
    // Without a credential nobody learns what else is wrong.
    expect(await raw([...start, ...upgrade, key])).toBe(401);
    expect(await raw([...start, ...upgrade, auth, version])).toBe(400);
    expect(
      await raw([...start, ...upgrade, auth, version, "Sec-WebSocket-Key: x"]),
    ).toBe(400);
    expect(
      await raw([...start, ...upgrade, auth, key, "Sec-WebSocket-Version: 7"]),
    ).toBeGreaterThanOrEqual(400);
    expect(
      await raw([...start, ...upgrade, auth, `X-Large: ${"x".repeat(20_000)}`]),
    ).toBe(431);
    expect(server.sockets.size()).toBe(0);
  });

  it("the daemon sends its credential to no server that it cannot trust", async () => {
    const foreign = testAuthority();
    open.push({
      close: () => {
        foreign.remove();
      },
    });
    for (const certificate of [
      authority.issue("DNS:other.example"),
      foreign.issue("IP:127.0.0.1"),
    ]) {
      const fake = await harness.listen({}, 0, certificate);
      open.push(fake);
      let requests = 0;
      fake.onUpgrade(() => requests++);
      const mine = await machine(
        ...[harness, fake.origin, `untrusting${String(people++)}`],
      );
      machines.push(mine);
      await until(async () => (await mine.status()).link.reason === "tls");
      expect((await mine.status()).link.state).not.toBe("connected");
      await pause(300);
      expect(requests).toBe(0);
    }
  });

  it("a whole session uses one connection and no HTTP at all", async () => {
    const owner = `journey${String(people++)}`;
    const mine = await machine(harness, server.origin, owner);
    machines.push(mine);
    await until(async () => (await mine.status()).link.state === "connected");
    const before = harness.logs.records("http request").length;
    const api = harness.human(owner);
    const session = await mine.session();
    const asked = mine.ask("claude_code", session, bash("ls"));
    const [item] = await until(async () => {
      const { items } = await api.interventions.list.query({});
      return items.length === 1 && items;
    });
    if (!item) throw new Error("No question");
    await api.interventions.decide.mutate({
      ...{ id: item.id, sessionId: item.sessionId, decision: approve },
    });
    expect(spoken(await asked)?.behavior).toBe("allow");
    const { get } = api.interventions;
    await until(
      async () => (await get.query({ id: item.id })).state === "handed_off",
    );
    await mine.client.request("unshare", { selector: { id: session } });
    await until(async () => {
      const [row] = await database.db
        .select()
        .from(schema.sessions)
        .where(eq(schema.sessions.agentSessionId, session));
      return row?.endReason === "unshared";
    });
    // People's calls in this test do not pass through the listener.
    expect(harness.logs.records("http request")).toHaveLength(before);
    expect(server.sockets.size()).toBe(1);

    // Losing the right ends it for good. Pairing again starts a new one.
    await api.devices.revoke.mutate({ deviceId: mine.deviceId });
    await until(async () => (await mine.status()).link.state === "refused");
    expect(server.sockets.size()).toBe(0);
    const again = await harness.pair(owner);
    await mine.store.saveCredentials({
      ...{ version: 1, server: server.origin, webOrigin: server.origin },
      token: again.token,
      deviceId: (again.body["device"] as { id: string }).id,
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    await mine.client.request("paired", {});
    await until(async () => (await mine.status()).link.state === "connected");
    await mine.daemon().close();
    await until(() => server.sockets.size() === 0);
  });

  it("a command waits for a machine that is away, and arrives once", async () => {
    const { mine, question, decide, state } = await asking();
    await decide();
    expect(await state()).toBe("submitted");
    const first = await connect(mine.token);
    // The machine does not even know that there is something.
    first.sync();
    await until(() => first.commands().length === 1);
    const [frame] = first.commands();
    expect(frame?.generation).toBe(
      first.frames[0]?.type === "ready" ? first.frames[0].generation : "",
    );
    expect(frame?.command).toMatchObject({
      ...{ commandId: question.id, runId: question.runId },
      ...{ deviceId: mine.deviceId },
      payload: { type: "answer", decision: approve },
    });
    expect(Date.parse(frame?.command.expiresAt ?? "")).toBeGreaterThan(
      Date.now(),
    );
    expect(await state()).toBe("sent");
    // It was not confirmed, so another connection gets the same command.
    first.close();
    const second = await connect(mine.token);
    second.sync();
    await until(() => second.commands().length === 1);
    const [repeated] = second.commands();
    expect(repeated?.command.commandId).toBe(question.id);
    expect(repeated?.command.deliveryId).not.toBe(frame?.command.deliveryId);
    const report = { v: 1, id: question.id };
    expect(
      await second.call("report", { ...report, outcome: "received" }),
    ).toEqual({ status: "recorded" });
    expect(await state()).toBe("received");
    expect(
      await second.call("report", { ...report, outcome: "handed_off" }),
    ).toEqual({ status: "recorded" });
    // A late or repeated report changes nothing any more.
    await second.call("report", {
      ...{ ...report, outcome: "closed", reason: "timed_out" },
    });
    expect(await state()).toBe("handed_off");
    second.close();
    const third = await connect(mine.token);
    third.sync([question.id]);
    await third.call("consent", { v: 1, enabled: true });
    expect(third.commands()).toEqual([]);
  });

  it("repeats a command without a receipt, but not without end", async () => {
    const strict = await serve({ receiptMs: 60 });
    const { mine, question, decide } = await asking();
    const socket = await connect(mine.token, {}, strict);
    await decide();
    await until(() => socket.commands().length === 3);
    await pause(250);
    const ids = socket.commands().map(({ command }) => command.commandId);
    expect(ids).toEqual([question.id, question.id, question.id]);

    const next = await mine.ask({ ttlSeconds: 600 });
    await decide(next);
    await until(() => socket.commands().length > 3);
    await socket.call("report", { v: 1, id: next.id, outcome: "received" });
    // On a busy computer the receipt itself can take longer than 60 ms.
    const sent = socket.commands().length;
    expect(sent).toBeLessThan(6);
    await socket.call("report", { v: 1, id: next.id, outcome: "uncertain" });
    await pause(250);
    // Nobody knows whether it was applied, so it is never sent again.
    expect(socket.commands()).toHaveLength(sent);
  });

  it("sends nothing that expired, was withdrawn or whose run ended", async () => {
    const [late, off, over] = [await asking(), await asking(), await asking()];
    for (const one of [late, off, over]) await one.decide();
    await database.db
      .update(schema.pendingInputs)
      .set({
        createdAt: sql`now() - interval '20 minutes'`,
        answeredAt: sql`now() - interval '10 minutes'`,
        expiresAt: sql`now() - interval '9 minutes'`,
      })
      .where(eq(schema.pendingInputs.id, late.question.id));
    await off.mine.remote(false);
    await over.mine.end(over.question.runId);
    for (const [one, status] of [
      ...[[late, "expired"] as const, [off, "cancelled"] as const],
      [over, "cancelled"] as const,
    ]) {
      const socket = await connect(one.mine.token);
      socket.sync([one.question.id]);
      await until(() => socket.frames.length > 1);
      expect(socket.frames.slice(1)).toEqual([
        { v: 2, type: "closed", id: one.question.id, status },
      ]);
    }
  });

  it("nobody reaches the questions, runs or commands of another machine", async () => {
    const [mine, theirs] = [await asking(), await asking()];
    const socket = await connect(mine.mine.token);
    const victim = await connect(theirs.mine.token);
    const { id, runId } = theirs.question;
    await theirs.decide();
    await until(() => victim.commands().length === 1);
    socket.sync([id]);
    await until(() => socket.frames.length > 1);
    expect(socket.frames.slice(1)).toEqual([
      { v: 2, type: "closed", id, status: "unknown" },
    ]);
    for (const outcome of ["received", "handed_off"])
      expect(await socket.call("report", { v: 1, id, outcome })).toEqual({
        status: "unknown",
      });
    expect(
      await socket.call("end_run", {
        ...{ v: 1, runId, reason: "unshared" },
        endedAt: new Date().toISOString(),
      }),
    ).toEqual({ status: "unknown" });
    expect(
      await socket.call("register", {
        ...{ v: 1, id: randomUUID(), runId, request: permission },
        ttlSeconds: 60,
      }),
    ).toMatchObject({ status: "refused", reason: "unknown_run" });
    // Even with the ID of their run, the events belong to who sent them.
    socket.say(
      batchOf("events", {
        v: 1,
        run: {
          ...{
            id: runId,
            agent: "claude_code",
            agentSessionId: "stolen-session",
          },
          startedAt: new Date().toISOString(),
        },
        events: [
          {
            ...{ id: randomUUID(), seq: "1", status: "working" },
            ...{ occurredAt: new Date().toISOString() },
            event: { type: "tracking.started" },
          },
        ],
      }),
    );
    await until(() => socket.replies().length === 1);
    expect(socket.replies()[0]).toMatchObject({
      ...{ type: "batch_rejected", reason: "conflict" },
    });
    expect(await theirs.state()).toBe("sent");
    expect(socket.commands()).toEqual([]);
  });

  it("the newest connection counts, and the older one is cut off", async () => {
    const { mine, question, decide } = await asking();
    const older = await connect(mine.token);
    const newer = await connect(mine.token);
    await until(() => older.closed() !== undefined);
    expect(older.closed()).toBe(socketCloseCodes.replaced);
    await decide();
    await until(() => newer.commands().length === 1);
    expect(older.commands()).toEqual([]);
    expect(server.sockets.size()).toBe(1);
    // Many at once leave exactly one, and that one works.
    const many = await Promise.all(
      Array.from({ length: 10 }, () => connect(mine.token)),
    );
    await until(
      () => many.filter((one) => one.closed() === undefined).length === 1,
    );
    expect(server.sockets.size()).toBe(1);
    const last = many.find((one) => one.closed() === undefined);
    last?.sync();
    await until(() => last?.commands().length === 1);
    expect(last?.commands()[0]?.command.commandId).toBe(question.id);
  });

  it("access that ends closes the connection, however it ended", async () => {
    const quick = await serve({ recheckMs: 50 });
    const { mine, person } = await asking();
    const socket = await connect(mine.token);
    await person.devices.revoke.mutate({ deviceId: mine.deviceId });
    await until(() => socket.closed() !== undefined);
    expect(socket.closed()).toBe(socketCloseCodes.unauthorized);

    // Nobody tells this process about an expiry. It finds out itself.
    const other = await asking();
    const watched = await connect(other.mine.token, {}, quick);
    await pause(150);
    expect(watched.closed()).toBeUndefined();
    const expire = (deviceId: string) =>
      database.db
        .update(schema.deviceCredentials)
        .set({
          issuedAt: sql`now() - interval '2 days'`,
          expiresAt: sql`now() - interval '1 second'`,
        })
        .where(eq(schema.deviceCredentials.deviceId, deviceId));
    await expire(other.mine.deviceId);
    await until(() => watched.closed() !== undefined);
    expect(watched.closed()).toBe(socketCloseCodes.unauthorized);

    // Even before that, nothing that it sends is stored.
    const last = await asking();
    const late = await connect(last.mine.token);
    await expire(last.mine.deviceId);
    void late
      .call("report", { v: 1, id: last.question.id, outcome: "received" })
      .catch(() => undefined);
    await until(() => late.closed() !== undefined);
    expect(late.closed()).toBe(socketCloseCodes.unauthorized);
  });

  it("closes a connection that sends nonsense or something forbidden", async () => {
    const { mine, question } = await asking();
    const bad: (string | Buffer)[] = [
      ...["", "{", "[]", "null", '"sync"', "1e999", '{"v":2}'],
      JSON.stringify({ v: 1, type: "sync", ids: [] }),
      JSON.stringify({
        v: 2,
        type: "sync",
        open: Array(289).fill(question.id),
      }),
      JSON.stringify({ v: 2, type: "sync", open: [], deviceId: randomUUID() }),
      JSON.stringify({ v: 2, type: "command", command: {} }),
      JSON.stringify({ v: 2, type: "ready", generation: randomUUID() }),
      JSON.stringify({
        ...{ v: 2, type: "request", n: 1, call: "decide" },
        body: { id: question.id, decision: approve },
      }),
      JSON.stringify({ v: 2, type: "request", n: 1, call: "report", body: {} }),
      Buffer.from("binary"),
      "x".repeat(800 * 1024),
    ];
    for (const message of bad) {
      const socket = await connect(mine.token);
      socket.socket.send(message, () => undefined);
      await until(() => socket.closed() !== undefined, "closed");
      expect([socketCloseCodes.invalid, 1009]).toContain(socket.closed());
    }
  });
});
