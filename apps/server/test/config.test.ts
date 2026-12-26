import { randomBytes } from "node:crypto";
import { expect, test } from "vitest";
import { parseConfig } from "../src/config.ts";

const base = { DATABASE_URL: "postgresql://u:p@127.0.0.1:5432/matka" };
const publishable = (mode: string) =>
  `pk_${mode}_` + Buffer.from("example.clerk.accounts.dev$").toString("base64");
const auth = {
  ...base,
  CLERK_PUBLISHABLE_KEY: publishable("test"),
  CLERK_SECRET_KEY: "sk_test_value",
  MATKA_DEVICE_CODE_PEPPER: randomBytes(32).toString("base64url"),
};
const production = {
  ...auth,
  NODE_ENV: "production",
  MATKA_WEB_ORIGIN: "https://matka.example",
};

test("authentication is off only when wholly unset outside production", () => {
  expect(parseConfig(base).data).toMatchObject({ auth: undefined, PORT: 4000 });
  const blank = Object.fromEntries(
    Object.keys(auth)
      .filter((key) => key !== "DATABASE_URL")
      .map((key) => [key, ""]),
  );
  expect(parseConfig({ ...base, ...blank }).data?.auth).toBeUndefined();
  expect(parseConfig({ ...base, NODE_ENV: "production" }).success).toBe(false);
});

test("the log level is validated and defaults to info", () => {
  expect(parseConfig(base).data?.LOG_LEVEL).toBe("info");
  expect(parseConfig({ ...base, LOG_LEVEL: "debug" }).data?.LOG_LEVEL).toBe(
    "debug",
  );
  for (const LOG_LEVEL of ["", "verbose"])
    expect(parseConfig({ ...base, LOG_LEVEL }).success).toBe(false);
});

test("a complete setup derives the issuer, origins and defaults", () => {
  const config = parseConfig({
    ...auth,
    MATKA_ALLOWED_WEB_ORIGINS: "http://127.0.0.1:3000, https://matka.example/",
  }).data?.auth;
  expect(config).toMatchObject({
    clerk: { issuer: "https://example.clerk.accounts.dev" },
    webOrigins: [
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "https://matka.example",
    ],
    device: { ttlSeconds: 600, pollIntervalSeconds: 5, tokenTtlDays: 90 },
  });
  expect(config?.device.pepper).toHaveLength(32);
  expect(config?.nativeClients).toBe(false);
  expect(parseConfig(production).success).toBe(true);
});

test("the phone app is allowed only when that is written out", () => {
  const read = (MATKA_NATIVE_CLIENTS?: string) =>
    parseConfig({ ...auth, MATKA_NATIVE_CLIENTS }).data?.auth?.nativeClients;
  expect([read(), read(""), read("false"), read("true")]).toEqual([
    ...[false, false, false, true],
  ]);
});

test.each([
  ["missing secret", { CLERK_SECRET_KEY: undefined }],
  ["missing pepper", { MATKA_DEVICE_CODE_PEPPER: "" }],
  ["short pepper", { MATKA_DEVICE_CODE_PEPPER: "c2hvcnQ" }],
  ["repeated pepper", { MATKA_DEVICE_CODE_PEPPER: "a".repeat(64) }],
  ["prose pepper", { MATKA_DEVICE_CODE_PEPPER: "replace me ".repeat(8) }],
  ["mixed Clerk modes", { CLERK_PUBLISHABLE_KEY: publishable("live") }],
  ["malformed Clerk key", { CLERK_PUBLISHABLE_KEY: "pk_test_placeholder" }],
  ["plain HTTP origin", { MATKA_WEB_ORIGIN: "http://matka.example" }],
  ["origin with a path", { MATKA_WEB_ORIGIN: "https://matka.example/app" }],
  ["wildcard origin", { MATKA_ALLOWED_WEB_ORIGINS: "*" }],
  ["unclear app setting", { MATKA_NATIVE_CLIENTS: "yes" }],
  ["zero interval", { MATKA_DEVICE_POLL_INTERVAL_SECONDS: "0" }],
])("rejects %s", (_label, patch) => {
  expect(parseConfig({ ...auth, ...patch }).success).toBe(false);
});

test("production requires an explicit HTTPS origin, even for loopback", () => {
  for (const origin of [undefined, "", "http://127.0.0.1:3000"])
    expect(
      parseConfig({ ...production, MATKA_WEB_ORIGIN: origin }).success,
    ).toBe(false);
});
