import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { schema, type DatabaseHandle } from "@matka/db";
import { paths } from "@matka/protocol";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { until } from "./helpers/device.ts";
import {
  buildHarness,
  disposableDatabase,
  machine as startOf,
  postgresReady,
} from "./helpers/harness.ts";
import { machine, type Machine } from "./helpers/machine.ts";
import { connectAgent } from "./helpers/mcp.ts";

/** Part of every attack, so it can be found wherever it ends up. */
const MARK = "zq9inj";
const attacks = [
  `${MARK}' OR '1'='1`,
  `${MARK}'; DROP TABLE users; --`,
  `${MARK}') UNION SELECT token_digest FROM device_credentials --`,
  `${MARK}' AND (SELECT pg_sleep(3)) IS NULL --`,
  `${MARK}"; DELETE FROM events; /*`,
  `${MARK}$$; TRUNCATE sessions CASCADE; $$`,
  `${MARK}\\'; UPDATE devices SET user_id = NULL; --`,
  `${MARK}%' ESCAPE '!' OR name LIKE '%`,
  `$1 ${MARK} \${1} {{1}} ?::uuid`,
  `${MARK}＇ OR ＇1＇=＇1`,
];

const ready = await postgresReady();
describe.runIf(ready)("hostile text in every input", () => {
  let database: DatabaseHandle;
  let cleanup: () => Promise<void>;
  let harness: ReturnType<typeof buildHarness>;
  let server: Awaited<ReturnType<typeof harness.listen>>;
  let mine: Machine;
  /** Every statement that PostgreSQL was given, without its values. */
  const statements: string[] = [];
  /** How often an attack was sent as a value, which is where it belongs. */
  let values = 0;
  const owner = "attacked";
  beforeAll(async () => {
    ({ database, cleanup } = await disposableDatabase());
    const seen = new WeakSet();
    database.pool.on("acquire", (client) => {
      if (seen.has(client)) return;
      seen.add(client);
      const query = client.query.bind(client) as (
        ...args: unknown[]
      ) => unknown;
      client.query = ((...args: unknown[]) => {
        const [first, second] = args;
        const { text, values: own } = (
          typeof first === "string" ? { text: first } : first
        ) as { text: string; values?: unknown[] };
        statements.push(text);
        const given = own ?? (Array.isArray(second) ? second : []);
        if (
          JSON.stringify(given, (_, one: unknown) =>
            typeof one === "bigint" ? String(one) : one,
          ).includes(MARK)
        )
          values++;
        return query(...args);
      }) as typeof client.query;
    });
    harness = buildHarness(database);
    server = await harness.listen();
    mine = await machine(harness, server.origin, owner);
  });
  afterAll(async () => {
    await mine.stop();
    await server.close();
    await cleanup();
  });

  /** Refused or harmless, but quick, and never an internal error. */
  async function harmless(action: () => Promise<unknown>) {
    const started = performance.now();
    const result = await action().catch((error: unknown) => {
      const { data } = error as { data?: { code?: string } };
      expect(["BAD_REQUEST", "NOT_FOUND", "TOO_MANY_REQUESTS"]).toContain(
        data?.code,
      );
      return undefined;
    });
    expect(performance.now() - started).toBeLessThan(2_500);
    return result;
  }
  const position = (at: string, id: string) =>
    Buffer.from(JSON.stringify([at, id])).toString("base64url");

  it.each(attacks)("the dashboard's API: %s", async (attack) => {
    const api = harness.human(owner);
    const session = await mine.session("claude_code", "prompts");
    const sessionId = (await mine.runId(session)) ?? "";
    const found = await harmless(() =>
      api.sessions.list.query({ search: attack }),
    );
    // The machine may still be telling the server about the session.
    await until(() =>
      api.sessions.get.query({ sessionId }).catch(() => undefined),
    );
    // A condition that is always true would find the session.
    expect(found).toMatchObject({ items: [] });
    const id = "00000000-0000-4000-8000-000000000000";
    const cursors = [
      position("2026-01-01T00:00:00.000000Z", attack),
      position(attack, id),
      Buffer.from(JSON.stringify(attack)).toString("base64url"),
      attack,
    ];
    for (const cursor of cursors) {
      for (const list of [
        () => api.sessions.list.query({ cursor }),
        () => api.sessions.events.query({ sessionId, cursor }),
        () => api.interventions.list.query({ cursor }),
        () => api.interventions.audit.query({ cursor }),
      ])
        expect(await harmless(list)).toBeUndefined();
    }
    for (const call of [
      () => api.sessions.get.query({ sessionId: attack }),
      () => api.sessions.list.query({ deviceId: attack }),
      () => api.sessions.list.query({ agent: attack as "codex" }),
      () => api.sessions.list.query({ status: [attack as "idle"] }),
      () => api.interventions.get.query({ id: attack }),
      () => api.devices.revoke.mutate({ deviceId: attack }),
      () => api.deviceAuth.lookup.mutate({ userCode: attack }),
    ])
      expect(
        ((await harmless(call)) as { status?: string } | undefined)?.status ??
          "refused",
      ).not.toBe("pending");
    // Free text is kept exactly, by the server and on the machine.
    const place = await until(
      async () => (await api.sessions.get.query({ sessionId })).promptInputId,
    );
    await api.interventions.decide.mutate({
      ...{ id: place, sessionId },
      decision: { kind: "prompt", text: attack },
    });
    const stored = await api.interventions.get.query({ id: place });
    expect(stored.decision).toEqual({ kind: "prompt", text: attack });
    await until(
      async () =>
        (await api.interventions.get.query({ id: place })).state === "received",
    );
    const output = await mine.hook("claude_code", "PostToolUse", session);
    await output?.written?.();
    expect(output?.text).toContain(JSON.stringify(attack).slice(1, -1));
  });

  it.each(attacks)("machines and agents: %s", async (attack) => {
    const started = await harness.post(paths.start, {
      ...startOf(),
      ...{ name: attack.slice(0, 60), os: attack.slice(0, 30) },
    });
    expect([201, 400, 429]).toContain(started.status);
    if (started.status === 201) {
      const { userCode } = (await started.json()) as { userCode: string };
      const api = harness.human(owner + "-named");
      await api.deviceAuth.approve.mutate(
        await harness.review(owner + "-named", userCode),
      );
    }
    for (const token of [attack, "matka_dev_" + attack, "human." + attack])
      expect(
        (
          await harness.app.request(paths.me, {
            headers: { authorization: encodeURI(`Bearer ${token}`) },
          })
        ).status,
      ).toBe(401);
    // As the agent's own ID of a session, from the hook to PostgreSQL.
    await mine.hook("claude_code", "SessionStart", attack, {
      source: "startup",
    });
    const selector = { agent: "claude_code" as const, id: attack };
    const { destination } = mine;
    await mine.client
      .request("track", { selector })
      .then(() => mine.client.request("share", { selector, destination }))
      .catch(() => undefined);
    const agent = await connectAgent(harness, owner, {
      name: attack.slice(0, 80),
    });
    for (const [tool, args] of [
      ["list_sessions", { search: attack }],
      ["list_sessions", { cursor: attack }],
      ["get_session", { sessionId: attack }],
      ["get_pending_input", { inputId: attack }],
      ["list_session_events", { sessionId: attack }],
      ["get_message_status", { messageId: attack }],
    ] as const) {
      const { data, error } = await agent.call<{ items?: unknown[] }>(
        tool,
        args,
      );
      if (error) expect(error).not.toBe("INTERNAL_ERROR");
      else expect(data?.items?.length ?? 0).toBeLessThan(2);
    }
    await agent.close();
  });

  it("never became part of a statement, and changed nothing", async () => {
    expect(statements.length).toBeGreaterThan(200);
    expect(values).toBeGreaterThan(attacks.length * 3);
    expect(statements.filter((text) => text.includes(MARK))).toEqual([]);
    const { db } = database;
    expect((await db.select().from(schema.users)).length).toBeGreaterThan(0);
    expect((await db.select().from(schema.events)).length).toBeGreaterThan(0);
    const all = await db.select().from(schema.sessions);
    expect(all.length).toBeGreaterThanOrEqual(attacks.length);
    const logs = harness.logs.lines.join("");
    expect(logs).not.toContain(MARK);
  });
});

const sourcesOf = (directory: string) =>
  existsSync(directory)
    ? readdirSync(directory, { recursive: true, encoding: "utf8" })
        .filter((path) => /\.tsx?$/u.test(path))
        .map((path) => join(directory, path))
    : [];
/** Values belong in parameters. This keeps it that way in new code. */
it("no source file writes a value into a statement", () => {
  const root = resolve(import.meta.dirname, "../../..");
  const allowed = [
    // A name that was checked against a pattern, numbers, and conditions
    // that are fixed text in the same file with ? for every value.
    "LISTEN ${channel}",
    "SELECT * FROM runs WHERE ${where}",
    "UPDATE runs SET session_open = 0 WHERE ${where}",
    "SELECT stream FROM uploads WHERE ${where}",
    "DELETE FROM uploads WHERE ${where}",
    "SELECT * FROM uploads WHERE state = 'active' AND ${where}",
    "UPDATE runs SET state = 'closing', reason = ?, closed_at = ?, not_before = 0 WHERE ${where}",
    "PRAGMA max_page_count = ${String(pages)}; PRAGMA journal_size_limit = ${String(4 * MIB)};",
    "PRAGMA user_version = ${String(schema.version)}",
  ];
  const found: string[] = [];
  for (const group of ["apps", "packages"])
    for (const name of readdirSync(join(root, group)))
      for (const file of sourcesOf(join(root, group, name, "src"))) {
        const text = readFileSync(file, "utf8");
        if (/sql\.raw\(|sql\.identifier\(/u.test(text)) found.push(file);
        const plain =
          /(?<!sql|>)`(\s*(?:SELECT|INSERT|UPDATE|DELETE|LISTEN|NOTIFY|PRAGMA|CREATE|DROP)\s[^`]*\$\{[^`]*)`/gu;
        for (const [, statement = ""] of text.matchAll(plain)) {
          // Fixed text of the outbox, in several places of one statement.
          const isFixed =
            file.endsWith("sync/outbox.ts") &&
            [...statement.matchAll(/\$\{([^}]*)\}/gu)].every(
              ([, name]) => name === "WAITING",
            );
          if (
            !isFixed &&
            !allowed.includes(statement) &&
            !statement.includes("${streams}")
          )
            found.push(`${file}: ${statement}`);
        }
      }
  expect(found).toEqual([]);
});
