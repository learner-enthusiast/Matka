import { setTimeout as delay } from "node:timers/promises";
import { announce, type MatkaDatabase } from "@matka/db";
import { describeError, type Logger } from "@matka/logger";
import { BATCH_CHANNEL, type BatchNotice } from "@matka/protocol";
import { BatchWorkers, type WorkerOptions } from "@matka/queue";
import { BatchService, TerminalService } from "@matka/services/auth";

const RETENTION_MS = 3_600_000;

/** Stores queued batches, then says so. Several may run at once. */
export function startWorker(options: {
  db: MatkaDatabase;
  logger: Logger;
  redisUrl: string;
  concurrency: WorkerOptions["concurrency"];
  prefix?: string;
  retentionMs?: number;
  stalledMs?: number;
}) {
  const { db, logger, redisUrl: url, concurrency } = options;
  const batches = new BatchService(db);
  const terminal = new TerminalService(db);
  const workers = new BatchWorkers({
    ...{ url, concurrency },
    ...(options.prefix === undefined ? {} : { prefix: options.prefix }),
    ...(options.stalledMs === undefined
      ? {}
      : { stalledMs: options.stalledMs }),
    async process({ device, ...batch }) {
      const started = performance.now();
      const outcome = await batches.store({ kind: "device", ...device }, batch);
      logger.info("batch processed", {
        runId: batch.runId,
        outcome:
          outcome.status === "rejected" ? outcome.reason : outcome.status,
        contentLength: Buffer.byteLength(batch.body),
        durationMs: Math.round(performance.now() - started),
      });
      return outcome.status === "later" ? { status: "later" } : outcome;
    },
    // After the commit. If it is lost, the machine asks and gets the receipt.
    async finished({ device, id, digest, kind, runId }, outcome) {
      const { deviceId, userId } = device;
      const notice: BatchNotice = {
        ...{ deviceId, userId, runId, id, digest, kind },
        rejected: outcome.status === "rejected" ? outcome.reason : null,
      };
      await announce(db, BATCH_CHANNEL, JSON.stringify(notice));
    },
    failed({ runId }, error, attempt) {
      logger.warn("batch failed", { runId, attempt, ...describeError(error) });
    },
  });

  const stop = new AbortController();
  async function retention() {
    while (!stop.signal.aborted) {
      try {
        await terminal.expireDue();
      } catch (error) {
        logger.warn("sweep failed", describeError(error));
      }
      await delay(options.retentionMs ?? RETENTION_MS, undefined, {
        signal: stop.signal,
      }).catch(() => undefined);
    }
  }
  const sweeping = retention();
  return {
    ready: () => workers.ready(),
    async close(force = false) {
      stop.abort();
      await Promise.all([workers.close(force), sweeping]);
    },
  };
}
