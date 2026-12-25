import { expect, test } from "vitest";
import {
  formatUserCode,
  normalizeUserCode,
  parseTrustedOrigin,
  pollResponseSchema,
  startRequestSchema,
} from "../src/index.ts";

test("human codes tolerate case, spaces and grouping but not ambiguity", () => {
  expect(normalizeUserCode(" bcdf-ghjk ")).toBe("BCDFGHJK");
  expect(formatUserCode("BCDFGHJK")).toBe("BCDF-GHJK");
  for (const bad of ["BCDF-GHJ", "BCDF-GHJ0", "BCDF-GHJA", "", "B".repeat(99)])
    expect(normalizeUserCode(bad)).toBeUndefined();
});

test("start requests are bounded and reject disguised labels or extra fields", () => {
  const valid = {
    machineId: "6b0c4a52-7a5d-4b0e-9c62-0e8a6f0f5b11",
    machineName: "workstation",
    os: "Linux",
    cliVersion: "0.1.0",
  };
  expect(startRequestSchema.safeParse(valid).success).toBe(true);
  for (const patch of [
    { machineName: "safe\u202Eevil" },
    { machineName: "a\u001b[2J" },
    { machineName: "x".repeat(101) },
    { machineName: "  " },
    { machineId: "not-a-uuid" },
    { userId: "someone-else" },
  ])
    expect(startRequestSchema.safeParse({ ...valid, ...patch }).success).toBe(
      false,
    );
});

test("only success carries a token", () => {
  expect(pollResponseSchema.parse({ status: "denied", token: "x" })).toEqual({
    status: "denied",
  });
  expect(pollResponseSchema.safeParse({ status: "success" }).success).toBe(
    false,
  );
});

test("trusted origins require HTTPS away from loopback", () => {
  expect(parseTrustedOrigin("https://Matka.example/")).toBe(
    "https://matka.example",
  );
  expect(parseTrustedOrigin("http://127.0.0.1:4000")).toBe(
    "http://127.0.0.1:4000",
  );
  expect(parseTrustedOrigin("http://[::1]:4000")).toBe("http://[::1]:4000");
  expect(
    parseTrustedOrigin("http://127.0.0.1:4000", { allowLoopbackHttp: false }),
  ).toBeUndefined();
  for (const bad of [
    "http://matka.example",
    "http://127.0.0.1.evil.example",
    "https://user:pw@matka.example",
    "https://matka.example/path",
    "https://matka.example/?q=1",
    "https://matka.example/#x",
    "ftp://127.0.0.1",
    "javascript:alert(1)",
    "nope",
  ])
    expect(parseTrustedOrigin(bad)).toBeUndefined();
});
