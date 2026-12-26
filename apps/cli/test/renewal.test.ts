import { expect, test, vi } from "vitest";
import { ApiError } from "../src/auth/api.ts";
import { Renewal } from "../src/auth/renewal.ts";
import type { Credentials } from "../src/auth/store.ts";
import { accountKey } from "../src/sync/account.ts";

const DAY = 86_400_000;
const inDays = (days: number) =>
  new Date(Date.now() + days * DAY).toISOString();
const paired = (days: number): Credentials => ({
  version: 1,
  server: "https://matka.test",
  webOrigin: "https://matka.test",
  token: "matka_dev_" + "a".repeat(43),
  deviceId: "11111111-1111-4111-8111-111111111111",
  expiresAt: inDays(days),
});

function setup(first: Credentials | undefined) {
  const state = { stored: first };
  const renew = vi.fn(() =>
    Promise.resolve({ status: "renewed" as const, expiresAt: inDays(90) }),
  );
  const renewed = vi.fn();
  const renewal = new Renewal({
    store: {
      readCredentials: () => Promise.resolve(state.stored),
      saveCredentials: (next) => {
        state.stored = next;
        return Promise.resolve();
      },
    },
    api: () => ({ renew }),
    renewed,
  });
  return { state, renew, renewed, renewal };
}

test("asks only in the last month, and never without a pairing", async () => {
  for (const first of [undefined, paired(31)]) {
    const { renewal, renew } = setup(first);
    await renewal.check();
    expect(renew).not.toHaveBeenCalled();
  }
});

test("keeps the pairing's identity over any number of renewals", async () => {
  const first = paired(5);
  const { state, renewal, renewed } = setup(first);
  await Promise.all([renewal.check(), renewal.check()]);
  expect(renewed).toHaveBeenCalledTimes(1);
  const { stored: second } = state;
  expect(second?.token).not.toBe(first.token);
  expect(second && accountKey(second)).toBe(accountKey(first));
  if (second) state.stored = { ...second, expiresAt: inDays(5) };
  await renewal.check();
  expect(state.stored?.token).not.toBe(second?.token);
  expect(state.stored && accountKey(state.stored)).toBe(accountKey(first));
});

test("an uncertain attempt is repeated with the same secret", async () => {
  const { state, renewal, renew } = setup(paired(5));
  renew.mockRejectedValueOnce(new ApiError("unreachable"));
  await renewal.check();
  const planned = state.stored?.next;
  expect(planned).toMatch(/^matka_dev_[\w-]{43}$/u);
  expect(state.stored?.token).toBe(paired(5).token);
  await renewal.check();
  expect(state.stored?.token).toBe(planned);
  expect(state.stored?.next).toBeUndefined();
  expect(renew.mock.calls[0]).toEqual(renew.mock.calls[1]);
  // The server learns a digest, not the secret.
  expect(JSON.stringify(renew.mock.calls)).not.toContain(planned);
});

test("a refused secret is given up, and other failures change nothing", async () => {
  const { state, renewal, renew } = setup(paired(5));
  renew.mockRejectedValueOnce(new ApiError("unexpected", { rejected: true }));
  await renewal.check();
  expect(state.stored?.next).toBeUndefined();
  for (const failure of [
    "unauthorized",
    "unexpected",
    "unavailable",
  ] as const) {
    renew.mockRejectedValueOnce(new ApiError(failure));
    await renewal.check();
    expect(state.stored?.token).toBe(paired(5).token);
  }
});

test("never brings back a pairing that was ended meanwhile", async () => {
  const { state, renewal, renew, renewed } = setup(paired(5));
  renew.mockImplementationOnce(() => {
    state.stored = undefined;
    return Promise.resolve({ status: "renewed", expiresAt: inDays(90) });
  });
  await renewal.check();
  expect(state.stored).toBeUndefined();
  expect(renewed).not.toHaveBeenCalled();
});
