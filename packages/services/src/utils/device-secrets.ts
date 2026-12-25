import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import { USER_CODE_ALPHABET, USER_CODE_LENGTH } from "@matka/protocol";

const secret = (prefix: string) =>
  prefix + randomBytes(32).toString("base64url");
export const createDeviceCode = () => secret("matka_dc_");
export const createDeviceToken = () => secret("matka_dev_");

export function createUserCode(): string {
  return Array.from({ length: USER_CODE_LENGTH }, () =>
    USER_CODE_ALPHABET.charAt(randomInt(USER_CODE_ALPHABET.length)),
  ).join("");
}

/** Unkeyed SHA-256 is sufficient only for our 256-bit random secrets. */
export const digestSecret = (value: string) =>
  createHash("sha256").update(value).digest("hex");

/** Human codes have low entropy, so an offline guess must also need the key. */
export const digestUserCode = (code: string, pepper: Buffer) =>
  createHmac("sha256", pepper).update(code).digest("hex");
