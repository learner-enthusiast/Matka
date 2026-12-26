import { generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { expect, test } from "vitest";
import { createClerkVerifier } from "../src/clerk.ts";

// Exercises the official SDK offline with locally signed tokens. This covers
// our verifier settings. It is not evidence of a real Clerk sign-in.
const instance = generateKeyPairSync("rsa", { modulusLength: 2048 });
const other = generateKeyPairSync("rsa", { modulusLength: 2048 });
const issuer = "https://example.clerk.accounts.dev";
const settings = {
  webOrigins: ["https://matka.example"],
  clerk: {
    publishableKey: "pk_test_ZXhhbXBsZS5jbGVyay5hY2NvdW50cy5kZXYk",
    secretKey: "sk_test_unused",
    jwtKey: instance.publicKey
      .export({ type: "spki", format: "pem" })
      .toString(),
    issuer,
  },
};
const verifier = createClerkVerifier(settings);
/** With the phone app allowed. */
const withApp = createClerkVerifier({ ...settings, nativeClients: true });
// Clerk labels each JWT it issues with a category header.
const SESSION_CATEGORY = "cl_B7d4PD111AAA";
const TEMPLATE_CATEGORY = "cl_B7d4PD222AAA";
const encode = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");
const now = () => Math.floor(Date.now() / 1000);

function token(
  claims: Record<string, unknown> = {},
  key: KeyObject = instance.privateKey,
  header: Record<string, unknown> = {},
) {
  const payload = {
    sub: "user_alice",
    sid: "sess_1",
    iss: issuer,
    azp: "https://matka.example",
    iat: now() - 10,
    nbf: now() - 10,
    exp: now() + 60,
    v: 2,
    ...claims,
  };
  const body =
    encode({
      alg: "RS256",
      typ: "JWT",
      kid: "ins_1",
      cat: SESSION_CATEGORY,
      ...header,
    }) +
    "." +
    encode(payload);
  return (
    body +
    "." +
    sign("RSA-SHA256", Buffer.from(body), key).toString("base64url")
  );
}

test("accepts a correctly signed session token", async () => {
  expect(await verifier.verify(token())).toBe("user_alice");
});

test("accepts the phone app's token only when it is allowed", async () => {
  // As issued by a real instance to @clerk/expo: there is no azp claim.
  const app = () => token({ azp: undefined });
  expect(await verifier.verify(app())).toBeUndefined();
  expect(await withApp.verify(app())).toBe("user_alice");
  expect(await withApp.verify(token())).toBe("user_alice");
});

test.each([
  ["with an unlisted origin", { azp: "https://evil.example" }],
  ["with an empty origin", { azp: "" }],
  ["with a null origin", { azp: null }],
  ["that expired", { azp: undefined, exp: now() - 60, iat: now() - 120 }],
  [
    "of another instance",
    { azp: undefined, iss: "https://other.clerk.accounts.dev" },
  ],
])("allowing the app does not admit a token %s", async (_label, claims) => {
  expect(await withApp.verify(token(claims))).toBeUndefined();
});

test("allowing the app still needs the right key and kind of token", async () => {
  const app = { azp: undefined };
  expect(await withApp.verify(token(app, other.privateKey))).toBeUndefined();
  expect(
    await withApp.verify(
      token(app, instance.privateKey, { cat: TEMPLATE_CATEGORY }),
    ),
  ).toBeUndefined();
});

test.each([
  ["expired", () => token({ exp: now() - 60, iat: now() - 120 })],
  ["not yet valid", () => token({ nbf: now() + 600 })],
  ["signed by another instance", () => token({}, other.privateKey)],
  [
    "issued by another instance",
    () => token({ iss: "https://other.clerk.accounts.dev" }),
  ],
  [
    "issued to an unlisted origin",
    () => token({ azp: "https://evil.example" }),
  ],
  ["unsigned", () => token({}, instance.privateKey, { alg: "none" })],
  [
    "tampered with",
    () => {
      const [head, , signature] = token().split(".");
      const forged = encode({ sub: "user_mallory", iss: issuer });
      return [head, forged, signature].join(".");
    },
  ],
  [
    "a custom JWT template",
    () => token({}, instance.privateKey, { cat: TEMPLATE_CATEGORY }),
  ],
  ["an OAuth token", () => "oat_" + "a".repeat(32)],
  ["an API key", () => "ak_" + "a".repeat(32)],
  ["a machine token", () => "mt_" + "a".repeat(32)],
  ["a Matka device token", () => "matka_dev_" + "a".repeat(43)],
  ["garbage", () => "nonsense"],
])("rejects a token that is %s", async (_label, create) => {
  expect(await verifier.verify(create())).toBeUndefined();
});
