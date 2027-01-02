import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { DatabaseHandle } from "@matka/db";
import { and, eq, isNull, schema } from "@matka/db/testing";
import { paths } from "@matka/protocol";
import { DeviceAuthService } from "@matka/services/auth";
import {
  buildHarness,
  disposableDatabase,
  machine,
  pepper,
  postgresReady,
  unconfiguredApp,
  WEB_ORIGIN,
} from "./helpers/harness.ts";

const { deviceAuthRequests, deviceCredentials, devices, users } = schema;
const ready = await postgresReady();
const code = (value: string) => ({ data: { code: value } });

describe("without configured authentication", () => {
  it("keeps health public and fails closed everywhere else", async () => {
    const app = unconfiguredApp();
    expect((await app.request("/health")).status).toBe(200);
    expect((await app.request("/trpc/health")).status).toBe(200);
    for (const [method, path] of [
      ["POST", paths.start],
      ["POST", paths.poll],
      ["GET", paths.me],
      ["POST", paths.logout],
      ["GET", "/trpc/devices.list"],
    ] as const)
      expect(
        (
          await app.request(path, {
            method,
            headers: { authorization: "Bearer human.alice" },
          })
        ).status,
      ).toBe(503);
  });
});

describe.runIf(ready)("authentication and pairing on PostgreSQL", () => {
  let database: DatabaseHandle;
  let cleanup: () => Promise<void>;
  let api: ReturnType<typeof buildHarness>;

  beforeAll(async () => {
    ({ database, cleanup } = await disposableDatabase());
    api = buildHarness(database);
  });
  afterAll(() => cleanup());

  const requestRow = async (requestId: string) => {
    const [row] = await database.db
      .select()
      .from(deviceAuthRequests)
      .where(eq(deviceAuthRequests.id, requestId));
    if (!row) throw new Error("missing request");
    return row;
  };
  /** Moves a request into the past instead of waiting for it to time out. */
  const age = (requestId: string) =>
    database.pool.query(
      `UPDATE device_auth_requests SET created_at = now() - interval '2 hours',
       expires_at = now() - interval '1 hour' WHERE id = $1`,
      [requestId],
    );
  const allowPoll = (requestId: string) =>
    database.db
      .update(deviceAuthRequests)
      .set({ lastPolledAt: null })
      .where(eq(deviceAuthRequests.id, requestId));
  const activeCredentials = (deviceId: string) =>
    database.db
      .select()
      .from(deviceCredentials)
      .where(
        and(
          eq(deviceCredentials.deviceId, deviceId),
          isNull(deviceCredentials.revokedAt),
        ),
      );

  describe("identity", () => {
    it("rejects missing, invalid and device tokens on human routes", async () => {
      const { token } = await api.pair("carol");
      for (const bad of ["", "nonsense", token])
        await expect(api.as(bad).devices.list.query()).rejects.toMatchObject(
          code("UNAUTHORIZED"),
        );
      await expect(
        api.as(token).deviceAuth.lookup.mutate({ userCode: "BCDF-GHJK" }),
      ).rejects.toMatchObject(code("UNAUTHORIZED"));
    });

    it("rejects human, unknown and missing tokens on device routes", async () => {
      for (const token of ["human.carol", "matka_dev_" + "a".repeat(43)]) {
        expect((await api.me(token)).status).toBe(401);
        expect((await api.logout(token)).status).toBe(401);
      }
      expect((await api.app.request(paths.me)).status).toBe(401);
    });

    it("maps parallel first requests to one user", async () => {
      await Promise.all(
        Array.from({ length: 8 }, () =>
          api.human("first_login").devices.list.query(),
        ),
      );
      const rows = await database.db
        .select()
        .from(users)
        .where(eq(users.clerkUserId, "first_login"));
      expect(rows).toHaveLength(1);
    });

    it("allows only configured origins and never cookies", async () => {
      const preflight = (origin: string) =>
        api.app.request("/trpc/deviceAuth.approve", {
          method: "OPTIONS",
          headers: {
            origin,
            "access-control-request-method": "POST",
            "access-control-request-headers": "authorization,content-type",
          },
        });
      const allowed = (await preflight(WEB_ORIGIN)).headers;
      expect(allowed.get("access-control-allow-origin")).toBe(WEB_ORIGIN);
      expect(allowed.get("access-control-allow-headers")).toMatch(
        /authorization/iu,
      );
      expect(allowed.get("access-control-allow-credentials")).toBeNull();
      const evil = "https://evil.example";
      expect(
        (await preflight(evil)).headers.get("access-control-allow-origin"),
      ).toBeNull();
      const request = await api.app.request("/trpc/health", {
        headers: { origin: evil },
      });
      expect(request.status).toBe(403);
      const cookie = await api.app.request("/trpc/devices.list", {
        headers: { cookie: "__session=human.alice" },
      });
      expect(cookie.status).toBe(401);
    });
  });

  describe("pairing", () => {
    it("starts with two codes and stores neither", async () => {
      const response = await api.post(paths.start, machine());
      expect(response.status).toBe(201);
      expect(response.headers.get("cache-control")).toBe("no-store");
      const started = (await response.json()) as Record<string, string>;
      expect(started).toMatchObject({
        verificationUri: WEB_ORIGIN + "/device/activate",
        expiresIn: 600,
        interval: 5,
      });
      expect(started["userCode"]).toMatch(/^[B-Z2-9]{4}-[B-Z2-9]{4}$/u);
      const { rows } = await database.pool.query(
        "SELECT * FROM device_auth_requests",
      );
      const stored = JSON.stringify(rows);
      expect(stored).not.toContain(started["deviceCode"]);
      expect(stored).not.toContain(started["userCode"]);
      expect(stored).not.toContain(started["userCode"]?.replace("-", ""));
    });

    it("completes one explicit approval and hands out the token once", async () => {
      const machineId = randomUUID();
      const started = await api.start(machineId);
      const alice = api.human("alice");
      const found = await alice.deviceAuth.lookup.mutate({
        userCode: started.userCode.toLowerCase().replace("-", " "),
      });
      expect(found).toMatchObject({
        status: "pending",
        request: {
          machineName: "workstation",
          os: "Linux",
          machineIdSuffix: machineId.slice(-6),
        },
      });
      expect(JSON.stringify(found)).not.toContain(started.deviceCode);
      const decision = await api.review("alice", started.userCode);
      // Looking the request up must not approve it.
      expect(await api.poll(started.deviceCode)).toEqual({
        http: 202,
        body: { status: "pending", interval: 5 },
      });
      expect(await alice.deviceAuth.approve.mutate(decision)).toEqual({
        status: "approved",
        machineName: "workstation",
      });
      await allowPoll(decision.requestId);
      const { http, body } = await api.poll(started.deviceCode);
      expect(http).toBe(200);
      expect(body.token).toMatch(/^matka_dev_[\w-]{43}$/u);
      const token = body.token ?? "";

      // A lost response is not recoverable: the token is gone for good.
      expect(await api.poll(started.deviceCode)).toEqual({
        http: 409,
        body: { status: "already_consumed" },
      });
      const { rows } = await database.pool.query(
        "SELECT * FROM device_credentials",
      );
      expect(JSON.stringify(rows)).not.toContain(token);

      const me = await api.me(token);
      const view = (await me.json()) as {
        device: { lastSeenAt: string };
        credentialExpiresAt: string;
      };
      expect(view).toMatchObject({
        device: { machineId, name: "workstation", revokedAt: null },
      });
      expect(Date.now() - Date.parse(view.device.lastSeenAt)).toBeLessThan(
        60_000,
      );
      // It changes with each update of the CLI, and nonsense is not kept.
      const principal = await api.auth.devices.authenticate(token);
      for (const [said, kept] of [
        ["9.8.7", "9.8.7"],
        ["<b>", "9.8.7"],
      ] as const) {
        const { device } = await api.auth.devices.me(principal, said);
        expect(device.cliVersion).toBe(kept);
      }
      const days =
        (Date.parse(view.credentialExpiresAt) - Date.now()) / 86_400_000;
      expect(days).toBeCloseTo(90, 1);
      expect(JSON.stringify(view)).not.toMatch(/digest|matka_dev|userId/u);
      expect(await alice.devices.list.query()).toHaveLength(1);

      const second = api.human("mallory").deviceAuth;
      expect(await second.approve.mutate(decision)).toEqual({
        status: "already_decided",
      });
    });

    it("records who denied a request and ends it", async () => {
      const started = await api.start();
      const decision = await api.review("alice", started.userCode);
      expect(
        await api.human("alice").deviceAuth.deny.mutate(decision),
      ).toMatchObject({ status: "denied" });
      expect(await api.poll(started.deviceCode)).toEqual({
        http: 403,
        body: { status: "denied" },
      });
      expect(
        await api.human("alice").deviceAuth.approve.mutate(decision),
      ).toEqual({ status: "already_decided" });
      expect((await requestRow(decision.requestId)).approvedByUserId).not.toBe(
        null,
      );
    });

    it("refuses expired requests at every step, even after approval", async () => {
      const pending = await api.start();
      const decision = await api.review("alice", pending.userCode);
      await age(decision.requestId);
      const { deviceAuth } = api.human("alice");
      expect(
        await deviceAuth.lookup.mutate({ userCode: pending.userCode }),
      ).toEqual({ status: "expired" });
      expect(await deviceAuth.approve.mutate(decision)).toEqual({
        status: "expired",
      });

      const approved = await api.start();
      const second = await api.review("alice", approved.userCode);
      await deviceAuth.approve.mutate(second);
      await age(second.requestId);
      for (const { deviceCode } of [pending, approved])
        expect(await api.poll(deviceCode)).toEqual({
          http: 410,
          body: { status: "expired" },
        });
      expect((await requestRow(second.requestId)).status).toBe("expired");
    });

    it("treats malformed and unknown codes alike", async () => {
      const unknown = { deviceCode: "matka_dc_" + "a".repeat(43) };
      const replies = await Promise.all(
        [unknown, { deviceCode: "x" }, {}, { ...unknown, userId: "me" }].map(
          async (body) => {
            const response = await api.post(paths.poll, body);
            return [response.status, await response.text()];
          },
        ),
      );
      expect(new Set(replies.map(String)).size).toBe(1);
      expect(replies[0]).toEqual([400, '{"error":"invalid_request"}']);
      const { deviceAuth } = api.human("alice");
      for (const userCode of ["BCDF-GHJK", "0000-0000", ""])
        expect(await deviceAuth.lookup.mutate({ userCode })).toEqual({
          status: "invalid",
        });
    });

    it("bounds request bodies and requires JSON", async () => {
      const big = await api.post(paths.start, { x: "y".repeat(5000) });
      expect(big.status).toBe(413);
      const form = await api.app.request(paths.start, {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: JSON.stringify(machine()),
      });
      expect(form.status).toBe(400);
      const broken = await api.app.request(paths.start, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{",
      });
      expect(broken.status).toBe(400);
    });

    it("slows down eager polling without losing the approval", async () => {
      const started = await api.start();
      expect((await api.poll(started.deviceCode)).http).toBe(202);
      const eager = await api.poll(started.deviceCode);
      expect(eager).toEqual({
        http: 429,
        body: { status: "slow_down", interval: 10 },
      });
      const decision = await api.review("alice", started.userCode);
      await api.human("alice").deviceAuth.approve.mutate(decision);
      expect((await api.poll(started.deviceCode)).body.status).toBe(
        "slow_down",
      );
      await allowPoll(decision.requestId);
      expect((await api.poll(started.deviceCode)).body.status).toBe("success");
    });

    it("retries colliding codes, gives up safely and reuses expired ones", async () => {
      const codes = ["BBBBCCCC", "BBBBCCCC", "DDDDFFFF"];
      const service = new DeviceAuthService(
        database.db,
        {
          webOrigin: WEB_ORIGIN,
          pepper,
          ttlSeconds: 600,
          pollIntervalSeconds: 5,
          tokenTtlDays: 90,
        },
        () => codes.shift() ?? "BBBBCCCC",
      );
      const first = await service.start(machine());
      const second = await service.start(machine());
      expect([first.userCode, second.userCode]).toEqual([
        "BBBB-CCCC",
        "DDDD-FFFF",
      ]);
      await expect(service.start(machine())).rejects.toThrow(/allocate/u);
      const { requestId } = await api.review("alice", first.userCode);
      await age(requestId);
      expect((await service.start(machine())).userCode).toBe("BBBB-CCCC");
      // The stale review must not decide the request that inherited the code.
      expect(
        await api
          .human("alice")
          .deviceAuth.approve.mutate({ requestId, userCode: "BBBB-CCCC" }),
      ).not.toMatchObject({ status: "approved" });
    });

    it("limits starts, polls and code attempts", async () => {
      const from = { "x-test-ip": "203.0.113.9" };
      // Client-supplied forwarding headers do not create a new identity.
      const starts = await Promise.all(
        Array.from({ length: 11 }, (_, index) =>
          api.post(paths.start, machine(), {
            ...from,
            "x-forwarded-for": `198.51.100.${String(index)}`,
          }),
        ),
      );
      const limited = starts.filter(({ status }) => status === 429);
      expect(limited).toHaveLength(1);
      expect(Number(limited[0]?.headers.get("retry-after"))).toBeGreaterThan(0);

      let status = 0;
      for (let index = 0; index < 121; index++)
        ({ status } = await api.post(paths.poll, {}, from));
      expect(status).toBe(429);

      const { deviceAuth } = api.human("guesser");
      const guess = () => deviceAuth.lookup.mutate({ userCode: "BCDF-GHJK" });
      for (let index = 0; index < 20; index++) await guess();
      await expect(guess()).rejects.toMatchObject(code("TOO_MANY_REQUESTS"));
    });
  });

  describe("races and ownership", () => {
    it("accepts one of many simultaneous decisions", async () => {
      const started = await api.start();
      const decision = await api.review("judge", started.userCode);
      const results = await Promise.all(
        ["judge", "bob", "carol", "dave"].flatMap((name) => {
          const { deviceAuth } = api.human(name);
          return [
            deviceAuth.approve.mutate(decision),
            deviceAuth.deny.mutate(decision),
          ];
        }),
      );
      const won = results.filter(({ status }) => status !== "already_decided");
      expect(won).toHaveLength(1);
      expect((await requestRow(decision.requestId)).status).toBe(
        won[0]?.status,
      );
    });

    it("mints one credential for simultaneous redemptions", async () => {
      const started = await api.start();
      const decision = await api.review("minter", started.userCode);
      await api.human("minter").deviceAuth.approve.mutate(decision);
      const results = await Promise.all(
        Array.from({ length: 8 }, () => api.poll(started.deviceCode)),
      );
      const statuses = results.map(({ body }) => body.status).sort();
      expect(statuses).toEqual([
        ...Array<string>(7).fill("already_consumed"),
        "success",
      ]);
      const { deviceId } = await requestRow(decision.requestId);
      const all = await database.db
        .select()
        .from(deviceCredentials)
        .where(eq(deviceCredentials.deviceId, deviceId ?? ""));
      expect(all).toHaveLength(1);
    });

    it("rotates credentials when the same owner pairs again", async () => {
      const machineId = randomUUID();
      const first = await api.pair("rotator", machineId);
      const device = first.body["device"] as { id: string; createdAt: string };
      await database.db
        .update(devices)
        .set({ remoteAnswersEnabled: true })
        .where(eq(devices.id, device.id));
      const second = await api.pair("rotator", machineId);
      expect(second.body["device"]).toMatchObject(device);
      expect((await api.me(first.token)).status).toBe(401);
      // A late logout with the old token must not affect the replacement.
      expect((await api.logout(first.token)).status).toBe(401);
      expect((await api.me(second.token)).status).toBe(200);
      const [row] = await database.db
        .select()
        .from(devices)
        .where(eq(devices.id, device.id));
      expect(row?.remoteAnswersEnabled).toBe(false);
      expect(await activeCredentials(device.id)).toHaveLength(1);
    });

    it("keeps one active credential when two approvals redeem together", async () => {
      const machineId = randomUUID();
      const both = await Promise.all([
        api.start(machineId),
        api.start(machineId),
      ]);
      for (const { userCode } of both)
        await api
          .human("double")
          .deviceAuth.approve.mutate(await api.review("double", userCode));
      const results = await Promise.all(
        both.map(({ deviceCode }) => api.poll(deviceCode)),
      );
      expect(results.map(({ body }) => body.status)).toEqual([
        "success",
        "success",
      ]);
      const working = await Promise.all(
        results.map(
          async ({ body }) => (await api.me(body.token ?? "")).status,
        ),
      );
      expect(working.sort()).toEqual([200, 401]);
    });

    it("isolates two owners who present the same machine ID", async () => {
      const machineId = randomUUID();
      const a = await api.pair("owner_a", machineId);
      const b = await api.pair("owner_b", machineId);
      expect((await api.me(a.token)).status).toBe(200);
      expect((await api.me(b.token)).status).toBe(200);
      const listed = await api.human("owner_a").devices.list.query();
      expect(listed).toHaveLength(1);
      const deviceId = listed[0]?.id ?? "";
      for (const id of [deviceId, randomUUID()])
        await expect(
          api.human("owner_b").devices.revoke.mutate({ deviceId: id }),
        ).rejects.toMatchObject(code("NOT_FOUND"));
      expect((await api.me(a.token)).status).toBe(200);
    });

    it("revokes from the browser and re-enables only by new approval", async () => {
      const machineId = randomUUID();
      const { token, body } = await api.pair("eve", machineId);
      const deviceId = (body["device"] as { id: string }).id;
      // Approved but not yet redeemed when the owner revokes the machine.
      const waiting = await api.start(machineId);
      await api
        .human("eve")
        .deviceAuth.approve.mutate(await api.review("eve", waiting.userCode));
      const { devices: owned } = api.human("eve");
      expect(await owned.revoke.mutate({ deviceId })).toEqual({
        status: "revoked",
      });
      expect((await api.me(token)).status).toBe(401);
      expect(await api.poll(waiting.deviceCode)).toEqual({
        http: 410,
        body: { status: "cancelled" },
      });
      expect((await owned.list.query())[0]?.revokedAt).not.toBeNull();
      expect(await activeCredentials(deviceId)).toHaveLength(0);
      // Repeating a revocation is harmless.
      await owned.revoke.mutate({ deviceId });

      const again = await api.pair("eve", machineId);
      expect((await api.me(again.token)).status).toBe(200);
      expect((await api.me(token)).status).toBe(401);
      expect(await owned.list.query()).toMatchObject([
        { id: deviceId, revokedAt: null },
      ]);
    });

    it("never leaves a live credential when revocation races redemption", async () => {
      const machineId = randomUUID();
      const { body } = await api.pair("racer", machineId);
      const deviceId = (body["device"] as { id: string }).id;
      for (let round = 0; round < 6; round++) {
        const started = await api.start(machineId);
        await api
          .human("racer")
          .deviceAuth.approve.mutate(
            await api.review("racer", started.userCode),
          );
        const [redeemed] = await Promise.all([
          api.poll(started.deviceCode),
          api.human("racer").devices.revoke.mutate({ deviceId }),
        ]);
        expect(["success", "cancelled"]).toContain(redeemed.body.status);
        if (redeemed.body.token)
          expect((await api.me(redeemed.body.token)).status).toBe(401);
        expect(await activeCredentials(deviceId)).toHaveLength(0);
      }
    });

    it("lets a machine log out only itself and rejects expired tokens", async () => {
      const one = await api.pair("frank");
      const two = await api.pair("frank");
      expect(await (await api.logout(one.token)).json()).toEqual({
        status: "revoked",
      });
      expect((await api.logout(one.token)).status).toBe(401);
      expect((await api.me(two.token)).status).toBe(200);
      const deviceId = (two.body["device"] as { id: string }).id;
      await database.pool.query(
        `UPDATE device_credentials SET issued_at = now() - interval '2 days',
         expires_at = now() - interval '1 day' WHERE device_id = $1`,
        [deviceId],
      );
      expect((await api.me(two.token)).status).toBe(401);
    });
  });

  it("keeps secrets and database details out of logs and errors", async () => {
    const written: string[] = [];
    const capture = (chunk: unknown) => {
      written.push(String(chunk));
      return true;
    };
    const spies = [
      vi.spyOn(process.stdout, "write").mockImplementation(capture),
      vi.spyOn(process.stderr, "write").mockImplementation(capture),
      vi.spyOn(console, "error").mockImplementation(capture),
      vi.spyOn(console, "log").mockImplementation(capture),
    ];
    try {
      const { started, token } = await api.pair("logged");
      await api.me(token);
      await database.pool.query(
        "ALTER TABLE devices RENAME TO devices_unavailable",
      );
      const errors: string[] = [];
      try {
        const response = await api.me(token);
        expect(response.status).toBe(500);
        errors.push(await response.text());
        await api
          .human("logged")
          .devices.list.query()
          .catch((error: unknown) => errors.push(JSON.stringify(error)));
      } finally {
        await database.pool.query(
          "ALTER TABLE devices_unavailable RENAME TO devices",
        );
      }
      expect(errors).toHaveLength(2);
      const logged = api.logs.lines.join("");
      // The application writes only through its logger.
      expect(written).toEqual([]);
      const output = logged + errors.join("");
      const failures = api.logs.records("request failed");
      expect(failures).toHaveLength(2);
      for (const failure of failures)
        expect(failure).toMatchObject({ level: "error", errorCode: "42P01" });
      for (const secret of [token, started.deviceCode, started.userCode])
        expect(output).not.toContain(secret);
      expect(output).not.toMatch(/bearer|select |digest|human\./iu);
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
  });
});
