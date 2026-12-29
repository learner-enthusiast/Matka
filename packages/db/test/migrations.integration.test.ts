import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  APPLICATION_TABLES,
  connectDisposable,
  createDisposablePostgres,
  migrateDisposable,
  probePostgresAdmin,
  type DisposablePostgres,
} from "./helpers/disposable-postgres.ts";
import { runMigrations } from "../src/migrate.ts";

const baseUrl =
  process.env["MATKA_TEST_DATABASE_URL"] ?? process.env["DATABASE_URL"];

let adminReady = false;
if (typeof baseUrl === "string" && baseUrl.length > 0) {
  adminReady = await probePostgresAdmin(baseUrl);
}

function expectPgError(promise: Promise<unknown>, code: string): Promise<void> {
  return expect(promise).rejects.toMatchObject({ code });
}

async function insertUser(pool: pg.Pool, clerkUserId: string): Promise<string> {
  const id = randomUUID();
  await pool.query(`INSERT INTO users (id, clerk_user_id) VALUES ($1, $2)`, [
    id,
    clerkUserId,
  ]);
  return id;
}

async function insertDevice(
  pool: pg.Pool,
  userId: string,
  machineId = randomUUID(),
): Promise<string> {
  const id = randomUUID();
  await pool.query(
    `INSERT INTO devices (id, user_id, machine_id, name, os, cli_version)
     VALUES ($1, $2, $3, 'workstation', 'linux', '0.0.1')`,
    [id, userId, machineId],
  );
  return id;
}

async function insertSession(
  pool: pg.Pool,
  deviceId: string,
  sessionId = randomUUID(),
) {
  const started = new Date("2025-01-01T00:00:00.000Z");
  const last = new Date("2025-01-01T00:01:00.000Z");
  await pool.query(
    `INSERT INTO sessions (
      id, device_id, agent_session_id, agent, status, started_at, last_event_at
    ) VALUES ($1, $2, 'conv-1', 'codex', 'working', $3, $4)`,
    [sessionId, deviceId, started, last],
  );
  return sessionId;
}

describe.runIf(adminReady)("PostgreSQL migrations", () => {
  let disposable: DisposablePostgres;
  let pool: pg.Pool;

  beforeAll(async () => {
    disposable = await createDisposablePostgres(baseUrl ?? "");
    await migrateDisposable(disposable);
    const handle = await connectDisposable(disposable);
    pool = handle.pool;
    await handle.close();
    pool = new pg.Pool({ connectionString: disposable.connectionString });
  }, 60_000);

  afterAll(async () => {
    await pool.end();
    await disposable.cleanup();
  }, 30_000);

  it("creates twenty-one application tables and migration metadata", async () => {
    const { rows } = await pool.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
    );
    const names = rows.map((r) => r.tablename);
    for (const table of APPLICATION_TABLES) {
      expect(names).toContain(table);
    }
    const migrationMeta = await pool.query<{ exists: boolean }>(
      `SELECT to_regclass('drizzle.__drizzle_migrations') IS NOT NULL AS exists`,
    );
    expect(migrationMeta.rows[0]?.exists).toBe(true);
  });

  it("survives losing a connection in the middle of a transaction", async () => {
    const [one, other] = await Promise.all([
      connectDisposable(disposable),
      connectDisposable(disposable),
    ]);
    try {
      const client = await one.pool.connect();
      await client.query("BEGIN");
      const { rows } = await client.query<{ pid: number }>(
        "SELECT pg_backend_pid() AS pid",
      );
      // Without a listener, this would be an uncaught error of the process.
      const lost = new Promise((resolve) => client.once("end", resolve));
      await other.pool.query("SELECT pg_terminate_backend($1)", [rows[0]?.pid]);
      await lost;
      await expect(client.query("COMMIT")).rejects.toThrow();
      client.release(true);
      await expect(one.pool.query("SELECT 1")).resolves.toMatchObject({
        rowCount: 1,
      });
    } finally {
      await Promise.all([one.close(), other.close()]);
    }
  });

  it("is idempotent when migrations are reapplied", async () => {
    await runMigrations(disposable.connectionString);
    await runMigrations(disposable.connectionString);
    const { rows } = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
      [APPLICATION_TABLES],
    );
    expect(rows[0]?.count).toBe(String(APPLICATION_TABLES.length));
  });

  it("adds the MCP tables without touching anything that exists", async () => {
    const read = (name: string) =>
      readFileSync(new URL(`../drizzle/${name}`, import.meta.url), "utf8");
    // The released migration. It may never change again.
    expect(
      createHash("sha256").update(read("0000_lush_zombie.sql")).digest("hex"),
    ).toMatch(/^210c7f85/u);
    const old = await createDisposablePostgres(baseUrl ?? "");
    const client = new pg.Pool({ connectionString: old.connectionString });
    const describeTables = async () =>
      (
        await client.query(
          `SELECT table_name, column_name, data_type, udt_name, is_nullable, column_default
           FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = ANY($1::text[])
           ORDER BY table_name, ordinal_position`,
          [APPLICATION_TABLES.slice(0, 15)],
        )
      ).rows as unknown[];
    try {
      await client.query(read("0000_lush_zombie.sql"));
      const owner = await insertUser(client, "clerk_before");
      const device = await insertDevice(client, owner);
      const before = await describeTables();
      await client.query(read("0001_mcp_connections.sql"));
      expect(await describeTables()).toEqual(before);
      const { rows } = await client.query(
        "SELECT id FROM devices WHERE user_id = $1",
        [owner],
      );
      expect(rows).toEqual([{ id: device }]);
    } finally {
      await client.end();
      await old.cleanup();
    }
  });

  it("adds agents without touching a session or an older one's name", async () => {
    const old = await createDisposablePostgres(baseUrl ?? "");
    const client = new pg.Pool({ connectionString: old.connectionString });
    const apply = (name: string) =>
      client.query(
        readFileSync(new URL(`../drizzle/${name}`, import.meta.url), "utf8"),
      );
    const insert = (device: string, agent: string) =>
      client.query(
        `INSERT INTO sessions (id, device_id, agent_session_id, agent, status, started_at, last_event_at)
         VALUES ($1, $2, 'same-id', $3, 'working', now(), now())`,
        [randomUUID(), device, agent],
      );
    const newAgents = ["grok", "cursor", "copilot", "antigravity", "gemini"];
    const all = () => client.query("SELECT * FROM sessions ORDER BY id");
    try {
      await apply("0000_lush_zombie.sql");
      await apply("0001_mcp_connections.sql");
      const device = await insertDevice(
        client,
        await insertUser(client, "clerk_before_agents"),
      );
      await insertSession(client, device);
      await insert(device, "claude_code");
      await expectPgError(insert(device, "copilot"), "22P02");
      const before = await all();
      await apply("0002_more_agents.sql");
      expect((await all()).rows).toEqual(before.rows);
      // One ID in different agents is not one conversation.
      for (const agent of newAgents) await insert(device, agent);
      const { rows } = await client.query<{ name: string }>(
        "SELECT unnest(enum_range(NULL::agent))::text AS name",
      );
      expect(rows.map(({ name }) => name)).toEqual([
        ...["claude_code", "codex"],
        ...newAgents,
      ]);
    } finally {
      await client.end();
      await old.cleanup();
    }
  });

  it("adds requests to machines without touching anything that exists", async () => {
    const old = await createDisposablePostgres(baseUrl ?? "");
    const client = new pg.Pool({ connectionString: old.connectionString });
    const apply = (name: string) =>
      client.query(
        readFileSync(new URL(`../drizzle/${name}`, import.meta.url), "utf8"),
      );
    const before = APPLICATION_TABLES.filter(
      (one) => one !== "device_commands",
    );
    const describeTables = async () => [
      (
        await client.query(
          `SELECT table_name, column_name, udt_name, is_nullable, column_default
           FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = ANY($1::text[])
           ORDER BY table_name, ordinal_position`,
          [before],
        )
      ).rows as unknown[],
      (
        await client.query(
          `SELECT conrelid::regclass::text AS name, conname FROM pg_constraint
           WHERE conrelid::regclass::text = ANY($1::text[]) ORDER BY 1, 2`,
          [before],
        )
      ).rows as unknown[],
    ];
    try {
      for (const name of [
        ...["0000_lush_zombie.sql", "0001_mcp_connections.sql"],
        "0002_more_agents.sql",
      ])
        await apply(name);
      const device = await insertDevice(
        client,
        await insertUser(client, "clerk_before_launches"),
      );
      await insertSession(client, device);
      const all = async () => [
        ...(await describeTables()),
        (await client.query("SELECT * FROM sessions")).rows as unknown[],
        (await client.query("SELECT * FROM devices")).rows as unknown[],
      ];
      const seen = await all();
      await apply("0003_device_commands.sql");
      expect(await all()).toEqual(seen);
      // The way back, which loses the receipts and nothing else.
      await client.query("DROP TABLE device_commands");
      expect(await all()).toEqual(seen);
    } finally {
      await client.end();
      await old.cleanup();
    }
  });

  it("keeps requests to machines within one owner and consistent", async () => {
    const [a, b] = [
      await insertUser(pool, "clerk_launch_a"),
      await insertUser(pool, "clerk_launch_b"),
    ];
    const device = await insertDevice(pool, a);
    const insert = (changes: Record<string, unknown> = {}) => {
      const row = {
        ...{ user_id: a, device_id: device, kind: "start", agent: "codex" },
        ...{ idempotency_key: randomUUID(), request_digest: "x" },
        ...{ request: "{}", expires_at: new Date(Date.now() + 60_000) },
        ...changes,
      };
      const names = Object.keys(row);
      const places = names.map((_, index) => `$${String(index + 1)}`);
      return pool.query(
        `INSERT INTO device_commands (${names.join()}) VALUES (${places.join()})`,
        Object.values(row),
      );
    };
    const key = randomUUID();
    await insert({ idempotency_key: key });
    await expectPgError(insert({ idempotency_key: key }), "23505");
    await expectPgError(insert({ user_id: b }), "23503");
    const done = { finished_at: new Date(), request: null };
    for (const wrong of [
      ...[{ kind: "shell" }, { prompt_state: "typed" }],
      ...[{ reason: "Free text" }, { request: null }, { kind: "stop" }],
      // What was asked must be gone once the machine has it.
      { state: "received" },
      { ...done, state: "running" },
      { ...done, state: "done" },
      { state: "failed", request: null },
      { expires_at: new Date(0) },
    ])
      await expectPgError(insert(wrong), "23514");
    await insert({ ...done, state: "failed", reason: "ended_early" });
  });

  it("keeps connections, assignments and messages within one owner", async () => {
    const [a, b] = [
      await insertUser(pool, `clerk_mcp_${randomUUID()}`),
      await insertUser(pool, `clerk_mcp_${randomUUID()}`),
    ];
    const foreign = await insertDevice(pool, b);
    const connection = randomUUID();
    await pool.query(
      `INSERT INTO mcp_connections (id, user_id, name, client_kind, oauth_client_id, oauth_application_id, scopes, expires_at)
       VALUES ($1, $2, 'A', 'codex', $3, 'app', '{}', now() + interval '1 day')`,
      [connection, a, randomUUID()],
    );
    const assign = (user: string, device: string) =>
      pool.query(
        `INSERT INTO mcp_assignments (connection_id, user_id, device_id) VALUES ($1, $2, $3)`,
        [connection, user, device],
      );
    await expectPgError(assign(a, foreign), "23503");
    await expectPgError(assign(b, foreign), "23503");
    const own = await insertDevice(pool, a);
    await assign(a, own);
    await expectPgError(assign(a, own), "23505");
  });

  it("rejects duplicate clerk users and duplicate machine per owner", async () => {
    await insertUser(pool, "clerk_a");
    await expectPgError(insertUser(pool, "clerk_a"), "23505");
    const userA = await insertUser(pool, "clerk_owner");
    const userB = await insertUser(pool, "clerk_other");
    const machine = randomUUID();
    await insertDevice(pool, userA, machine);
    await insertDevice(pool, userB, machine);
    await expectPgError(insertDevice(pool, userA, machine), "23505");
  });

  it("enforces device auth integrity and owner compound FK", async () => {
    const owner = await insertUser(pool, `clerk_auth_${randomUUID()}`);
    const other = await insertUser(pool, `clerk_auth2_${randomUUID()}`);
    const device = await insertDevice(pool, owner);
    const created = new Date("2025-06-01T12:00:00.000Z");
    const expires = new Date("2025-06-01T12:15:00.000Z");
    const digest = `digest-${randomUUID()}`;
    const userDigest = `user-${randomUUID()}`;

    await pool.query(
      `INSERT INTO device_auth_requests (
        user_code_digest, device_code_digest, machine_id, machine_name, os, cli_version,
        status, created_at, expires_at
      ) VALUES ($1, $2, $3, 'box', 'linux', '1.0.0', 'pending', $4, $5)`,
      [userDigest, digest, randomUUID(), created, expires],
    );

    await expectPgError(
      pool.query(
        `INSERT INTO device_auth_requests (
          user_code_digest, device_code_digest, machine_id, machine_name, os, cli_version,
          status, approved_by_user_id, device_id, created_at, expires_at, consumed_at
        ) VALUES ($1, $2, $3, 'box', 'linux', '1.0.0', 'consumed', $4, $5, $6, $7, NULL)`,
        [
          `user-${randomUUID()}`,
          `digest-${randomUUID()}`,
          randomUUID(),
          owner,
          device,
          created,
          expires,
        ],
      ),
      "23514",
    );

    await expectPgError(
      pool.query(
        `UPDATE device_auth_requests SET status = 'consumed', approved_by_user_id = $1,
         device_id = $2, consumed_at = now() WHERE device_code_digest = $3`,
        [other, device, digest],
      ),
      "23503",
    );

    await pool.query(
      `INSERT INTO device_auth_requests (
        user_code_digest, device_code_digest, machine_id, machine_name, os, cli_version,
        status, created_at, expires_at
      ) VALUES ($1, $2, $3, 'box', 'linux', '1.0.0', 'pending', $4, $5)`,
      [
        `user-active-${randomUUID()}`,
        `active-${randomUUID()}`,
        randomUUID(),
        created,
        expires,
      ],
    );
    await expectPgError(
      pool.query(
        `INSERT INTO device_auth_requests (
          user_code_digest, device_code_digest, machine_id, machine_name, os, cli_version,
          status, created_at, expires_at
        ) VALUES ($1, $2, $3, 'box', 'linux', '1.0.0', 'pending', $4, $5)`,
        [userDigest, `other-${randomUUID()}`, randomUUID(), created, expires],
      ),
      "23505",
    );
  });

  it("isolates sessions, events and compound references", async () => {
    const owner = await insertUser(pool, `clerk_sess_${randomUUID()}`);
    const device = await insertDevice(pool, owner);
    const sessionA = await insertSession(pool, device);
    const sessionB = await insertSession(pool, device, randomUUID());
    const eventA = randomUUID();
    await pool.query(
      `INSERT INTO events (id, session_id, seq, type, payload, occurred_at)
       VALUES ($1, $2, 1, 'session.started', '{}'::jsonb, now())`,
      [eventA, sessionA],
    );
    await expectPgError(
      pool.query(
        `INSERT INTO events (id, session_id, seq, type, payload, occurred_at)
         VALUES ($1, $2, 2, 'session.tick', '{}'::jsonb, now())`,
        [randomUUID(), randomUUID()],
      ),
      "23503",
    );
    await expectPgError(
      pool.query(
        `INSERT INTO events (id, session_id, seq, type, payload, occurred_at)
         VALUES ($1, $2, 1, 'session.tick', '{}'::jsonb, now())`,
        [randomUUID(), sessionA],
      ),
      "23505",
    );
    await expectPgError(
      pool.query(
        `INSERT INTO events (id, session_id, seq, type, payload, occurred_at)
         VALUES ($1, $2, 2, 'session.tick', '{}'::jsonb, now())`,
        [eventA, sessionA],
      ),
      "23505",
    );
    await expectPgError(
      pool.query(
        `INSERT INTO events (id, session_id, seq, type, payload, occurred_at)
         VALUES ($1, $2, 0, 'session.bad', '{}'::jsonb, now())`,
        [randomUUID(), sessionA],
      ),
      "23514",
    );

    const entryA = randomUUID();
    const entryB = randomUUID();
    await pool.query(
      `INSERT INTO transcript_entries (
        id, session_id, seq, role, entry_type, content, created_at
      ) VALUES ($1, $2, 1, 'user', 'text', '{"text":"hi"}'::jsonb, now())`,
      [entryA, sessionA],
    );
    await expectPgError(
      pool.query(
        `INSERT INTO transcript_entries (
          id, session_id, seq, role, entry_type, content, parent_entry_id, created_at
        ) VALUES ($1, $2, 2, 'assistant', 'text', '{}'::jsonb, $3, now())`,
        [entryB, sessionB, entryA],
      ),
      "23503",
    );

    const toolA = randomUUID();
    await pool.query(
      `INSERT INTO tool_executions (
        id, session_id, tool_name, status, started_at
      ) VALUES ($1, $2, 'bash', 'running', now())`,
      [toolA, sessionA],
    );
    await expectPgError(
      pool.query(
        `INSERT INTO pending_inputs (
          id, session_id, tool_execution_id, type, request, expires_at
        ) VALUES ($1, $2, $3, 'permission', '{}'::jsonb, now() + interval '5 minutes')`,
        [randomUUID(), sessionB, toolA],
      ),
      "23503",
    );

    await pool.query(
      `INSERT INTO notifications (
        user_id, session_id, event_id, type, title, body, dedup_key
      ) VALUES ($1, $2, $3, 'turn_completed', 't', 'b', $4)`,
      [owner, sessionA, eventA, `dedup-${randomUUID()}`],
    );
    await expectPgError(
      pool.query(
        `INSERT INTO notifications (
          user_id, session_id, event_id, type, title, body, dedup_key
        ) VALUES ($1, $2, $3, 'turn_completed', 't', 'b', $4)`,
        [owner, sessionB, eventA, `dedup-${randomUUID()}`],
      ),
      "23503",
    );
  });

  it("enforces pending input state machine checks", async () => {
    const owner = await insertUser(pool, `clerk_pi_${randomUUID()}`);
    const device = await insertDevice(pool, owner);
    const sessionId = await insertSession(pool, device);
    const pendingId = randomUUID();
    const created = new Date("2025-07-01T10:00:00.000Z");
    const expires = new Date("2025-07-01T10:05:00.000Z");

    await pool.query(
      `INSERT INTO pending_inputs (
        id, session_id, type, request, status, created_at, expires_at
      ) VALUES ($1, $2, 'question', '{}'::jsonb, 'waiting', $3, $4)`,
      [pendingId, sessionId, created, expires],
    );

    await expectPgError(
      pool.query(
        `UPDATE pending_inputs SET status = 'answered', answer = '{}'::jsonb,
         responder_type = 'human', answered_via = 'web',
         answered_at = $1 WHERE id = $2`,
        [new Date("2025-07-01T10:10:00.000Z"), pendingId],
      ),
      "23514",
    );

    const answeredAt = new Date("2025-07-01T10:02:00.000Z");
    await pool.query(
      `UPDATE pending_inputs SET status = 'answered', answer = '{"ok":true}'::jsonb,
       responder_type = 'human', answered_via = 'web', answered_by_user_id = $1,
       answered_at = $2 WHERE id = $3`,
      [owner, answeredAt, pendingId],
    );

    await expectPgError(
      pool.query(
        `UPDATE pending_inputs SET handed_off_at = now() WHERE id = $1`,
        [pendingId],
      ),
      "23514",
    );

    await expectPgError(
      pool.query(
        `UPDATE pending_inputs SET delivery_attempts = -1 WHERE id = $1`,
        [pendingId],
      ),
      "23514",
    );
  });

  it("deduplicates notifications and validates delivery channels", async () => {
    const owner = await insertUser(pool, `clerk_notif_${randomUUID()}`);
    const dedup = `logical-key-${randomUUID()}`;
    await pool.query(
      `INSERT INTO notifications (user_id, type, title, body, dedup_key)
       VALUES ($1, 'device_disconnected', 'Device', 'Offline', $2)`,
      [owner, dedup],
    );
    await expectPgError(
      pool.query(
        `INSERT INTO notifications (user_id, type, title, body, dedup_key)
         VALUES ($1, 'device_disconnected', 'Device', 'Offline', $2)`,
        [owner, dedup],
      ),
      "23505",
    );

    const notification = (
      await pool.query<{ id: string }>(
        `SELECT id FROM notifications WHERE dedup_key = $1`,
        [dedup],
      )
    ).rows[0]?.id;
    expect(notification).toBeDefined();

    const tokenA = (
      await pool.query<{ id: string }>(
        `INSERT INTO push_tokens (user_id, installation_id, token, platform)
         VALUES ($1, $2, $3, 'ios') RETURNING id`,
        [owner, randomUUID(), `ExponentPushToken[${randomUUID()}]`],
      )
    ).rows[0]?.id;
    const tokenB = (
      await pool.query<{ id: string }>(
        `INSERT INTO push_tokens (user_id, installation_id, token, platform)
         VALUES ($1, $2, $3, 'android') RETURNING id`,
        [owner, randomUUID(), `ExponentPushToken[${randomUUID()}]`],
      )
    ).rows[0]?.id;

    await pool.query(
      `INSERT INTO notification_deliveries (notification_id, push_token_id, channel, status)
       VALUES ($1, $2, 'push', 'pending'), ($1, $3, 'push', 'pending')`,
      [notification, tokenA, tokenB],
    );
    await expectPgError(
      pool.query(
        `INSERT INTO notification_deliveries (notification_id, channel, status)
         VALUES ($1, 'push', 'pending')`,
        [notification],
      ),
      "23514",
    );
    await pool.query(
      `INSERT INTO notification_deliveries (notification_id, channel, status)
       VALUES ($1, 'desktop', 'pending')`,
      [notification],
    );

    await pool.query(
      `UPDATE push_tokens SET revoked_at = now() WHERE id = $1`,
      [tokenA],
    );
    const stillReferenced = await pool.query(
      `SELECT 1 FROM notification_deliveries WHERE push_token_id = $1`,
      [tokenA],
    );
    expect(stillReferenced.rowCount).toBe(1);
  });

  it("round-trips bigint and timestamptz without precision loss", async () => {
    const owner = await insertUser(pool, `clerk_big_${randomUUID()}`);
    const device = await insertDevice(pool, owner);
    const sessionId = await insertSession(pool, device);
    const bigSeq = 9007199254740992n;
    const eventId = randomUUID();
    await pool.query(
      `INSERT INTO events (id, session_id, seq, type, payload, occurred_at)
       VALUES ($1, $2, $3, 'session.metric', '{"n":1}'::jsonb, $4)`,
      [
        eventId,
        sessionId,
        bigSeq.toString(),
        new Date("2025-08-01T12:34:56.789Z"),
      ],
    );
    const row = (
      await pool.query<{ seq: string; occurred_at: Date }>(
        `SELECT seq::text, occurred_at FROM events WHERE id = $1`,
        [eventId],
      )
    ).rows[0];
    expect(row?.seq).toBe(bigSeq.toString());
    expect(row?.occurred_at.toISOString()).toBe("2025-08-01T12:34:56.789Z");
  });

  it("allows one preferences row per user", async () => {
    const owner = await insertUser(pool, `clerk_pref_${randomUUID()}`);
    await pool.query(
      `INSERT INTO notification_preferences (user_id) VALUES ($1)`,
      [owner],
    );
    await pool.query(`INSERT INTO user_preferences (user_id) VALUES ($1)`, [
      owner,
    ]);
    await expectPgError(
      pool.query(`INSERT INTO notification_preferences (user_id) VALUES ($1)`, [
        owner,
      ]),
      "23505",
    );
  });
});
