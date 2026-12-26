import { setTimeout as delay } from "node:timers/promises";
import { announce, type MatkaDatabase } from "@matka/db";
import { describeError, type Logger } from "@matka/logger";
import {
  BATCH_CHANNEL,
  COMMAND_DISPATCH_CHANNEL,
  type BatchNotice,
} from "@matka/protocol";
import {
  BatchWorkers,
  CommandProducer,
  CommandWorkers,
  type WorkerOptions,
} from "@matka/queue";
import {
  BatchService,
  CommandService,
  TerminalService,
} from "@matka/services/auth";
import { CommandRelay } from "./relay.ts";

const RETENTION_MS = 3_600_000;

/**
 * Stores queued batches and commands, and passes commands on to the machines'
 * connections. Several may run at once.
 */
export function startWorker(options: {
  db: MatkaDatabase;
  logger: Logger;
  redisUrl: string;
  /** For the connection that listens for new commands. */
  connectionString: string;
  concurrency: WorkerOptions["concurrency"] & { commands: number };
  prefix?: string;
  retentionMs?: number;
  stalledMs?: number;
  sweepMs?: number;
}) {
  const { db, logger, redisUrl: url, connectionString } = options;
  const { commands: commandConcurrency, ...concurrency } = options.concurrency;
  const queue = {
    url,
    ...(options.prefix === undefined ? {} : { prefix: options.prefix }),
  };
  const stalled =
    options.stalledMs === undefined ? {} : { stalledMs: options.stalledMs };
  const batches = new BatchService(db);
  const terminal = new TerminalService(db);
  const workers = new BatchWorkers({
    ...{ ...queue, ...stalled, concurrency },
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

  const commands = new CommandService(db);
  const producer = new CommandProducer(queue);
  const commandWorkers = new CommandWorkers({
    ...{ ...queue, ...stalled, concurrency: commandConcurrency },
    submit: (submission) => commands.submit(submission),
    // The process with the machine's connection takes it from here. If there is
    // none, the command waits in PostgreSQL and this job is done.
    async deliver(notice) {
      if (await commands.isUndelivered(notice))
        await announce(db, COMMAND_DISPATCH_CHANNEL, JSON.stringify(notice));
    },
    failed(error) {
      logger.warn("command failed", describeError(error));
    },
  });
  const relay = new CommandRelay({
    ...{ connectionString, producer, commands, logger },
    ...(options.sweepMs === undefined ? {} : { sweepMs: options.sweepMs }),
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
    async ready() {
      await Promise.all([
        ...[workers.ready(), commandWorkers.ready(), relay.ready()],
      ]);
    },
    async close(force = false) {
      stop.abort();
      await relay.close();
      await Promise.all([
        ...[workers.close(force), commandWorkers.close(force), sweeping],
      ]);
      await producer.close();
    },
  };
}
