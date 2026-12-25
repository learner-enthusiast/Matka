import { AppError } from "@matka/core";
import { expect, test } from "vitest";
import { router, type HumanServices, type TrpcContext } from "../src/server.ts";

const caller = (context: Partial<TrpcContext> = {}) =>
  router.createCaller({
    requestId: "test",
    authenticate: () => Promise.resolve({ kind: "human", userId: "user" }),
    ...context,
  });
const failing = (error: unknown): HumanServices => ({
  deviceAuth: {
    lookup: () => Promise.reject(error as Error),
    decide: () => Promise.reject(error as Error),
  },
  devices: {
    list: () => Promise.reject(error as Error),
    revoke: () => Promise.reject(error as Error),
  },
  allowCodeAttempt: () => false,
});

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

test("anything unclassified is an internal error", async () => {
  for (const error of [new Error("boom"), "boom"])
    await expect(
      caller({ services: failing(error) }).devices.list(),
    ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
});
