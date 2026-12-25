import { once } from "node:events";
import { connect } from "node:net";
import { request as httpRequest } from "node:http";
import { HTTPException } from "hono/http-exception";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AppError } from "@matka/core";
import { paths } from "@matka/protocol";
import { createApp } from "../src/app.ts";
import type { AuthRuntime } from "../src/auth.ts";
import { createHttpServer } from "../src/http-server.ts";
import { asyncHandler } from "../src/utils/async-handler.ts";
import { captureLogs } from "./helpers/logs.ts";

const SECRET = "sentinel-secret";
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u;
const rejectWith = (reason: unknown) => () => Promise.reject(reason as Error);

/** A real Node server whose services are stubs, so no database is needed. */
async function serve(
  list: () => Promise<never> = rejectWith(new Error(SECRET)),
) {
  const logs = captureLogs();
  const auth = {
    webOrigins: [],
    auth: {
      authenticateHuman: () =>
        Promise.resolve({ kind: "human", userId: "user" }),
    },
    devices: {
      list,
      authenticate: (token?: string) =>
        token
          ? Promise.resolve({ kind: "device" })
          : Promise.reject(new AppError("UNAUTHENTICATED")),
      me: rejectWith(new AppError("UNAUTHENTICATED")),
    },
    deviceAuth: {},
    allowCodeAttempt: () => true,
  } as unknown as AuthRuntime;
  const app = createApp({ logger: logs.logger, auth });
  const fail = (reason: unknown) => asyncHandler(rejectWith(reason));
  app.get("/fail/error", fail(new Error(SECRET)));
  app.get("/fail/string", fail(SECRET));
  app.get("/fail/framework", fail(new HTTPException(400, { message: SECRET })));
  app.get(
    "/fail/framework-500",
    fail(new HTTPException(502, { message: SECRET })),
  );
  app.use("/fail/middleware", rejectWith(SECRET));
  const reached = vi.fn();
  app.get("/slow", async (c) => {
    reached();
    await new Promise((resolve) => setTimeout(resolve, 300));
    return c.text("late");
  });
  const server = createHttpServer(app, logs.logger).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  const port = address && typeof address === "object" ? address.port : 0;
  return {
    logs,
    port,
    reached,
    url: `http://127.0.0.1:${String(port)}`,
    async close() {
      server.closeAllConnections();
      server.close();
      await once(server, "close");
    },
  };
}

let api: Awaited<ReturnType<typeof serve>>;
let consoleOutput: { mockRestore(): void }[];
beforeEach(async () => {
  consoleOutput = (["error", "info", "log", "warn"] as const).map((name) =>
    vi.spyOn(console, name).mockImplementation(() => undefined),
  );
  api = await serve();
});
afterEach(async () => {
  await api.close();
  // Nothing may bypass the logger, whatever happened in the test.
  for (const spy of consoleOutput) {
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  }
  expect(api.logs.lines.join("")).not.toContain(SECRET);
});

const access = () =>
  vi.waitFor(() => {
    const records = api.logs.records("http request");
    expect(records).not.toHaveLength(0);
    return records;
  });

test.each([
  ["/health", 200, "/health"],
  [`/nope/${SECRET}?code=${SECRET}`, 404, "unmatched"],
  [`/health?token=${SECRET}`, 200, "/health"],
  [`/trpc/${SECRET}?input=${SECRET}`, 404, "/trpc/*"],
  [paths.me, 401, paths.me],
])("logs %s once without its URL", async (path, status, route) => {
  const response = await fetch(api.url + path, {
    headers: { "user-agent": SECRET, cookie: SECRET, "x-request-id": SECRET },
  });
  const body = await response.text();
  const records = await access();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(api.logs.records()).toHaveLength(1);
  expect(records[0]).toEqual({
    timestamp: expect.any(String) as string,
    level: "info",
    service: "matka-server",
    event: "http request",
    requestId: response.headers.get("x-request-id"),
    method: "GET",
    route,
    status,
    durationMs: expect.any(Number) as number,
    contentLength: Buffer.byteLength(body),
    aborted: false,
  });
  expect(records[0]?.["requestId"]).toMatch(uuid);
});

test.each([
  ["/fail/error", 500, "Internal server error", "Error"],
  ["/fail/string", 500, "Internal server error", "NonError"],
  ["/fail/middleware", 500, "Internal server error", "NonError"],
  ["/fail/framework-500", 500, "Internal server error", "Error"],
  ["/fail/framework", 400, "invalid_request", undefined],
])("answers %s safely and logs it once", async (path, status, error, name) => {
  const response = await fetch(api.url + path);
  expect(response.status).toBe(status);
  expect(await response.json()).toEqual({ error });
  const [record] = await access();
  const failures = api.logs.records("request failed");
  expect(failures).toHaveLength(name ? 1 : 0);
  if (name)
    expect(failures[0]).toMatchObject({
      level: "error",
      requestId: record?.["requestId"],
    });
  expect(record).toMatchObject({
    status,
    requestId: response.headers.get("x-request-id"),
  });
});

test("correlates a rejected tRPC procedure and keeps its envelope", async () => {
  const response = await fetch(api.url + "/trpc/devices.list", {
    headers: { authorization: `Bearer ${SECRET}` },
  });
  expect(response.status).toBe(500);
  expect(await response.json()).toMatchObject({
    error: {
      message: "Internal server error",
      data: { code: "INTERNAL_SERVER_ERROR", httpStatus: 500 },
    },
  });
  const [record] = await access();
  const failures = api.logs.records("request failed");
  expect(failures).toHaveLength(1);
  expect(failures[0]?.["requestId"]).toBe(record?.["requestId"]);
  expect(response.headers.get("x-request-id")).toBe(record?.["requestId"]);
  const frames = failures[0]?.["errorFrames"] as string[];
  expect(frames[0]).toMatch(/http-logging\.test\.ts/u);
});

test("malformed JSON is a quiet 400", async () => {
  const response = await fetch(api.url + paths.start, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: `{"${SECRET}`,
  });
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: "invalid_request" });
  await access();
  expect(api.logs.records("request failed")).toHaveLength(0);
});

test("an aborted request is logged once and not as a success", async () => {
  const request = httpRequest(api.url + "/slow");
  request.on("error", () => undefined);
  request.end();
  await vi.waitFor(() => expect(api.reached).toHaveBeenCalled());
  request.destroy();
  const [record] = await access();
  expect(record).toMatchObject({ aborted: true, route: "/slow" });
  expect(record).not.toHaveProperty("status");
  await new Promise((resolve) => setTimeout(resolve, 400));
  expect(api.logs.records()).toHaveLength(1);
});

test("an upload the client abandons is not reported as a fault", async () => {
  const request = httpRequest(api.url + paths.start, {
    method: "POST",
    headers: { "content-type": "application/json", "content-length": "100" },
  });
  request.on("error", () => undefined);
  request.write("{");
  await new Promise((resolve) => setTimeout(resolve, 50));
  request.destroy();
  const [record] = await access();
  expect(record).toMatchObject({ aborted: true, route: paths.start });
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(
    api.logs.records("request failed").filter(({ level }) => level !== "debug"),
  ).toEqual([]);
});

test("a request the adapter rejects is still logged and correlated", async () => {
  const socket = connect(api.port, "127.0.0.1");
  socket.write(
    "GET /a\\b HTTP/1.1\r\nHost: bad host\r\nConnection: close\r\n\r\n",
  );
  let answer = "";
  socket.on("data", (chunk) => (answer += String(chunk)));
  await once(socket, "close");
  const [record] = await access();
  expect(record).toMatchObject({ status: 400, route: "unmatched" });
  expect(answer.toLowerCase()).toContain(
    `x-request-id: ${String(record?.["requestId"])}`,
  );
});

test("in-process requests get their own request ID", async () => {
  const app = createApp({ logger: captureLogs().logger });
  const ids = [await app.request("/health"), await app.request("/nope")].map(
    (response) => response.headers.get("x-request-id") ?? "",
  );
  for (const id of ids) expect(id).toMatch(uuid);
  expect(new Set(ids).size).toBe(2);
});
