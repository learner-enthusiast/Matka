import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { connect, createServer, type AddressInfo, type Socket } from "node:net";
import { listenDatabase, type DatabaseHandle } from "@matka/db";
import {
  afterRecord,
  BATCH_CHANNEL,
  type Batch,
  type BatchKind,
  type BatchReply,
  type BatchRequest,
  type BatchStatus,
  type TerminalBody,
  type TerminalRecord,
} from "@matka/protocol";
import { BatchProducer, type QueueOptions } from "@matka/queue";
import { BatchService, type DevicePrincipal } from "@matka/services/auth";
import {
  BatchIngress,
  type ingressDefaults,
} from "../../src/realtime/batch-ingress.ts";
import { captureLogs } from "./logs.ts";

const { startWorker } = (await import(
  new URL("../../../worker/dist/worker.js", import.meta.url).href
)) as typeof import("../../../worker/src/worker.ts");

export const redisUrl = process.env["MATKA_TEST_REDIS_URL"];

/** A connection that can be cut, to stand in for an outage. */
export async function cuttable(target: string) {
  const to = new URL(target);
  const sockets = new Set<Socket>();
  let up = true;
  const server = createServer((socket) => {
    socket.on("error", () => undefined);
    if (!up) {
      socket.destroy();
      return;
    }
    const other = connect(Number(to.port), to.hostname);
    other.on("error", () => socket.destroy());
    for (const one of [socket, other]) {
      sockets.add(one);
      one.on("close", () => {
        sockets.delete(one);
        socket.destroy();
        other.destroy();
      });
    }
    socket.pipe(other).pipe(socket);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = new URL(target);
  url.port = String((server.address() as AddressInfo).port);
  const cut = () => {
    up = false;
    for (const socket of sockets) socket.destroy();
  };
  return {
    url: url.toString(),
    cut,
    restore: () => {
      up = true;
    },
    close: () => {
      cut();
      server.close();
    },
  };
}

export const batchOf = (kind: BatchKind, content: unknown): Batch => {
  const body = JSON.stringify(content);
  const digest = createHash("sha256").update(`${kind}\n${body}`).digest("hex");
  return { type: "batch", v: 1, id: randomUUID(), kind, digest, body };
};

type Part = { text: string } | { end: true } | { gap: number };
/** Builds batches of one stream in order, like a machine does. */
export function terminalStream(runId: string, generation = 1) {
  const stream = {
    ...{ id: randomUUID(), generation },
    startedAt: "2026-01-01T00:00:00.000Z",
  };
  let next = { seq: 1, offset: 0 };
  const content = (...parts: Part[]): TerminalBody => ({
    ...{ v: 1, runId, stream },
    records: parts.map((part) => {
      const place = { ...next, at: "2026-01-01T00:00:01.000Z" };
      const record: TerminalRecord =
        "text" in part
          ? { ...place, kind: "output", text: part.text }
          : "end" in part
            ? { ...place, kind: "end" }
            : { ...place, kind: "gap", reason: "paused", bytes: part.gap };
      next = afterRecord(record);
      return record;
    }),
  });
  const status = (batch: Batch): BatchStatus => ({
    ...{ type: "batch_status", v: 1, id: batch.id, digest: batch.digest },
    runId,
    last: { kind: "terminal", streamId: stream.id, seq: next.seq - 1 },
  });
  return {
    ...{ stream, content, status },
    batch: (...parts: Part[]) => batchOf("terminal", content(...parts)),
  };
}

/** The gateway side and workers, with queues that nobody else uses. */
export function batchWorld(options: {
  database: DatabaseHandle;
  connectionString: string;
  queue?: Partial<QueueOptions>;
  ingress?: Partial<typeof ingressDefaults>;
  /** How the workers and producers reach Redis, if not directly. */
  redis?: string;
}) {
  const url = options.redis ?? redisUrl ?? "";
  const prefix = `test-${randomUUID().slice(0, 8)}`;
  const { database } = options;
  const logs = captureLogs();
  const producer = new BatchProducer({ url, prefix, ...options.queue });
  const ingress = new BatchIngress({
    ...{ producer, batches: new BatchService(database.db) },
    options: { busyMs: 50, ...options.ingress },
  });
  const listener = listenDatabase({
    ...{ connectionString: options.connectionString, channel: BATCH_CHANNEL },
    onMessage: (payload) => ingress.notice(payload),
  });
  const workers = new Set<ReturnType<typeof startWorker>>();
  return {
    ...{ producer, ingress, prefix, logs, listening: listener.ready },
    async worker(db = database.db, stalledMs?: number) {
      const worker = startWorker({
        ...{ db, logger: logs.logger, redisUrl: url, prefix },
        connectionString: options.connectionString,
        concurrency: { commands: 2, critical: 2, events: 3, terminal: 5 },
        ...(stalledMs === undefined ? {} : { stalledMs }),
      });
      workers.add(worker);
      await worker.ready();
      return worker;
    },
    /** One machine's connection, with everything it was told. */
    connect(principal: DevicePrincipal) {
      const replies: BatchReply[] = [];
      const connection = ingress.connect(principal, (reply) => {
        replies.push(reply);
      });
      const about = (id: string) =>
        replies
          .filter((reply) => reply.id === id)
          .map((reply) =>
            "reason" in reply ? `${reply.type}:${reply.reason}` : reply.type,
          );
      return {
        ...{ replies, about, close: connection.close },
        async say(message: BatchRequest) {
          const before = about(message.id).length;
          if (!(await connection.receive(message))) return undefined;
          return about(message.id)[before];
        },
        receive: connection.receive,
      };
    },
    async close() {
      await Promise.all([...workers].map((worker) => worker.close(true)));
      await Promise.all([producer.close(), listener.close()]);
    },
  };
}
