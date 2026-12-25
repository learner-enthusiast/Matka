import { errorCode, type MatkaClient } from "@matka/trpc/client";

export type Api = Pick<
  MatkaClient,
  "deviceAuth" | "devices" | "sessions" | "interventions"
>;
export const isSignedOut = (error: unknown) =>
  errorCode(error) === "UNAUTHORIZED";

/** No answer came. Reading again is harmless and may work. */
export const isUnreached = (error: unknown) => errorCode(error) === undefined;

/** The server refused to read more for now. */
export const isLimited = (error: unknown) =>
  errorCode(error) === "TOO_MANY_REQUESTS";

export const deadline = () => ({ signal: AbortSignal.timeout(10_000) });

export function problem(error: unknown): string {
  switch (errorCode(error)) {
    case "UNAUTHORIZED":
      return "Your session has ended. Reload the page to sign in again.";
    case "TOO_MANY_REQUESTS":
      return "Too many attempts. Wait a minute, then try again.";
    case "SERVICE_UNAVAILABLE":
      return "The Matka server has no authentication configured.";
    case "NOT_FOUND":
      return "That no longer exists, or belongs to another account. Reload the page.";
    case undefined:
      return "Cannot reach the Matka server. Check that it is running, then try again.";
    default:
      return "Something went wrong. Try again.";
  }
}
