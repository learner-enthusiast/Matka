import { createHash } from "node:crypto";
import { AppError } from "@matka/core";
import {
  models,
  type DatabaseExecutor,
  type MatkaDatabase,
  type SessionRow,
} from "@matka/db";
import {
  afterRecord,
  digestInput,
  ingestRequestSchema,
  terminalBodySchema,
  type Batch,
  type BatchKind,
  type BatchRejection,
  type BatchStatus,
  type IngestRequest,
  type TerminalBody,
} from "@matka/protocol";
import { z } from "zod";
import { IngestionService } from "./ingestion.service.ts";
import type { DevicePrincipal } from "./principal.ts";
import { lockAccess } from "./utils/device-access.ts";
import { publish, Signals } from "./utils/signals.ts";

export type BatchOutcome =
  | { status: "persisted" }
  /** Sending the same batch again cannot help. */
  | { status: "rejected"; reason: BatchRejection }
  /** Its run has not arrived yet, which happens on another way. */
  | { status: "later"; reason: "unknown_run" };
export type ReadBatch =
  | { kind: "events"; runId: string; body: IngestRequest }
  | { kind: "terminal"; runId: string; body: TerminalBody };
type Content = Pick<Batch, "id" | "digest" | "kind" | "body">;

const rejected = (reason: BatchRejection): BatchOutcome => ({
  ...{ status: "rejected", reason },
});
/** The person took back their consent, whatever was still under way. */
const withdrawn = ["untracked", "unshared"];

export const batchDigest = (batch: { kind: BatchKind; body: string }) =>
  createHash("sha256").update(digestInput(batch)).digest("hex");

/** Undefined when it is not what it claims to be. */
export function readBatch({ kind, body }: Content): ReadBatch | undefined {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return undefined;
  }
  if (kind === "terminal") {
    const { data } = terminalBodySchema.safeParse(json);
    return data && { kind, runId: data.runId, body: data };
  }
  const { data } = ingestRequestSchema.safeParse(json);
  return data && { kind, runId: data.run.id, body: data };
}

/**
 * The entry's ID. It depends on the device, so nobody can take or find the ID
 * of someone else's batch.
 */
function entryId(deviceId: string, batchId: string) {
  const hex = createHash("sha256")
    .update(`${deviceId}/${batchId}`)
    .digest("hex");
  const variant = "89ab"[parseInt(hex.charAt(16), 16) % 4] ?? "8";
  return [
    ...[hex.slice(0, 8), hex.slice(8, 12), "8" + hex.slice(13, 16)],
    ...[variant + hex.slice(17, 20), hex.slice(20, 32)],
  ].join("-");
}

/** What a stored entry says about its batch. The text is read elsewhere. */
export const terminalEntrySchema = z.object({
  batchId: z.uuid(),
  digest: z.string(),
  streamId: z.uuid(),
  generation: z.int(),
  first: z.int(),
  last: z.int(),
  /** Where the next record of the stream begins. */
  nextOffset: z.int(),
  /** The program ended with this batch. */
  ended: z.boolean(),
  removed: z.boolean().default(false),
  records: z.array(z.unknown()),
});
export const readEntry = (content: { blocks: { data?: unknown }[] }) =>
  terminalEntrySchema.parse(content.blocks[0]?.data);

/**
 * Stores batches that a machine keeps until it is told that they are stored.
 * The gateway asks before it queues one, and the worker decides again.
 */
export class BatchService {
  private readonly db: MatkaDatabase;
  private readonly events: IngestionService;
  private readonly signals: Signals;
  constructor(db: MatkaDatabase, signals = new Signals()) {
    this.db = db;
    this.signals = signals;
    this.events = new IngestionService(db, signals);
  }

  /** A quick look, so that hopeless batches never use the queue. */
  async admit(
    principal: DevicePrincipal,
    batch: ReadBatch,
  ): Promise<BatchOutcome | undefined> {
    if (!(await models.isCredentialActive(this.db, principal)))
      return rejected("unauthorized");
    if (batch.kind === "events") return undefined;
    const { terminalOutput } = await models.getLogSettings(
      this.db,
      principal.userId,
    );
    if (!terminalOutput) return rejected("not_allowed");
    // The machine asks again sooner than a queued job would be tried again.
    const { deviceId } = principal;
    return (await models.hasRun(this.db, { deviceId, runId: batch.runId }))
      ? undefined
      : { status: "later", reason: "unknown_run" };
  }

  /** `persisted` is returned only after PostgreSQL has committed. */
  async store(
    principal: DevicePrincipal,
    content: Content,
  ): Promise<BatchOutcome> {
    if (batchDigest(content) !== content.digest)
      return rejected("digest_mismatch");
    const batch = readBatch(content);
    if (!batch) return rejected("invalid");
    try {
      if (batch.kind === "terminal")
        return await publish(this.db, this.signals, async (tx, tell) => {
          await lockAccess(tx, principal);
          const { runId: sessionId } = batch;
          const outcome = await this.storeTerminal(
            ...([tx, principal, content, batch.body] as const),
          );
          // A repeated batch may tell it once more, which does no harm.
          if (outcome.status === "persisted")
            tell({ to: "terminal", sessionId, what: "stored" });
          return outcome;
        });
      const result = await this.events.ingest(principal, batch.body);
      if (result.status === "committed") return { status: "persisted" };
      if (result.status === "gap") return rejected("gap");
      return rejected(
        result.reason === "run_closed" ? "run_closed" : "conflict",
      );
    } catch (error) {
      if (error instanceof AppError && error.code === "UNAUTHENTICATED")
        return rejected("unauthorized");
      throw error;
    }
  }

  private async storeTerminal(
    tx: DatabaseExecutor,
    { deviceId, userId }: DevicePrincipal,
    { id: batchId, digest }: Content,
    { runId, stream, records }: TerminalBody,
  ): Promise<BatchOutcome> {
    const id = entryId(deviceId, batchId);
    const known = await models.findDeviceEntry(tx, { deviceId, id });
    if (known)
      return readEntry(known.content).digest === digest
        ? { status: "persisted" }
        : rejected("conflict");
    // Locked, so that two batches of a run cannot both be the next one.
    const run = await models.lockRun(tx, { deviceId, runId });
    if (!run) return { status: "later", reason: "unknown_run" };
    const { terminalOutput } = await models.getLogSettings(tx, userId);
    if (!terminalOutput || isWithdrawn(run)) return rejected("not_allowed");
    // Going on with a run does not bring back what was withdrawn before.
    const again = await models.lastResumption(tx, runId, [...withdrawn]);
    if (again && again > new Date(stream.startedAt))
      return rejected("not_allowed");

    const [first, last] = [records[0], records.at(-1)];
    if (!first || !last) return rejected("invalid");
    const entry = await models.lastTerminalEntry(tx, runId, stream.id);
    const before = entry && readEntry(entry.content);
    const next = before
      ? { seq: before.last + 1, offset: before.nextOffset }
      : { seq: 1, offset: 0 };
    if (last.seq < next.seq)
      // Stored once and deleted since, or an attempt to replace something.
      return (await models.hasTerminalFrom(tx, runId, stream.id, first.seq))
        ? rejected("conflict")
        : { status: "persisted" };
    if (before?.ended) return rejected("run_closed");
    if (first.seq > next.seq) return rejected("gap");
    if (
      first.seq !== next.seq ||
      first.offset !== next.offset ||
      (before && before.generation !== stream.generation)
    )
      return rejected("conflict");
    await models.insertTerminalEntry(tx, {
      ...{ id, sessionId: runId, streamId: stream.id, last: last.seq },
      createdAt: new Date(first.at),
      data: {
        ...{ batchId, digest, streamId: stream.id },
        ...{ generation: stream.generation, first: first.seq, last: last.seq },
        ...{ nextOffset: afterRecord(last).offset, ended: last.kind === "end" },
        records,
      } satisfies z.input<typeof terminalEntrySchema>,
    });
    return { status: "persisted" };
  }

  /** Reads the receipt, which survives the queue and every restart. */
  async isStored(
    principal: DevicePrincipal,
    { id, digest, runId, last }: BatchStatus,
  ): Promise<boolean> {
    const { deviceId } = principal;
    if (!(await models.isCredentialActive(this.db, principal))) return false;
    if (last.kind === "events")
      return models.hasDeviceEvent(this.db, {
        ...{ deviceId, runId, eventId: last.eventId },
      });
    const entry = await models.findDeviceEntry(this.db, {
      ...{ deviceId, id: entryId(deviceId, id) },
    });
    return entry !== undefined && readEntry(entry.content).digest === digest;
  }
}
const isWithdrawn = ({ trackingEndedAt, endReason }: SessionRow) =>
  trackingEndedAt !== null && withdrawn.includes(endReason ?? "");
