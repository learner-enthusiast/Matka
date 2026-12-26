import { createHash } from "node:crypto";
import { schema, type DatabaseHandle } from "@matka/db";
import { paths } from "@matka/protocol";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { until } from "./helpers/device.ts";
import {
  buildHarness,
  disposableDatabase,
  postgresReady,
} from "./helpers/harness.ts";
import { machine, type Machine } from "./helpers/machine.ts";
import { connectAgent, mcpClient, MCP_RESOURCE } from "./helpers/mcp.ts";

const ready = await postgresReady();
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const DAY = 86_400_000;
const digestOf = (token: string) =>
  createHash("sha256").update(token).digest("hex");

describe.runIf(ready)("access that runs out", () => {
  let database: DatabaseHandle;
  let cleanup: () => Promise<void>;
  let harness: ReturnType<typeof buildHarness>;
  let server: Awaited<ReturnType<typeof harness.listen>>;
  let machines: Machine[] = [];
  let n = 0;
  beforeAll(async () => {
    ({ database, cleanup } = await disposableDatabase());
    harness = buildHarness(database);
    server = await harness.listen({ recheckMs: 100 });
  });
  afterEach(async () => {
    await Promise.all(machines.map((one) => one.stop()));
    machines = [];
  });
  afterAll(async () => {
    await server.close();
    await cleanup();
  });

  async function setup() {
    const owner = `expires${String(++n)}`;
    const mine = await machine(harness, server.origin, owner);
    machines.push(mine);
    return { owner, mine, api: harness.human(owner) };
  }
  const rowsOf = async (deviceId: string) =>
    (await database.db.select().from(schema.deviceCredentials))
      .filter((row) => row.deviceId === deviceId)
      .sort((a, b) => a.issuedAt.getTime() - b.issuedAt.getTime());
  /** As if this machine had been paired some days ago. */
  async function age(mine: Machine, daysLeft: number, lifetime = 90) {
    const expiresAt = new Date(Date.now() + daysLeft * DAY);
    const issuedAt = new Date(expiresAt.getTime() - lifetime * DAY);
    await database.pool.query(
      "UPDATE device_credentials SET issued_at = $1, expires_at = $2 WHERE device_id = $3 AND revoked_at IS NULL",
      [issuedAt, expiresAt, mine.deviceId],
    );
    const current = await mine.store.readCredentials();
    if (!current) throw new Error("not paired");
    await mine.store.saveCredentials({
      ...{ ...current, expiresAt: expiresAt.toISOString() },
    });
    return current;
  }
  const renew = (token: string, digest: string) =>
    harness.post(paths.renew, { digest }, harness.bearer(token));
  const connected = (mine: Machine) =>
    until(async () => (await mine.status()).link.state === "connected");
  const eventsOf = async (sessionId: string) =>
    (await database.db.select().from(schema.events)).filter(
      (row) => row.sessionId === sessionId,
    ).length;

  describe("of a machine", () => {
    it("is renewed in time, without ending what is shared", async () => {
      const { mine, api } = await setup();
      const before = await age(mine, 10);
      // The daemon looks when it starts.
      await mine.restart();
      const after = await until(async () => {
        const now = await mine.store.readCredentials();
        return now?.token !== before.token && now;
      });
      expect(Date.parse(after.expiresAt) - Date.now()).toBeGreaterThan(
        89 * DAY,
      );
      expect(after.next).toBeUndefined();
      // The old one ends as soon as the new one is used.
      await until(async () => {
        const [old, fresh, ...more] = await rowsOf(mine.deviceId);
        return old?.revokedAt && fresh && !fresh.revokedAt && !more.length;
      });
      await connected(mine);
      expect((await harness.me(before.token)).status).toBe(401);
      expect((await harness.me(after.token)).status).toBe(200);
      const { items } = { items: await api.devices.list.query() };
      expect(items).toHaveLength(1);
    });

    it("keeps shared sessions and their events through a renewal", async () => {
      const { mine, api } = await setup();
      const session = await mine.session("claude_code", "prompts");
      const sessionId = (await mine.runId(session)) ?? "";
      const place = () =>
        until(
          async () =>
            (await api.sessions.get.query({ sessionId }).catch(() => undefined))
              ?.promptInputId,
        );
      const id = await place();
      const before = await age(mine, 5);
      const count = await eventsOf(sessionId);
      await mine.renew();
      expect((await mine.store.readCredentials())?.token).not.toBe(
        before.token,
      );
      await mine.hook("claude_code", "PostToolUse", session);
      await until(async () => (await eventsOf(sessionId)) > count);
      expect((await api.sessions.get.query({ sessionId })).tracking).toBe(
        "active",
      );
      // Consent and the place for a message are the same as before.
      await api.interventions.decide.mutate({
        ...{ id, sessionId },
        decision: { kind: "prompt", text: "after renewal" },
      });
      await until(
        async () =>
          (await api.interventions.get.query({ id })).state === "received",
      );
      const output = await mine.hook("claude_code", "PostToolUse", session);
      expect(output?.text).toContain("after renewal");
      await output?.written?.();
    });

    it("survives a lost reply, at any point", async () => {
      const { mine } = await setup();
      const before = await age(mine, 5);
      const next = "matka_dev_" + "n".repeat(43);
      // The server did it, but the machine only knows what it planned.
      expect((await renew(before.token, digestOf(next))).status).toBe(200);
      const current = await mine.store.readCredentials();
      if (!current) throw new Error("not paired");
      await mine.store.saveCredentials({ ...current, next });
      expect((await harness.me(before.token)).status).toBe(200);
      await mine.renew();
      expect((await mine.store.readCredentials())?.token).toBe(next);
      await connected(mine);
      expect(await rowsOf(mine.deviceId)).toHaveLength(2);
    });

    it("is not renewed early, twice, for others or after its end", async () => {
      const [{ mine }, { mine: other }] = [await setup(), await setup()];
      const { token } = mine;
      const answer = async (use: string, digest: string) => {
        const response = await renew(use, digest);
        const body = (await response.json()) as { status?: string };
        return body.status ?? response.status;
      };
      expect(await answer(token, digestOf("a"))).toBe("early");
      expect(await rowsOf(mine.deviceId)).toHaveLength(1);
      await age(mine, 5);
      expect(await answer(token, digestOf("a"))).toBe("renewed");
      expect(await answer(token, digestOf("a"))).toBe("renewed");
      // Only one can wait to be used.
      expect(await answer(token, digestOf("b"))).toBe("renewed");
      expect(await answer(token, digestOf("a"))).toBe(400);
      const usable = (await rowsOf(mine.deviceId)).filter(
        ({ revokedAt }) => !revokedAt,
      );
      expect(usable).toHaveLength(2);
      // Neither its own current one, nor one of another machine.
      expect(await answer(token, digestOf(token))).toBe(400);
      expect(await answer(token, digestOf(other.token))).toBe(400);
      expect((await harness.me(other.token)).status).toBe(200);
      for (const bad of ["", "x".repeat(64), digestOf("a").toUpperCase()])
        expect(await answer(token, bad)).toBe(400);
      expect(await answer("human.someone", digestOf("c"))).toBe(401);
      await age(mine, -1);
      expect(await answer(token, digestOf("c"))).toBe(401);
    });

    it("ends for good when it is revoked, with every renewal", async () => {
      const { mine, api } = await setup();
      const next = "matka_dev_" + "r".repeat(43);
      await age(mine, 5);
      await renew(mine.token, digestOf(next));
      await api.devices.revoke.mutate({ deviceId: mine.deviceId });
      for (const token of [mine.token, next])
        expect((await harness.me(token)).status).toBe(401);
      expect((await renew(next, digestOf("d"))).status).toBe(401);
      await until(async () => (await mine.status()).link.state === "refused");
      expect((await mine.status()).link.reason).toBe("unauthorized");
    });

    it("says so when it ran out, and disturbs no agent", async () => {
      const { mine } = await setup();
      const session = await mine.session("claude_code", "remote");
      await connected(mine);
      await mine.restart();
      await connected(mine);
      await age(mine, -1);
      // The open connection ends too, not only new ones.
      const { link } = await until(async () => {
        const status = await mine.status();
        return status.link.state === "refused" && status;
      });
      expect(["expired", "unauthorized"]).toContain(link.reason);
      await mine.restart();
      await until(
        async () => (await mine.status()).link.reason === "expired",
        "expired",
      );
      const started = performance.now();
      expect(await mine.ask("claude_code", session)).toBeUndefined();
      expect(performance.now() - started).toBeLessThan(1_000);
      expect(mine.gaveUp.size).toBe(0);
    });

    it("does not end because this computer's clock is wrong", async () => {
      const { mine } = await setup();
      const current = await mine.store.readCredentials();
      if (!current) throw new Error("not paired");
      await mine.store.saveCredentials({
        ...{ ...current, expiresAt: "2020-01-01T00:00:00.000Z" },
      });
      await mine.restart();
      await connected(mine);
      await pause(200);
      expect((await mine.status()).link.state).toBe("connected");
    });
  });

  describe("of a connected agent", () => {
    const request = (token: string) =>
      harness.app.request(MCP_RESOURCE, {
        method: "POST",
        headers: {
          ...harness.bearer(token),
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          ...{ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} },
        }),
      });

    it("asks for a new token when only the token ran out", async () => {
      const { owner } = await setup();
      const agent = await connectAgent(harness, owner);
      const { oauthClientId: clientId, scopes } = agent.connection;
      const claims = { subject: owner, clientId, scopes };
      const old = await request(
        harness.oauth.token({
          ...{ ...claims, expiresAt: Math.floor(Date.now() / 1_000) - 1 },
        }),
      );
      expect(old.status).toBe(401);
      expect(old.headers.get("www-authenticate")).toContain("invalid_token");
      expect((await request(harness.oauth.token(claims))).status).toBe(200);
    });

    it.each(["expired", "revoked"] as const)(
      "says what helps when its connection is %s",
      async (state) => {
        const { owner, api } = await setup();
        const agent = await connectAgent(harness, owner);
        const connectionId = agent.connection.id;
        if (state === "revoked")
          await api.connections.revoke.mutate({ connectionId });
        else
          await database.pool.query(
            "UPDATE mcp_connections SET created_at = now() - interval '2 days', expires_at = now() - interval '1 second' WHERE id = $1",
            [connectionId],
          );
        const response = await request(agent.token);
        // Not 401: signing in again would end in the same place.
        expect(response.status).toBe(403);
        expect(response.headers.get("www-authenticate")).toBeNull();
        expect(await response.json()).toMatchObject({
          error: {
            message: expect.stringContaining("Connected agents") as string,
          },
        });
        await expect(agent.call("list_sessions")).rejects.toThrow();
        await expect(mcpClient(harness, agent.token)).rejects.toThrow();
        // Somebody else with that client learns nothing.
        const stranger = harness.oauth.token({
          ...{ subject: "expires1", clientId: agent.connection.oauthClientId },
          scopes: agent.connection.scopes,
        });
        expect((await request(stranger)).status).toBe(401);
      },
    );

    it("does not blame the token when sign-in is out of order", async () => {
      const { owner } = await setup();
      const agent = await connectAgent(harness, owner);
      harness.oauth.state.down = true;
      try {
        const response = await request(agent.token);
        expect(response.status).toBe(503);
      } finally {
        harness.oauth.state.down = false;
      }
      expect((await request(agent.token)).status).toBe(200);
    });
  });
});
