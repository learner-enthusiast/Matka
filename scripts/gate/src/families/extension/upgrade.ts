import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { connect as connectTcp, type Socket } from "node:net";
import { connect as connectTls } from "node:tls";
import { sql } from "@matka/db/testing";
import fc from "fast-check";
import {
  connectSocket,
  device,
  until,
} from "../../../../../apps/server/test/helpers/device.ts";
import {
  buildHarness,
  disposableDatabase,
  WEB_ORIGIN,
} from "../../../../../apps/server/test/helpers/harness.ts";
import { linkSocket } from "../../../../../apps/server/test/helpers/link.ts";
import { testAuthority } from "../../../../../apps/server/test/helpers/tls.ts";
import { check, same, type Family } from "../../family.ts";

const LINK = "matka.v2";
const LIVE = "matka.live.v1";
const some = <T extends string>(...values: T[]) => fc.constantFrom(...values);
/** Mostly right, so that each wrong part is also seen alone. */
const mostly = <T extends string>(right: T, ...wrong: T[]) =>
  fc.oneof(
    { weight: 3, arbitrary: fc.constant(right) },
    { weight: 2, arbitrary: fc.constantFrom(...wrong) },
  );
const common = {
  tls: fc.boolean(),
  version: mostly("13", "8", "12", "x", "none"),
  key: mostly("good", "none", "short", "long"),
  method: mostly("GET", "POST", "PUT"),
  /** Changes nothing, and must not. */
  extra: fc.array(
    some(
      ...["x-forwarded-for", "cookie", "x-user-id", "x-device-id", "x-http"],
    ),
    { maxLength: 3 },
  ),
};
const machine = fc.record({
  kind: fc.constant("machine"),
  ...common,
  path: mostly(
    ...(["exact", "token in query", "slash", "case", "dots", "live"] as const),
  ),
  origin: mostly("none", "web", "evil", "null", "empty"),
  protocol: mostly(LINK, "none", "junk", "two", "live", "empty"),
  credential: fc.oneof(
    { weight: 3, arbitrary: some("good", "other", "lower case scheme") },
    {
      weight: 4,
      arbitrary: some(
        ...["none", "empty", "basic", "no scheme", "two spaces", "changed"],
        ...["cut", "longer", "revoked", "expired", "logged out", "person"],
        ...["agent", "random", "huge", "bad then good", "sql", "device id"],
      ),
    },
  ),
});
const page = fc.record({
  kind: fc.constant("page"),
  ...common,
  origin: mostly("web", "none", "own", "evil", "null", "suffix", "upper"),
  protocol: mostly("right", "none", "swapped", "ticket only", "name only"),
  ticket: fc.oneof(
    { weight: 2, arbitrary: some("good") },
    {
      weight: 3,
      arbitrary: some(
        ...["used", "changed", "short", "random", "person", "machine"],
        ...["empty", "in query"],
      ),
    },
  ),
});
const race = fc.record({
  kind: fc.constant("race"),
  how: some("revoke", "logout", "expire"),
  /** Milliseconds that the end of access comes after the request. */
  after: fc.integer({ min: 0, max: 60 }),
  protocol: some(LINK, "none"),
  machines: fc.integer({ min: 1, max: 3 }),
});
type Of<T> = T extends fc.Arbitrary<infer U> ? U : never;
type Machine = Of<typeof machine>;
type Page = Of<typeof page>;

/** Sends exactly these bytes, which no library would, and reads the answer. */
async function ask(
  port: number,
  ca: string | undefined,
  request: string,
): Promise<{ status: number; text: string; socket: Socket }> {
  const socket = ca
    ? connectTls({ port, host: "127.0.0.1", ca })
    : connectTcp({ port, host: "127.0.0.1" });
  let text = "";
  socket.on("data", (chunk: Buffer) => (text += chunk.toString("latin1")));
  socket.on("error", () => undefined);
  await once(socket, ca ? "secureConnect" : "connect");
  socket.write(request);
  await until(
    () => text.includes("\r\n\r\n") || socket.destroyed,
    "an answer to the request",
  );
  return {
    status: Number(/^HTTP\/1\.1 (\d{3})/u.exec(text)?.[1] ?? 0),
    ...{ text, socket },
  };
}

async function open() {
  const { database, cleanup } = await disposableDatabase();
  const harness = buildHarness(database);
  const authority = testAuthority();
  // The limits have scenarios of their own elsewhere.
  const options = {
    ...{ refusalsPerAddress: 1e9, connectionsPerMinute: 1e9, recheckMs: 40 },
    live: { perUser: 1e6 },
  };
  const plain = await harness.listen(options);
  const secure = await harness.listen(
    options,
    0,
    authority.issue("IP:127.0.0.1"),
  );
  const [good, other, revoked, expired, left] = await Promise.all(
    ["owner", "other", "owner", "owner", "owner"].map((owner) =>
      device(harness, owner),
    ),
  );
  if (!good || !other || !revoked || !expired || !left)
    throw new Error("Pairing");
  await harness
    .human("owner")
    .devices.revoke.mutate({ deviceId: revoked.deviceId });
  const expire = (deviceId: string) =>
    database.db.execute(
      sql`UPDATE device_credentials SET issued_at = now() - interval '2 days', expires_at = now() - interval '1 second' WHERE device_id = ${deviceId}`,
    );
  await expire(expired.deviceId);
  await harness.logout(left.token);
  const ticket = async (person: string) => {
    const response = await harness.app.request("/v1/live/ticket", {
      method: "POST",
      headers: { ...harness.bearer("human." + person), origin: WEB_ORIGIN },
    });
    return ((await response.json()) as { ticket: string }).ticket;
  };
  const change = (text: string) =>
    text.slice(0, -1) + (text.endsWith("A") ? "B" : "A");
  const at = (tls: boolean) => ({
    port: (tls ? secure : plain).port,
    ca: tls ? authority.ca : undefined,
  });

  function headers(
    { version, key, extra }: Machine | Page,
    more: readonly string[],
  ) {
    const keys = {
      good: randomBytes(16).toString("base64"),
      ...{ none: undefined, short: "abc", long: "A".repeat(200) },
    };
    const names: Record<string, string> = {
      "x-forwarded-for": "10.0.0.1",
      cookie: "__session=human.owner",
      "x-user-id": "owner",
      "x-device-id": good?.deviceId ?? "",
      "x-http": "1",
    };
    return [
      ...["Connection: Upgrade", "Upgrade: websocket"],
      ...(version === "none" ? [] : [`Sec-WebSocket-Version: ${version}`]),
      ...(keys[key] === undefined ? [] : [`Sec-WebSocket-Key: ${keys[key]}`]),
      ...[...new Set(extra)].map((name) => `${name}: ${names[name] ?? ""}`),
      ...more,
    ];
  }
  /**
   * The rest of a handshake, which RFC 6455 describes. Version 8 was its last
   * draft with the same frames, and the library still takes it.
   */
  const isHandshake = ({ version, key, method }: Machine | Page) =>
    (version === "13" || version === "8") && key === "good" && method === "GET";

  /** What nobody may find in an answer or in the log. */
  async function judge(
    answer: Awaited<ReturnType<typeof ask>>,
    expected: readonly number[],
    secret: string,
    before: number,
  ) {
    const { status, text, socket } = answer;
    try {
      check(
        expected.includes(status),
        `Status ${String(status)} instead of ${expected.join(" or ")}`,
      );
      if (status !== 101)
        await until(() => socket.destroyed || socket.readableEnded, "the end");
      if (secret.length > 8) {
        check(!text.includes(secret), "The answer repeats the credential");
        const logged = harness.logs.lines.slice(before).join("");
        check(!logged.includes(secret), "The log holds the credential");
      }
    } finally {
      socket.destroy();
    }
  }

  async function machineScenario(one: Machine) {
    const { credential, path, origin, protocol, method, tls } = one;
    const before = harness.logs.lines.length;
    if (!good || !other || !revoked || !expired || !left) return;
    const token = good.token;
    const lines: Record<typeof credential, (string | undefined)[]> = {
      good: [`Bearer ${token}`],
      other: [`Bearer ${other.token}`],
      "lower case scheme": [`bearer ${token}`],
      ...{ none: [], empty: [""], basic: [`Basic ${token}`] },
      "no scheme": [token],
      "two spaces": [`Bearer  ${token}`],
      changed: [`Bearer ${change(token)}`],
      cut: [`Bearer ${token.slice(0, -1)}`],
      longer: [`Bearer ${token}A`],
      revoked: [`Bearer ${revoked.token}`],
      expired: [`Bearer ${expired.token}`],
      "logged out": [`Bearer ${left.token}`],
      person: ["Bearer human.owner"],
      agent: ["Bearer agent.owner"],
      random: [`Bearer ${randomBytes(32).toString("base64url")}`],
      huge: [`Bearer ${"A".repeat(9_000)}`],
      "bad then good": ["Bearer wrong", `Bearer ${token}`],
      sql: ["Bearer ' OR 1=1 --"],
      "device id": [`Bearer ${good.deviceId}`],
    };
    const address = {
      exact: "/v1/device/socket",
      "token in query": `/v1/device/socket?token=${token}`,
      slash: "/v1/device/socket/",
      case: "/V1/device/socket",
      dots: "/v1/x/../device/socket",
      live: "/v1/live",
    }[path];
    const origins = {
      ...{ none: undefined, web: WEB_ORIGIN, evil: "https://evil.example" },
      ...{ null: "null", empty: "" },
    };
    const protocols: Record<string, string | undefined> = {
      ...{ [LINK]: LINK, none: undefined, junk: "chat", live: LIVE },
      ...{ two: `${LINK}, chat`, empty: "" },
    };
    const isKnown = ["good", "other", "lower case scheme"].includes(credential);
    // In the order of the document. The first thing that is wrong decides.
    const expected =
      path === "live"
        ? // Not a page, and it has no ticket.
          origin === "evil" || origin === "null"
          ? [403]
          : [400]
        : path !== "exact"
          ? [404]
          : origins[origin] !== undefined
            ? [403]
            : protocol !== LINK && protocol !== "none"
              ? [400]
              : !isKnown
                ? [401]
                : isHandshake(one)
                  ? [101]
                  : [400, 405, 426];
    const { port, ca } = at(tls);
    const more = [
      ...(lines[credential] ?? []).map(
        (line) => `Authorization: ${line ?? ""}`,
      ),
      ...(origins[origin] === undefined ? [] : [`Origin: ${origins[origin]}`]),
      ...(protocols[protocol] === undefined
        ? []
        : [`Sec-WebSocket-Protocol: ${protocols[protocol]}`]),
    ];
    const request = [
      `${method} ${address} HTTP/1.1`,
      `Host: 127.0.0.1:${String(port)}`,
      ...headers(one, more),
      ...["", ""],
    ].join("\r\n");
    const answer = await ask(port, ca, request);
    if (answer.status === 101) {
      // It is told who it is, and that is the machine of the credential.
      const mine = credential === "other" ? other : good;
      check(
        plain.sockets.isConnected(mine.deviceId) ||
          secure.sockets.isConnected(mine.deviceId),
        "Connected as somebody else",
      );
    }
    await judge(answer, expected, token, before);
  }

  async function pageScenario(one: Page) {
    const { origin, protocol, ticket: which, method, tls } = one;
    const before = harness.logs.lines.length;
    const { port, ca } = at(tls);
    const fresh = await ticket("owner");
    if (which === "used") {
      const first = await ask(
        port,
        ca,
        [
          "GET /v1/live HTTP/1.1",
          ...["Host: x", "Connection: Upgrade", "Upgrade: websocket"],
          "Sec-WebSocket-Version: 13",
          `Sec-WebSocket-Key: ${randomBytes(16).toString("base64")}`,
          `Sec-WebSocket-Protocol: ${LIVE}, matka.ticket.${fresh}`,
          ...["", ""],
        ].join("\r\n"),
      );
      same(first.status, 101, "The first use");
      first.socket.destroy();
    }
    const value = {
      ...{ good: fresh, used: fresh, changed: change(fresh), empty: "" },
      ...{ short: fresh.slice(1), person: "human.owner" },
      random: randomBytes(32).toString("base64url"),
      machine: good?.token ?? "",
      "in query": undefined,
    }[which];
    const named = `matka.ticket.${value ?? ""}`;
    const offered = {
      ...{ right: `${LIVE}, ${named}`, none: undefined },
      ...{ swapped: `${named}, ${LIVE}`, "ticket only": named },
      "name only": LIVE,
    }[value === undefined ? "name only" : protocol];
    const host = `127.0.0.1:${String(port)}`;
    const origins = {
      ...{ web: WEB_ORIGIN, none: undefined, own: `http://${host}` },
      ...{ evil: "https://evil.example", null: "null" },
      ...{ suffix: WEB_ORIGIN + ".evil.example", upper: "HTTP://X" },
    };
    const mayAsk = origin === "web" || origin === "none" || origin === "own";
    const wellFormed =
      protocol === "right" &&
      ["good", "used", "changed", "random"].includes(which);
    // A machine's token may have the form of a ticket. It is none.
    const ambiguous = protocol === "right" && which === "machine";
    const expected =
      which === "in query"
        ? [404]
        : !mayAsk
          ? [403]
          : ambiguous
            ? [400, 401]
            : !wellFormed
              ? [400]
              : which !== "good"
                ? [401]
                : isHandshake(one)
                  ? [101]
                  : [400, 405, 426];
    const answer = await ask(
      port,
      ca,
      [
        `${method} /v1/live${which === "in query" ? `?ticket=${fresh}` : ""} HTTP/1.1`,
        `Host: ${host}`,
        ...headers(one, [
          ...(origins[origin] === undefined
            ? []
            : [`Origin: ${origins[origin]}`]),
          ...(offered === undefined
            ? []
            : [`Sec-WebSocket-Protocol: ${offered}`]),
        ]),
        ...["", ""],
      ].join("\r\n"),
    );
    if (answer.status === 101)
      check(!answer.text.includes("matka.ticket"), "The ticket is repeated");
    await judge(answer, expected, fresh, before);
  }

  let racers = 0;
  /** Access ends at the very moment in which machines connect. */
  async function raceScenario({ how, after, protocol, machines }: Race) {
    const owner = `racer${String(++racers)}`;
    const mine = await Promise.all(
      Array.from({ length: machines }, () => device(harness, owner)),
    );
    const [target, ...bystanders] = mine;
    if (!target) return;
    const connecting = mine.map(({ token }) =>
      protocol === "none"
        ? connectSocket(plain.origin, token)
        : linkSocket(plain.origin, token),
    );
    await new Promise((resolve) => setTimeout(resolve, after));
    if (how === "revoke")
      await harness
        .human(owner)
        .devices.revoke.mutate({ deviceId: target.deviceId });
    else if (how === "logout") await harness.logout(target.token);
    else await expire(target.deviceId);
    const [first, ...rest] = await Promise.all(connecting);
    try {
      if (first?.refused() === undefined)
        same(
          await until(() => first?.closed(), "the end of its access"),
          4401,
          "Close code",
        );
      else same(first.refused(), 401, "Status");
      check(!plain.sockets.isConnected(target.deviceId), "Still connected");
      for (const [n, one] of rest.entries()) {
        same(one.closed(), undefined, "Another machine lost its connection");
        check(
          plain.sockets.isConnected(bystanders[n]?.deviceId ?? ""),
          "Another machine is missing",
        );
      }
      const again = await linkSocket(plain.origin, target.token);
      same(again.refused(), 401, "Connecting again");
    } finally {
      for (const one of [first, ...rest]) one?.close();
    }
  }
  return {
    ...{ machineScenario, pageScenario, raceScenario },
    async close() {
      await Promise.all([plain.close(), secure.close()]);
      authority.remove();
      await cleanup();
    },
  };
}
type Race = Of<typeof race>;

export const upgrade: Family = {
  id: "upgrade",
  title: "Who may connect, decided before the connection is upgraded",
  minimum: 1_500,
  environment:
    "Real: HTTP and TLS on sockets, the production handshake, credentials and tickets in PostgreSQL and memory. Simulated: a person's identity",
  database: true,
  async open() {
    const world = await open();
    return {
      scenarios: fc.oneof(
        { weight: 6, arbitrary: machine },
        { weight: 5, arbitrary: page },
        { weight: 1, arbitrary: race },
      ),
      async run(scenario) {
        if (scenario.kind === "machine")
          await world.machineScenario(scenario as unknown as Machine);
        else if (scenario.kind === "page")
          await world.pageScenario(scenario as unknown as Page);
        else await world.raceScenario(scenario as unknown as Race);
      },
      close: () => world.close(),
    };
  },
};
