import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo, Socket } from "node:net";
import { connectDatabase, runMigrations, type DatabaseHandle } from "@matka/db";
import { paths, type StartResponse } from "@matka/protocol";
import type { HumanVerifier, OAuthVerifier } from "@matka/services/auth";
import type { BatchStore } from "../../src/realtime/batch-ingress.ts";
import { createClient } from "@matka/trpc/client";
import { createApp } from "../../src/app.ts";
import { createAuthRuntime } from "../../src/auth.ts";
import { createHttpServer } from "../../src/http-server.ts";
import { attachDeviceSocket } from "../../src/realtime/device-socket.ts";
import { attachLiveSocket } from "../../src/realtime/live-socket.ts";
import { captureLogs } from "./logs.ts";
import { fakeOAuth, MCP_ISSUER, MCP_RESOURCE } from "./mcp.ts";

export const WEB_ORIGIN = "http://127.0.0.1:3000";
export const pepper = randomBytes(32);
const baseUrl =
  process.env["MATKA_TEST_DATABASE_URL"] ?? process.env["DATABASE_URL"];

const at = (database: string) => {
  const url = new URL(baseUrl ?? "");
  url.pathname = "/" + database;
  return url.toString();
};
const connect = (database: string) =>
  connectDatabase({
    connectionString: at(database),
    maxRetries: 1,
    retryDelayMs: 0,
  });

export async function postgresReady(): Promise<boolean> {
  if (!baseUrl) return false;
  try {
    await (await connect("postgres")).close();
    return true;
  } catch {
    return false;
  }
}

/** A new, migrated database. Nothing touches the configured one. */
export async function disposableDatabase(): Promise<{
  database: DatabaseHandle;
  connectionString: string;
  cleanup: () => Promise<void>;
}> {
  const name = "matka_test_" + randomUUID().replaceAll("-", "");
  const admin = await connect("postgres");
  // Both wait for the disk, which other test files keep busy.
  const patient = (text: string) =>
    admin.pool.query({ text, query_timeout: 60_000 } as { text: string });
  await patient(`CREATE DATABASE "${name}"`);
  await runMigrations(at(name));
  const database = await connect(name);
  return {
    database,
    connectionString: at(name),
    cleanup: async () => {
      await database.close();
      await patient(`DROP DATABASE "${name}" WITH (FORCE)`);
      await admin.close();
    },
  };
}

/** Test-only identity: the bearer token "human:alice" is Clerk user "alice". */
export const fakeVerifier: HumanVerifier = {
  verify: (token) =>
    Promise.resolve(/^human\.(\w+)$/u.exec(token)?.[1] ?? undefined),
};

export const machine = (machineId: string = randomUUID()) => ({
  machineId,
  machineName: "workstation",
  os: "Linux",
  cliVersion: "0.1.0",
});

export function buildHarness(
  database: DatabaseHandle,
  device: Partial<{ ttlSeconds: number; pollIntervalSeconds: number }> = {},
  webOrigin = WEB_ORIGIN,
  /** Another verifier of OAuth tokens in place of the stand-in. */
  verifyOAuth?: OAuthVerifier,
  /** Otherwise this process stores batches itself. */
  queue?: BatchStore,
) {
  // Each caller gets its own address so limits only apply where tested.
  let ip = 0;
  const logs = captureLogs();
  const oauth = fakeOAuth();
  const auth = createAuthRuntime({
    ...{ db: database.db, queue },
    verifier: fakeVerifier,
    webOrigins: [webOrigin],
    mcp: {
      ...{ ...oauth, verifier: verifyOAuth ?? oauth.verifier },
      ...{ resource: MCP_RESOURCE, issuer: MCP_ISSUER },
    },
    device: {
      webOrigin,
      pepper,
      ttlSeconds: 600,
      pollIntervalSeconds: 5,
      tokenTtlDays: 90,
      ...device,
    },
  });
  const app = createApp({
    logger: logs.logger,
    clientIp: (c) => c.req.header("x-test-ip") ?? `auto-${String(ip++)}`,
    auth,
  });
  /** The same app behind a real listener, with the device socket. */
  async function listen(
    options: Parameters<typeof attachDeviceSocket>[3] & {
      live?: Parameters<typeof attachLiveSocket>[3];
    } = {},
    /** Or the path of a Unix socket. */
    port: number | string = 0,
    tls?: { key: string; cert: string },
  ) {
    const server = createHttpServer(app, logs.logger, tls);
    const sockets = attachDeviceSocket(server, auth, logs.logger, options);
    const pages = attachLiveSocket(server, auth, logs.logger, options.live);
    const open = new Set<Socket>();
    server.on("connection", (socket: Socket) => {
      open.add(socket);
      socket.on("close", () => open.delete(socket));
    });
    if (typeof port === "string") server.listen(port);
    else server.listen(port, "127.0.0.1");
    await once(server, "listening");
    const address = server.address() as AddressInfo;
    return {
      origin: `${tls ? "https" : "http"}://127.0.0.1:${String(address.port)}`,
      port: address.port,
      sockets,
      pages,
      onUpgrade: (listener: () => void) => server.on("upgrade", listener),
      /** Every connection breaks. New ones are accepted. */
      cut() {
        for (const socket of open) socket.destroy();
      },
      async close() {
        pages.close();
        sockets.close();
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
      },
    };
  }
  const post = async (path: string, body: unknown, headers = {}) =>
    app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  /** The real browser client, routed to the in-process app. */
  const human = (name: string) => as("human." + name);
  function as(token: string) {
    return createClient("http://api.test/trpc", () => Promise.resolve(token), {
      fetch: (input, init) => Promise.resolve(app.request(input, init)),
    });
  }
  async function start(machineId?: string) {
    const response = await post(paths.start, machine(machineId));
    return (await response.json()) as StartResponse;
  }
  const poll = async (deviceCode: string) => {
    const response = await post(paths.poll, { deviceCode });
    return {
      http: response.status,
      body: (await response.json()) as Record<string, unknown> & {
        status?: string;
        token?: string;
      },
    };
  };
  async function review(name: string, userCode: string) {
    const found = await human(name).deviceAuth.lookup.mutate({ userCode });
    if (found.status !== "pending") throw new Error(found.status);
    return { requestId: found.request.requestId, userCode };
  }
  async function pair(name: string, machineId?: string) {
    const started = await start(machineId);
    await human(name).deviceAuth.approve.mutate(
      await review(name, started.userCode),
    );
    const { body } = await poll(started.deviceCode);
    return { started, token: body.token ?? "", body };
  }
  const me = (token: string) =>
    app.request(paths.me, { headers: bearer(token) });
  const logout = (token: string) =>
    app.request(paths.logout, { method: "POST", headers: bearer(token) });
  return {
    app,
    auth,
    listen,
    as,
    bearer,
    human,
    logout,
    logs,
    oauth,
    me,
    pair,
    poll,
    post,
    review,
    start,
  };
}

export const unconfiguredApp = () =>
  createApp({ logger: captureLogs().logger, clientIp: () => "test" });
