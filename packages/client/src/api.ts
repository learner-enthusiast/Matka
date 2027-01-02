import { errorCode, type MatkaClient } from "@matka/trpc/client";

export type Api = Pick<
  MatkaClient,
  | "deviceAuth"
  | "devices"
  | "sessions"
  | "interventions"
  | "connections"
  | "messages"
  | "launches"
>;
export const isSignedOut = (error: unknown) =>
  errorCode(error) === "UNAUTHORIZED";

const isOutage = (error: unknown) =>
  errorCode(error) === "SERVICE_UNAVAILABLE" &&
  error instanceof Error &&
  error.message === "Temporarily unavailable";

/** No answer came. Reading again is harmless and may work. */
export const isUnreached = (error: unknown) =>
  errorCode(error) === undefined || isOutage(error);

/** The server refused to read more for now. */
export const isLimited = (error: unknown) =>
  errorCode(error) === "TOO_MANY_REQUESTS";

export const deadline = (ms = 10_000) => ({ signal: AbortSignal.timeout(ms) });
/** For what the sign-in provider also has to do, after the database. */
export const PROVIDER_MS = 40_000;

/** What to do about a failure depends on where it is shown. */
export type Advice = { signedOut: string; missing: string; unreached: string };
const page: Advice = {
  signedOut: "Reload the page to sign in again.",
  missing: "Reload the page.",
  unreached: "Check that it is running, then try again.",
};

export function problem(error: unknown, advice: Advice = page): string {
  switch (errorCode(error)) {
    case "UNAUTHORIZED":
      return `Your session has ended. ${advice.signedOut}`;
    case "TOO_MANY_REQUESTS":
      return "Too many attempts. Wait a minute, then try again.";
    case "SERVICE_UNAVAILABLE":
      return isOutage(error)
        ? "The Matka server is not available for a moment. Try again soon."
        : "The Matka server has no authentication configured.";
    case "NOT_FOUND":
      return `That no longer exists, or belongs to another account. ${advice.missing}`;
    case undefined:
      return `Cannot reach the Matka server. ${advice.unreached}`;
    default:
      return "Something went wrong. Try again.";
  }
}

/** For changes that the server refuses with a reason a person can act on. */
export function refusal(error: unknown): string {
  const code = errorCode(error);
  return error instanceof Error &&
    !isOutage(error) &&
    (code === "CONFLICT" || code === "SERVICE_UNAVAILABLE")
    ? `${error.message}.`
    : problem(error);
}
