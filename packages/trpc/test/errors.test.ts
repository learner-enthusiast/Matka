import { AppError } from "@matka/core";
import { expect, test } from "vitest";
import { createClient, errorCode } from "../src/client.ts";
import { router, type HumanServices, type TrpcContext } from "../src/server.ts";

const caller = (context: Partial<TrpcContext> = {}) =>
  router.createCaller({
    requestId: "test",
    authenticate: () => Promise.resolve({ kind: "human", userId: "user" }),
    ...context,
  });
const failing = (error: unknown): HumanServices => {
  const fail = () => Promise.reject(error as Error);
  return {
    deviceAuth: { lookup: fail, decide: fail },
    devices: { list: fail, revoke: fail },
    sessions: { list: fail, get: fail, events: fail },
    terminal: {
      ...{ read: fail, settings: fail },
      ...{ setSettings: fail, remove: fail },
    },
    interventions: { list: fail, get: fail, decide: fail, audit: fail },
    connections: {
      ...{ list: fail, create: fail, update: fail, revoke: fail, audit: fail },
    },
    messages: { list: fail, consent: fail, setConsent: fail },
    allowCodeAttempt: () => false,
  };
};

test("application errors become the matching tRPC code", async () => {
  await expect(caller().devices.list()).rejects.toMatchObject({
    code: "SERVICE_UNAVAILABLE",
  });
  const services = failing(new AppError("DEVICE_NOT_FOUND"));
  await expect(caller({ services }).devices.list()).rejects.toMatchObject({
    code: "NOT_FOUND",
    message: "Device not found",
  });
  await expect(
    caller({ services }).deviceAuth.lookup({ userCode: "BCDF-GHJK" }),
  ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  await expect(
    caller({
      services,
      authenticate: () => Promise.resolve({ kind: "anonymous" }),
    }).devices.list(),
  ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
});

test("procedures for sessions and questions need a person, too", async () => {
  const services = failing(new AppError("NOT_FOUND"));
  const id = "6b0c4a52-7a5d-4b0e-9c62-0e8a6f0f5b11";
  const calls = (api: ReturnType<typeof caller>) => [
    api.sessions.get({ sessionId: id }),
    api.sessions.events({ sessionId: id }),
    api.interventions.get({ id }),
    api.interventions.decide({
      ...{ id, sessionId: id },
      decision: { kind: "permission", action: "deny" },
    }),
  ];
  for (const call of calls(caller({ services })))
    await expect(call).rejects.toMatchObject({ code: "NOT_FOUND" });
  for (const kind of ["anonymous", "device"] as const) {
    const authenticate = () =>
      Promise.resolve({ kind } as Awaited<
        ReturnType<TrpcContext["authenticate"]>
      >);
    for (const call of calls(caller({ services, authenticate })))
      await expect(call).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  }
});

test("anything unclassified is an internal error", async () => {
  for (const error of [new Error("boom"), "boom"])
    await expect(
      caller({ services: failing(error) }).devices.list(),
    ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
});

test("a refusal by the limit on requests is told from no answer", async () => {
  const code = async (fetch: () => Promise<Response>) => {
    const client = createClient("http://api.test/trpc", undefined, { fetch });
    return errorCode(
      await client.devices.list.query().catch((error: unknown) => error),
    );
  };
  const answer = (status: number, body: string) => () =>
    Promise.resolve(new Response(body, { status }));
  // As the server's error handler writes it, outside of tRPC.
  const limited = answer(429, JSON.stringify({ error: "rate_limited" }));
  expect(await code(limited)).toBe("TOO_MANY_REQUESTS");
  expect(await code(answer(502, "bad gateway"))).toBeUndefined();
  const lost = () => Promise.reject(new TypeError("Failed to fetch"));
  expect(await code(lost)).toBeUndefined();
});
