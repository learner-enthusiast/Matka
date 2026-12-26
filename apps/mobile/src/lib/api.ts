import type { Advice } from "@matka/client";

export const advice: Advice = {
  signedOut: "Sign out in Account, then sign in again.",
  missing: "Go back and refresh the list.",
  unreached: "Check your connection, then try again.",
};

/**
 * Clerk keeps trying without a connection. A request would then wait far past
 * its own deadline, because it needs the token first.
 */
export function within<T>(ms: number, work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("Timed out"));
    }, ms);
    work.then(resolve, reject).finally(() => {
      clearTimeout(timer);
    });
  });
}
export const TOKEN_MS = 8_000;

/** Tokens go to the Matka server only, never on to where it might redirect. */
export const strictFetch = (
  input: string | URL | Request,
  init: object = {},
): Promise<Response> =>
  fetch(input, { ...init, redirect: "error", credentials: "omit" });
