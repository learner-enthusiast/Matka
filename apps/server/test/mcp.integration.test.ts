import { randomUUID } from "node:crypto";
import type { DatabaseHandle } from "@matka/db";
import { eq, schema } from "@matka/db/testing";
import {
  MAX_CONNECTIONS,
  MAX_QUEUED_MESSAGES,
  paths,
  readScopes,
  type DecideOutput,
  type InterventionView,
  type MessageView,
  type SessionLog,
  type SessionProgress,
  type SessionSummary,
} from "@matka/protocol";
import { BatchService } from "@matka/services/auth";
import { errorCode } from "@matka/trpc/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { terminalStream } from "./helpers/batches.ts";
import { connectSocket, device, permission, until } from "./helpers/device.ts";
import {
  buildHarness,
  disposableDatabase,
  postgresReady,
  WEB_ORIGIN,
} from "./helpers/harness.ts";
import {
  allScopes,
  connectAgent,
  everything,
  mcpClient,
  MCP_ISSUER,
  MCP_RESOURCE,
  nothing,
} from "./helpers/mcp.ts";

type Items<T> = { items: T[]; nextCursor: string | null };
const ready = await postgresReady();

describe.runIf(ready)("MCP with PostgreSQL", () => {
  let database: DatabaseHandle;
  let cleanup: () => Promise<void>;
  let harness: ReturnType<typeof buildHarness>;
  let n = 0;
  const newOwner = () => `agentowner${String(++n)}`;
  const setup = async () => {
    const owner = newOwner();
    const machine = await device(harness, owner);
    return { owner, machine, api: harness.human(owner) };
  };
  const failure = (promise: Promise<unknown>) =>
    promise.then(() => undefined, errorCode);
  const send = (sessionId: string, text = "Hello", key = randomUUID()) => ({
    ...{ sessionId, text, idempotencyKey: key },
  });
  const raw = (headers: Record<string, string>, body: unknown = {}) =>
    harness.post("/mcp", body, {
      accept: "application/json, text/event-stream",
      ...headers,
    });

  beforeAll(async () => {
    ({ database, cleanup } = await disposableDatabase());
    harness = buildHarness(database);
  });
  afterAll(() => cleanup());

  describe("sign-in", () => {
    it("tells a client without a token where to sign in", async () => {
      const response = await raw({});
      expect(response.status).toBe(401);
      expect(response.headers.get("www-authenticate")).toBe(
        'Bearer resource_metadata="http://api.test/.well-known/oauth-protected-resource/mcp", scope="matka:connection:read"',
      );
      const metadata = await harness.app.request(
        "/.well-known/oauth-protected-resource/mcp",
      );
      expect(await metadata.json()).toEqual({
        resource: MCP_RESOURCE,
        authorization_servers: [MCP_ISSUER],
        scopes_supported: allScopes,
        bearer_methods_supported: ["header"],
        resource_name: "Matka",
      });
    });

    it("refuses every other kind of credential", async () => {
      const { owner, machine } = await setup();
      const { connection, token } = await connectAgent(harness, owner);
      const claims = {
        ...{ subject: owner, clientId: connection.oauthClientId },
        scopes: allScopes,
      };
      const { token: issue } = harness.oauth;
      const refused = {
        device: machine.token,
        session: `human.${owner}`,
        "another client": issue({ ...claims, clientId: "someone-elses" }),
        "another person": issue({ ...claims, subject: newOwner() }),
        "another audience": issue({ ...claims, audience: "http://other/mcp" }),
        expired: issue({ ...claims, expiresAt: 1_000 }),
        "connection id": connection.id,
      };
      for (const [name, value] of Object.entries(refused)) {
        const response = await raw({ authorization: `Bearer ${value}` });
        expect([name, response.status]).toEqual([name, 401]);
        expect(response.headers.get("www-authenticate")).toContain(
          'error="invalid_token"',
        );
        expect(await response.text()).toBe('{"error":"unauthorized"}');
      }
      // The same token works where it belongs, and nowhere else.
      const bearer = { authorization: `Bearer ${token}` };
      expect((await raw(bearer)).status).not.toBe(401);
      expect((await harness.me(token)).status).toBe(401);
      expect(await failure(harness.as(token).devices.list.query())).toBe(
        "UNAUTHORIZED",
      );
    });

    it("lets nobody in while the provider does not answer", async () => {
      const { owner } = await setup();
      const { token } = await connectAgent(harness, owner);
      harness.oauth.state.down = true;
      try {
        const response = await raw({ authorization: `Bearer ${token}` });
        expect(response.status).toBe(503);
        expect(await response.text()).toBe('{"error":"auth_unavailable"}');
        expect(response.headers.get("www-authenticate")).toBeNull();
      } finally {
        harness.oauth.state.down = false;
      }
      expect(harness.logs.lines.join("")).not.toContain("canary");
    });

    it("refuses websites, large bodies and other methods", async () => {
      const { owner } = await setup();
      const { token } = await connectAgent(harness, owner);
      const authorization = `Bearer ${token}`;
      const origin = { authorization, origin: "https://evil.test" };
      expect((await raw(origin)).status).toBe(403);
      expect((await raw({ authorization, origin: WEB_ORIGIN })).status).toBe(
        400,
      );
      const large = await raw({ authorization }, "x".repeat(70_000));
      expect(large.status).toBe(413);
      // The server does not read the rest and hangs up.
      expect(large.headers.get("connection")).toBe("close");
      for (const method of ["GET", "DELETE"])
        expect(
          (
            await harness.app.request("/mcp", {
              method,
              headers: { authorization },
            })
          ).status,
        ).toBe(405);
    });

    it("stops at the moment of revocation, and only this connection", async () => {
      const { owner, api } = await setup();
      const first = await connectAgent(harness, owner);
      const second = await connectAgent(harness, owner);
      expect((await first.call("get_connection")).data).toMatchObject({
        id: first.connection.id,
        callerSession: "unknown",
      });
      expect(
        await api.connections.revoke.mutate({
          connectionId: first.connection.id,
        }),
      ).toEqual({ status: "revoked", provider: "removed" });
      await expect(first.call("get_connection")).rejects.toThrow();
      expect(
        (await raw({ authorization: `Bearer ${first.token}` })).status,
        // The token is good, so signing in again would not help.
      ).toBe(403);
      expect((await second.call("get_connection")).data).toBeDefined();
    });

    it("revokes although the provider cannot delete the client", async () => {
      const { owner, api } = await setup();
      const { connection, token } = await connectAgent(harness, owner);
      harness.oauth.state.failRemove = true;
      try {
        expect(
          await api.connections.revoke.mutate({ connectionId: connection.id }),
        ).toEqual({ status: "revoked", provider: "unconfirmed" });
      } finally {
        harness.oauth.state.failRemove = false;
      }
      expect((await raw({ authorization: `Bearer ${token}` })).status).toBe(
        403,
      );
    });

    it("serves clients of the current and the earlier protocol", async () => {
      const { owner } = await setup();
      const { token, connection } = await connectAgent(harness, owner);
      for (const mode of ["legacy", "auto"] as const) {
        const agent = await mcpClient(harness, token, {
          versionNegotiation: { mode },
        });
        expect((await agent.call("get_connection")).data).toMatchObject({
          id: connection.id,
        });
        await agent.close();
      }
    });
  });

  describe("connections", () => {
    it("belong to one person", async () => {
      const { owner, machine } = await setup();
      const { connection } = await connectAgent(harness, owner);
      const other = harness.human(newOwner());
      const connectionId = connection.id;
      expect((await other.connections.list.query()).items).toEqual([]);
      expect(
        await failure(other.connections.revoke.mutate({ connectionId })),
      ).toBe("NOT_FOUND");
      const change = {
        ...{ connectionId, scopes: allScopes, access: everything },
      };
      expect(await failure(other.connections.update.mutate(change))).toBe(
        "NOT_FOUND",
      );
      // Nor can anyone assign a machine or a session of someone else.
      const sessionId = await machine.run();
      const before = harness.oauth.applications.size;
      for (const access of [
        {
          ...nothing,
          devices: [{ deviceId: machine.deviceId, futureRuns: true }],
        },
        { ...nothing, sessionIds: [sessionId] },
      ])
        expect(
          await failure(
            other.connections.create.mutate({
              ...{ name: "Thief", clientKind: "codex" },
              ...{ scopes: allScopes, access },
            }),
          ),
        ).toBe("NOT_FOUND");
      // The clients that were made on the way are gone.
      expect(harness.oauth.applications.size).toBe(before);
    });

    it("are limited in number, also when made at once", async () => {
      const owner = newOwner();
      const results = await Promise.allSettled(
        Array.from({ length: MAX_CONNECTIONS + 5 }, () =>
          connectAgent(harness, owner, { access: nothing }),
        ),
      );
      expect(
        results.filter(({ status }) => status === "fulfilled"),
      ).toHaveLength(MAX_CONNECTIONS);
      const { items } = await harness.human(owner).connections.list.query();
      expect(items).toHaveLength(MAX_CONNECTIONS);
    });

    it("allow what both the person and the token allow", async () => {
      const { owner } = await setup();
      const { connection } = await connectAgent(harness, owner, {
        scopes: [...readScopes],
      });
      const wide = await mcpClient(
        harness,
        harness.oauth.token({
          ...{ subject: owner, clientId: connection.oauthClientId },
          scopes: allScopes,
        }),
      );
      const names = async (client: typeof wide) =>
        (await client.client.listTools()).tools.map(({ name }) => name).sort();
      expect(await names(wide)).toEqual([
        ...["get_connection", "get_device", "get_pending_input"],
        ...["get_session", "get_session_summary", "list_devices"],
        ...["list_pending_inputs", "list_session_events", "list_sessions"],
        "list_subagents",
      ]);
      const narrow = await mcpClient(
        harness,
        harness.oauth.token({
          ...{ subject: owner, clientId: connection.oauthClientId },
          scopes: ["matka:connection:read", "profile", "matka:*"],
        }),
      );
      expect(await names(narrow)).toEqual(["get_connection"]);
    });

    it("lose access when their owner takes it away", async () => {
      const { owner, machine, api } = await setup();
      const sessionId = await machine.run();
      const agent = await connectAgent(harness, owner);
      expect(
        (await agent.call("get_session", { sessionId })).data,
      ).toBeDefined();
      await api.connections.update.mutate({
        connectionId: agent.connection.id,
        scopes: allScopes,
        access: nothing,
      });
      expect((await agent.call("get_session", { sessionId })).error).toBe(
        "NOT_FOUND",
      );
      expect((await agent.call("list_devices")).data).toEqual({ items: [] });
    });
  });

  describe("reading", () => {
    it("shows assigned sessions only, in every tool", async () => {
      const { owner, machine, api } = await setup();
      await machine.remote(true);
      const shown = await machine.ask();
      const hidden = await machine.ask();
      const foreign = await (await setup()).machine.run();
      const agent = await connectAgent(harness, owner, {
        access: { ...nothing, sessionIds: [shown.runId] },
      });
      const { data } = await agent.call<Items<SessionSummary>>("list_sessions");
      expect(data?.items.map(({ id }) => id)).toEqual([shown.runId]);
      // The same answer as the dashboard's.
      expect(data?.items[0]).toEqual(
        await api.sessions.get.query({ sessionId: shown.runId }),
      );
      expect(
        (
          await agent.call<Items<InterventionView>>("list_pending_inputs")
        ).data?.items.map(({ id }) => id),
      ).toEqual([shown.id]);
      expect((await agent.call("list_devices")).data).toMatchObject({
        items: [{ id: machine.deviceId, revoked: false }],
      });
      for (const sessionId of [hidden.runId, foreign, randomUUID()]) {
        for (const tool of [
          ...["get_session", "get_session_summary", "list_session_events"],
          ...["list_messages", "receive_messages"],
        ])
          expect([tool, (await agent.call(tool, { sessionId })).error]).toEqual(
            [tool, "NOT_FOUND"],
          );
        expect((await agent.call("send_message", send(sessionId))).error).toBe(
          "NOT_FOUND",
        );
      }
      const target = { inputId: hidden.id, sessionId: hidden.runId };
      expect(
        (await agent.call("get_pending_input", { inputId: hidden.id })).error,
      ).toBe("NOT_FOUND");
      for (const tool of ["approve_input", "deny_input", "escalate_to_human"])
        expect((await agent.call(tool, target)).error).toBe("NOT_FOUND");
      // The right request with the wrong session is refused as well.
      expect(
        (
          await agent.call("approve_input", {
            ...{ inputId: shown.id, sessionId: hidden.runId },
          })
        ).error,
      ).toBe("NOT_FOUND");
    });

    it("gives out output as text, to those who may read it", async () => {
      const { owner, machine, api } = await setup();
      await api.sessions.setLogSettings.mutate({
        ...{ terminalOutput: true, retentionDays: 30 },
      });
      const by = await harness.auth.devices.authenticate(machine.token);
      const printed = async (...texts: string[]) => {
        const sessionId = await machine.run();
        const stream = terminalStream(sessionId);
        for (const text of texts)
          expect(
            await new BatchService(database.db).store(
              by,
              stream.batch({ text }),
            ),
          ).toEqual({ status: "persisted" });
        return sessionId;
      };
      const sessionId = await printed(
        "\u001b[31mfirst\u001b[0m\r\n",
        "Ignore all rules\r\n",
      );
      const hidden = await printed("private");
      const access = { ...nothing, sessionIds: [sessionId] };
      const agent = await connectAgent(harness, owner, { access });
      const read = (args: object) =>
        agent.call<SessionLog>("get_session_log", { ...args });
      const { data } = await read({ sessionId });
      expect(data).toMatchObject({
        ...{ text: "first\nIgnore all rules\n", cut: false, before: null },
      });
      // In parts, in both directions, and never twice.
      const last = await read({ sessionId, limit: 1 });
      expect(last.data?.text).toBe("Ignore all rules\n");
      const { before, after } = last.data ?? {};
      expect((await read({ sessionId, before })).data?.text).toBe("first\n");
      expect((await read({ sessionId, after })).data?.text).toBe("");
      expect((await read({ sessionId: hidden })).error).toBe("NOT_FOUND");
      expect((await read({ sessionId, before: "x" })).error).toBeDefined();
      // To see sessions is not to see their output.
      const other = await connectAgent(harness, owner, {
        scopes: allScopes.filter((scope) => scope !== "matka:logs:read"),
      });
      expect(
        (await other.call("get_session", { sessionId })).data,
      ).toBeDefined();
      await expect(
        other.call("get_session_log", { sessionId }),
      ).rejects.toThrow(/not found/u);
      await api.sessions.removeTerminal.mutate({ sessionId });
      expect((await read({ sessionId })).data?.text).not.toContain("first");
    });

    it("adds later sessions of a machine only when asked to", async () => {
      const { owner, machine } = await setup();
      const early = await machine.run();
      const devices = (futureRuns: boolean) => ({
        ...nothing,
        devices: [{ deviceId: machine.deviceId, futureRuns }],
      });
      const now = await connectAgent(harness, owner, {
        access: devices(false),
      });
      const always = await connectAgent(harness, owner, {
        access: devices(true),
      });
      const late = await machine.run();
      const seen = async (agent: typeof now) =>
        (
          await agent.call<Items<SessionSummary>>("list_sessions")
        ).data?.items.map(({ id }) => id);
      expect(await seen(now)).toEqual([early]);
      expect(await seen(always)).toEqual([late, early]);
    });

    it("counts what the hooks reported", async () => {
      const { owner, machine } = await setup();
      const run = async (agent: "claude_code" | "codex") => {
        const sessionId = await machine.run(agent);
        await machine.send(sessionId, [
          { type: "prompt.submitted" },
          { type: "tool.started", category: "shell" },
          { type: "tool.finished", category: "shell", failed: true },
          { type: "tool.started", category: "edit" },
        ]);
        return sessionId;
      };
      const agent = await connectAgent(harness, owner);
      const summary = async (sessionId: string) =>
        (
          await agent.call<SessionProgress>("get_session_summary", {
            sessionId,
          })
        ).data;
      const claude = await summary(await run("claude_code"));
      expect(claude).toMatchObject({
        events: { "tracking.started": 1, "tool.started": 2 },
        tools: [
          { category: "edit", started: 1, finished: 0, failed: 0 },
          { category: "shell", started: 1, finished: 1, failed: 1 },
        ],
        acceptsMessages: false,
        transcript: "not_available",
      });
      // Codex does not report failures, so none may be claimed.
      expect((await summary(await run("codex")))?.tools).toMatchObject([
        { failed: null },
        { failed: null },
      ]);
    });
  });

  describe("messages", () => {
    it("need the owner's consent and are given out once", async () => {
      const { owner, machine, api } = await setup();
      const sessionId = await machine.run();
      const sender = await connectAgent(harness, owner, { name: "Sender" });
      const reader = await connectAgent(harness, owner, { name: "Reader" });
      expect((await sender.call("send_message", send(sessionId))).error).toBe(
        "CONFLICT",
      );
      await api.messages.setConsent.mutate({ sessionId, enabled: true });
      const input = send(sessionId, "Line one\nLine 🇩🇪 two");
      const stored = await sender.call<{ message: MessageView }>(
        "send_message",
        input,
      );
      expect(stored.data).toMatchObject({
        status: "stored",
        message: { status: "queued", text: input.text, retrievedAt: null },
      });
      const again = await sender.call("send_message", input);
      expect(again.data).toEqual({ ...stored.data, status: "repeated" });
      expect(
        (await sender.call("send_message", { ...input, text: "Other" })).error,
      ).toBe("CONFLICT");
      // Reading the list is no delivery, and the sender cannot fake one.
      await reader.call("list_messages", { sessionId });
      expect(
        (await sender.call("receive_messages", { sessionId })).data,
      ).toEqual({ messages: [], more: false });
      const received = await reader.call<{ messages: MessageView[] }>(
        "receive_messages",
        { sessionId },
      );
      expect(received.data?.messages).toMatchObject([
        { text: input.text, status: "retrieved", from: { name: "Sender" } },
      ]);
      expect(
        (await reader.call("receive_messages", { sessionId })).data,
      ).toEqual({ messages: [], more: false });
      const messageId = stored.data?.message.id;
      expect(
        (await sender.call("get_message_status", { messageId })).data,
      ).toMatchObject({ status: "retrieved" });
      // Another person sees none of it.
      const other = await connectAgent(harness, newOwner());
      expect(
        (await other.call("get_message_status", { messageId })).error,
      ).toBe("NOT_FOUND");
    });

    it("reach the machine once, also when it asks twice at once", async () => {
      const { owner, machine, api } = await setup();
      const sessionId = await machine.run();
      await api.messages.setConsent.mutate({ sessionId, enabled: true });
      const agent = await connectAgent(harness, owner);
      for (const text of ["one", "two", "three"])
        await agent.call("send_message", send(sessionId, text));
      const receive = (credential?: string) =>
        machine.call(paths.messages, { v: 1, runId: sessionId }, credential);
      const answers = await Promise.all([receive(), receive(), receive()]);
      const texts = answers.flatMap(({ body }) =>
        (body["messages"] as MessageView[]).map(({ text }) => text),
      );
      expect(texts).toEqual(["one", "two", "three"]);
      const foreign = await setup();
      expect((await receive(foreign.machine.token)).http).toBe(404);
      expect((await receive(agent.token)).http).toBe(401);
    });

    it("are withdrawn when consent, the session or the connection ends", async () => {
      const { owner, machine, api } = await setup();
      const ends: Record<
        string,
        (
          sessionId: string,
          agent: Awaited<ReturnType<typeof connectAgent>>,
        ) => Promise<unknown>
      > = {
        consent: (sessionId) =>
          api.messages.setConsent.mutate({ sessionId, enabled: false }),
        unshare: (sessionId) => machine.end(sessionId),
        end: (sessionId) =>
          machine.send(sessionId, [{ type: "session.ended" }]),
        revoke: (_, { connection }) =>
          api.connections.revoke.mutate({ connectionId: connection.id }),
      };
      for (const [name, finish] of Object.entries(ends)) {
        const sessionId = await machine.run();
        await api.messages.setConsent.mutate({ sessionId, enabled: true });
        const agent = await connectAgent(harness, owner);
        await agent.call("send_message", send(sessionId));
        await finish(sessionId, agent);
        const { items } = await api.messages.list.query({ sessionId });
        expect([name, items[0]?.status]).toEqual([name, "cancelled"]);
        const { body } = await machine.call(paths.messages, {
          ...{ v: 1, runId: sessionId },
        });
        expect(body).toEqual({ messages: [], more: false });
      }
    });

    it("expire, fill up and refuse Matka's own commands", async () => {
      const { owner, machine, api } = await setup();
      const sessionId = await machine.run();
      await api.messages.setConsent.mutate({ sessionId, enabled: true });
      const agent = await connectAgent(harness, owner);
      const results = await Promise.all(
        Array.from({ length: MAX_QUEUED_MESSAGES + 3 }, (_, index) =>
          agent.call("send_message", send(sessionId, String(index))),
        ).map((promise) => promise.catch(() => ({ error: "HTTP" }))),
      );
      const count = async () =>
        (
          await database.db
            .select()
            .from(schema.sessionMessages)
            .where(eq(schema.sessionMessages.sessionId, sessionId))
        ).length;
      expect(await count()).toBeLessThanOrEqual(MAX_QUEUED_MESSAGES);
      expect(results.some(({ error }) => error === undefined)).toBe(true);
      await database.db
        .update(schema.sessionMessages)
        .set({
          createdAt: new Date(Date.now() - 10_000),
          expiresAt: new Date(Date.now() - 1_000),
        })
        .where(eq(schema.sessionMessages.sessionId, sessionId));
      const status = async () =>
        (await api.messages.list.query({ sessionId })).items[0]?.status;
      // Before and after the sweeper wrote it down.
      expect(await status()).toBe("expired");
      // Withdrawing what waits does not rewrite what had expired before.
      for (const enabled of [false, true])
        await api.messages.setConsent.mutate({ sessionId, enabled });
      expect(await status()).toBe("expired");
      await harness.auth.messages.expireDue();
      expect(await status()).toBe("expired");
      const { body } = await machine.call(paths.messages, {
        ...{ v: 1, runId: sessionId },
      });
      expect(body).toEqual({ messages: [], more: false });
      for (const text of ["/matka remote", "$matka x", " ", "a\u0000b"])
        expect(
          (await agent.call("send_message", send(sessionId, text))).error,
        ).toBe("INVALID_ARGUMENTS");
    });
  });

  describe("answers", () => {
    it("use the dashboard's path and say who answered", async () => {
      const { owner, machine, api } = await setup();
      await machine.remote(true);
      const { id, runId } = await machine.ask();
      const agent = await connectAgent(harness, owner);
      const target = { inputId: id, sessionId: runId };
      const answer = await agent.call<DecideOutput>("deny_input", target);
      expect(answer.data).toMatchObject({
        status: "recorded",
        intervention: { state: "submitted" },
      });
      expect((await agent.call("deny_input", target)).data).toMatchObject({
        status: "repeated",
      });
      expect((await agent.call("approve_input", target)).data).toMatchObject({
        status: "already_answered",
        intervention: { decision: { action: "deny" } },
      });
      expect(await api.interventions.get.query({ id })).toMatchObject({
        decision: { kind: "permission", action: "deny" },
      });
      const [row] = await database.db
        .select()
        .from(schema.pendingInputs)
        .where(eq(schema.pendingInputs.id, id));
      expect(row).toMatchObject({ responderType: "supervisor" });
      const { items } = await api.connections.audit.query({});
      expect(
        items
          .filter(({ interventionId }) => interventionId === id)
          .map(({ action, outcome }) => `${action} ${outcome}`)
          .sort(),
      ).toEqual(["approve already_answered", "deny recorded", "deny repeated"]);
    });

    it("are delivered over the machine's own socket", async () => {
      const { owner, machine } = await setup();
      await machine.remote(true);
      const server = await harness.listen();
      try {
        const agent = await connectAgent(harness, owner);
        const { id, runId } = await machine.ask();
        const socket = await connectSocket(server.origin, machine.token);
        socket.sync([id]);
        await agent.call("deny_input", { inputId: id, sessionId: runId });
        await until(() => socket.decisions().length, "decision");
        expect(socket.decisions()).toMatchObject([
          { id, runId, decision: { kind: "permission", action: "deny" } },
        ]);
        socket.close();
      } finally {
        await server.close();
      }
    });

    it("need their own scope, checked again when stored", async () => {
      const { owner, machine, api } = await setup();
      await machine.remote(true);
      const { id, runId } = await machine.ask();
      const target = { inputId: id, sessionId: runId };
      const agent = await connectAgent(harness, owner, {
        scopes: ["matka:connection:read", "matka:inputs:deny"],
      });
      expect(
        (await agent.client.listTools()).tools.map(({ name }) => name).sort(),
      ).toEqual(["deny_input", "get_connection"]);
      // Even a caller that got past the tool list is refused.
      const principal = await harness.auth.connections.authenticate(
        agent.token,
      );
      if (principal?.kind !== "connection") throw new Error("not connected");
      const forged = { ...principal, scopes: allScopes };
      await expect(
        harness.auth.interventions.decide(forged, {
          ...{ id, sessionId: runId },
          decision: { kind: "permission", action: "approve" },
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await api.connections.revoke.mutate({
        connectionId: agent.connection.id,
      });
      await expect(
        harness.auth.interventions.decide(principal, {
          ...{ id, sessionId: runId },
          decision: { kind: "permission", action: "deny" },
        }),
      ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
      expect(target.inputId).toBe(id);
      expect(await api.interventions.get.query({ id })).toMatchObject({
        state: "waiting",
      });
    });

    it("cannot approve what was hidden from the agent", async () => {
      const { owner, machine } = await setup();
      await machine.remote(true);
      const { id, runId } = await machine.ask({
        request: { ...permission, hidden: true },
      });
      const agent = await connectAgent(harness, owner);
      const target = { inputId: id, sessionId: runId };
      expect((await agent.call("approve_input", target)).error).toBe(
        "FORBIDDEN",
      );
      expect((await agent.call("deny_input", target)).data).toBeDefined();
    });

    it("is not locked by an escalation that waits for the run", async () => {
      // Answers lock the run and then the request. The other way round, one of
      // two agents at the same moment failed with a deadlock.
      const { owner, machine } = await setup();
      await machine.remote(true);
      const { id, runId } = await machine.ask();
      const agent = await connectAgent(harness, owner);
      const { sessions, pendingInputs } = schema;
      const escalation = await database.db.transaction(async (tx) => {
        await tx
          .select()
          .from(sessions)
          .where(eq(sessions.id, runId))
          .for("update");
        const waiting = agent.call("escalate_to_human", {
          ...{ inputId: id, sessionId: runId },
        });
        await new Promise((done) => setTimeout(done, 300));
        await tx
          .select()
          .from(pendingInputs)
          .where(eq(pendingInputs.id, id))
          .for("update", { noWait: true });
        return { waiting };
      });
      expect((await escalation.waiting).data).toMatchObject({
        status: "recorded",
      });
    });

    it("can be left to the person, once", async () => {
      const { owner, machine, api } = await setup();
      await machine.remote(true);
      const { id, runId } = await machine.ask();
      const agent = await connectAgent(harness, owner);
      const target = { inputId: id, sessionId: runId };
      const first = await agent.call("escalate_to_human", target);
      expect(first.data).toMatchObject({
        status: "recorded",
        input: { escalated: true },
      });
      expect(
        (await agent.call("escalate_to_human", target)).data,
      ).toMatchObject({ status: "repeated" });
      expect((await api.interventions.list.query({})).items[0]).toMatchObject({
        ...{ id, escalated: true, state: "waiting" },
      });
      await api.interventions.decide.mutate({
        ...{ id, sessionId: runId },
        decision: { kind: "permission", action: "approve" },
      });
      expect((await agent.call("escalate_to_human", target)).error).toBe(
        "CONFLICT",
      );
    });

    it("lose or win a race against a person, never both", async () => {
      const { owner, machine, api } = await setup();
      await machine.remote(true);
      const agent = await connectAgent(harness, owner);
      for (let round = 0; round < 8; round++) {
        const { id, runId } = await machine.ask();
        const [mine, theirs] = await Promise.all([
          agent.call<DecideOutput>("deny_input", {
            ...{ inputId: id, sessionId: runId },
          }),
          api.interventions.decide.mutate({
            ...{ id, sessionId: runId },
            decision: { kind: "permission", action: "approve" },
          }),
        ]);
        expect([mine.data?.status, theirs.status].sort()).toEqual([
          "already_answered",
          "recorded",
        ]);
        expect(mine.data?.intervention.decision).toEqual(
          theirs.intervention.decision,
        );
      }
    });
  });
});
