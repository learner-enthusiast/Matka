import { createHash } from "node:crypto";
import {
  BATCH_VERSION,
  digestInput,
  type Batch,
  type BatchReply,
  type BatchStatus,
  type ContinueRunRequest,
  type ContinueRunResponse,
  type IngestRequest,
  type IngestResponse,
} from "@matka/protocol";
import { ApiError, type Api } from "../auth/api.ts";
import { deliveryDefaults } from "../logs/delivery.ts";
import type { DeviceLink } from "./connection.ts";

/** What the daemon asks of the server. All of it uses the one connection. */
export type DaemonApi = Pick<
  Api,
  "ingest" | "endRun" | "remote" | "register" | "report"
> & {
  continueRun: (
    token: string,
    body: ContinueRunRequest,
    signal: AbortSignal,
  ) => Promise<ContinueRunResponse>;
};

const sha256 = (text: string) =>
  createHash("sha256").update(text).digest("hex");
/** The same content always has the same ID, so a retry repeats it. */
const idFrom = (digest: string) =>
  [
    ...[digest.slice(0, 8), digest.slice(8, 12), "8" + digest.slice(13, 16)],
    ...["8" + digest.slice(17, 20), digest.slice(20, 32)],
  ].join("-");

const refusals = {
  conflict: "event_mismatch",
  run_closed: "run_closed",
} as const;
function outcomeOf(
  reply: Extract<BatchReply, { type: "batch_rejected" }>,
): IngestResponse {
  const { reason } = reply;
  if (reason === "unauthorized") throw new ApiError("unauthorized");
  if (reason === "gap") return { status: "gap", expectedSeq: "1" };
  if (reason === "conflict" || reason === "run_closed")
    return { status: "conflict", reason: refusals[reason] };
  throw new ApiError("unexpected", { rejected: true });
}

/**
 * Sends events and waits until PostgreSQL has them. That the server accepted
 * them is not enough. Whatever happens before that, the outbox keeps them.
 */
function deliver(
  link: DeviceLink,
  { run, events }: IngestRequest,
  body: string,
  signal: AbortSignal,
  { acceptMs, persistMs }: { acceptMs: number; persistMs: number },
): Promise<IngestResponse> {
  const last = events.at(-1);
  if (!last) throw new ApiError("unexpected", { rejected: true });
  const digest = sha256(digestInput({ kind: "events", body }));
  const head = { v: BATCH_VERSION, id: idFrom(digest), digest } as const;
  const batch: Batch = { ...head, type: "batch", kind: "events", body };
  const question: BatchStatus = {
    ...{ ...head, type: "batch_status", runId: run.id },
    last: { kind: "events", eventId: last.id },
  };
  return new Promise((resolve, reject) => {
    let timer: NodeJS.Timeout | undefined;
    let asked = false;
    const finish = (action: () => void) => {
      clearTimeout(timer);
      unlisten();
      signal.removeEventListener("abort", lost);
      action();
    };
    const fail = (error: unknown) => {
      finish(() => {
        reject(error instanceof Error ? error : new ApiError("unexpected"));
      });
    };
    const lost = () => {
      fail(new ApiError("unreachable"));
    };
    const wait = (ms: number, then: () => void) => {
      clearTimeout(timer);
      timer = setTimeout(then, ms);
    };
    const write = (message: Batch | BatchStatus) => {
      void link.send(message, "events").then((written) => {
        if (!written) lost();
      });
      // Sending it again later is always safe.
      wait(acceptMs, () => {
        fail(new ApiError("unavailable"));
      });
    };
    const unlisten = link.listen({
      change() {
        if (!link.open) lost();
      },
      reply(reply) {
        if (reply.id !== head.id || reply.digest !== digest) return;
        switch (reply.type) {
          case "batch_persisted":
            finish(() => {
              resolve({
                ...{ status: "committed", committedSeq: last.seq },
                ...{ accepted: events.length, duplicates: 0 },
              });
            });
            return;
          case "batch_accepted":
            asked = false;
            // It has them already, so asking is better than sending again.
            wait(Math.max(persistMs, reply.retryAfterMs ?? 0), () => {
              asked = true;
              write(question);
            });
            return;
          case "batch_unknown":
            if (asked) fail(new ApiError("unavailable"));
            return;
          case "batch_retry":
            fail(
              new ApiError(
                reply.reason === "rate_limited"
                  ? "rate_limited"
                  : "unavailable",
                { retryAfterMs: reply.retryAfterMs },
              ),
            );
            return;
          case "batch_rejected":
            try {
              const outcome = outcomeOf(reply);
              finish(() => {
                resolve(outcome);
              });
            } catch (error) {
              fail(error);
            }
        }
      },
    });
    signal.addEventListener("abort", lost);
    if (signal.aborted) lost();
    else write(batch);
  });
}

/** Speaks only for the account whose connection it is. */
export const linkApi =
  (link: DeviceLink, timings: { acceptMs?: number; persistMs?: number } = {}) =>
  (server: string): DaemonApi => {
    const check = (token: string) => {
      if (!link.speaksFor(server, token)) throw new ApiError("unreachable");
    };
    const { acceptMs, persistMs } = { ...deliveryDefaults, ...timings };
    return {
      async ingest(token, body, signal) {
        check(token);
        const text = JSON.stringify(body);
        return deliver(link, body, text, signal, { acceptMs, persistMs });
      },
      async endRun(token, body, signal) {
        check(token);
        return link.call("end_run", body, signal);
      },
      async continueRun(token, body, signal) {
        check(token);
        return link.call("continue_run", body, signal);
      },
      async remote(token, body, signal) {
        check(token);
        return link.call("consent", body, signal);
      },
      async register(token, body, signal) {
        check(token);
        return link.call("register", body, signal);
      },
      async report(token, body, signal) {
        check(token);
        return link.call("report", body, signal);
      },
    };
  };
