import { expect, test } from "vitest";
import {
  deviceCodeSchema,
  deviceTokenSchema,
  normalizeUserCode,
} from "@matka/protocol";
import {
  createDeviceCode,
  createDeviceToken,
  createUserCode,
  digestUserCode,
} from "../src/utils/device-secrets.ts";

test("generated secrets match the public contracts and do not repeat", () => {
  const make = (create: () => string) =>
    new Set(Array.from({ length: 200 }, create));
  const codes = make(createDeviceCode);
  const tokens = make(createDeviceToken);
  const human = make(createUserCode);
  expect([codes.size, tokens.size, human.size]).toEqual([200, 200, 200]);
  for (const code of codes) deviceCodeSchema.parse(code);
  for (const token of tokens) deviceTokenSchema.parse(token);
  for (const code of human) expect(normalizeUserCode(code)).toBe(code);
});

test("human code digests depend on the server key", () => {
  const digest = (key: number) =>
    digestUserCode("BCDFGHJK", Buffer.alloc(32, key));
  expect(digest(1)).toBe(digest(1));
  expect(digest(1)).not.toBe(digest(2));
});
