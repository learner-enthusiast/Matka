import { createHash } from "node:crypto";
import { AppError } from "@matka/core";
import {
  models,
  type DatabaseExecutor,
  type MatkaDatabase,
  type MessageDetails,
  type Reader,
} from "@matka/db";
import {
  MAX_QUEUED_MESSAGES,
  MAX_RECEIVED_MESSAGES,
  type MessageView,
  type ReceivedMessages,
  type SendMessageInput,
} from "@matka/protocol";
import type { ConnectionPrincipal, DevicePrincipal } from "./principal.ts";
import { decodePosition, encodePosition, paginate } from "./utils/cursor.ts";
import { publish, sessionChange, Signals } from "./utils/signals.ts";

function toView({
  message,
  connectionName,
  overdue,
}: MessageDetails): MessageView {
  const status =
    message.status === "queued" && overdue ? "expired" : message.status;
  return {
    id: message.id,
    sessionId: message.sessionId,
    from: { connectionId: message.connectionId, name: connectionName },
    text: message.body,
    status,
    createdAt: message.createdAt.toISOString(),
    expiresAt: message.expiresAt.toISOString(),
    retrievedAt: message.retrievedAt?.toISOString() ?? null,
  };
}
/** Of everything that makes two messages the same. */
const digest = (sessionId: string, text: string) =>
  createHash("sha256")
    .update(JSON.stringify([sessionId, text]))
    .digest("hex");

/**
 * A mailbox for each run whose owner allows messages. A message waits until
 * the session's side fetches it. Nothing here types into an agent, wakes one
 * or keeps a message for when its session is resumed. Locks are taken in the order
 * connection, device, session, message.
 */
export class MessageService {
  private readonly db: MatkaDatabase;
  private readonly signals: Signals;
  constructor(db: MatkaDatabase, signals = new Signals()) {
    this.db = db;
    this.signals = signals;
  }
  // For people

  async setConsent(
    userId: string,
    { sessionId, enabled }: { sessionId: string; enabled: boolean },
  ) {
    await publish(this.db, this.signals, async (tx, tell) => {
      const run = await this.lockRun(tx, userId, sessionId);
      if (enabled && !run.open)
        throw new AppError("CONFLICT", {
          publicMessage: "This session has ended",
        });
      await models.setMessageConsent(tx, { userId, sessionId }, enabled);
      if (!enabled) await models.cancelMessages(tx, { runId: sessionId });
      // Only the person's own pages hear it, never a machine.
      tell(sessionChange(userId, sessionId));
    });
    return { sessionId, enabled };
  }
  async consent(reader: Reader, sessionId: string) {
    if (!(await models.getOwnedSession(this.db, reader, sessionId)))
      throw new AppError("NOT_FOUND");
    return {
      sessionId,
      enabled: await models.acceptsMessages(this.db, sessionId),
    };
  }

  /** Reading here changes nothing, so it is not a delivery. */
  async list(
    reader: Reader,
    input: { sessionId: string; cursor?: string | undefined; limit: number },
  ) {
    const { sessionId, cursor, limit } = input;
    const after = decodePosition(cursor);
    if (!(await models.getOwnedSession(this.db, reader, sessionId)))
      throw new AppError("NOT_FOUND");
    const rows = await models.listMessages(this.db, reader, sessionId, {
      after,
      limit: limit + 1,
    });
    return paginate(rows, limit, toView, (row) =>
      encodePosition({ at: row.position, id: row.message.id }),
    );
  }
  async get(reader: Reader, id: string): Promise<MessageView> {
    const row = await models.getMessage(this.db, reader, id);
    if (!row) throw new AppError("NOT_FOUND");
    return toView(row);
  }

  // For connections

  async send(
    by: ConnectionPrincipal,
    input: SendMessageInput,
  ): Promise<{ status: "stored" | "repeated"; message: MessageView }> {
    const { sessionId, text, idempotencyKey, ttlSeconds } = input;
    const { connectionId, userId } = by;
    const bodyDigest = digest(sessionId, text);
    const { status, id } = await publish(
      this.db,
      this.signals,
      async (tx, tell) => {
        const grant = await models.lockActiveConnection(tx, by);
        if (!grant) throw new AppError("UNAUTHENTICATED");
        if (!grant.scopes.includes("matka:messages:write"))
          throw new AppError("FORBIDDEN");
        const run = await this.lockRun(tx, by, sessionId);
        const known = await models.findMessageByKey(
          tx,
          connectionId,
          idempotencyKey,
        );
        if (known) {
          if (known.bodyDigest !== bodyDigest)
            throw new AppError("CONFLICT", {
              publicMessage: "This idempotency key belongs to another message",
            });
          return { status: "repeated" as const, id: known.id };
        }
        if (!run.open || !(await models.acceptsMessages(tx, sessionId)))
          throw new AppError("CONFLICT", {
            publicMessage:
              "The mailbox of this session is closed. An instruction for its agent goes through send_prompt, if you have that",
          });
        if (
          (await models.countQueuedMessages(tx, sessionId)) >=
          MAX_QUEUED_MESSAGES
        )
          throw new AppError("CONFLICT", {
            publicMessage: "This session's mailbox is full",
          });
        const id = await models.insertMessage(tx, {
          ...{ connectionId, userId, sessionId, idempotencyKey },
          ...{ body: text, bodyDigest, ttlSeconds },
        });
        await models.insertMcpAudit(tx, {
          ...{ connectionId, userId, sessionId, messageId: id },
          ...{ action: "send", outcome: "stored", requestId: by.requestId },
        });
        tell(sessionChange(userId, sessionId));
        return { status: "stored" as const, id };
      },
    );
    return { status, message: await this.get(by, id) };
  }

  /** Gives out what waits, once. The caller may be any reader of this run. */
  receive(by: ConnectionPrincipal, sessionId: string) {
    return publish(this.db, this.signals, async (tx, tell) => {
      const grant = await models.lockActiveConnection(tx, by);
      if (!grant?.scopes.includes("matka:messages:read"))
        throw new AppError(grant ? "FORBIDDEN" : "UNAUTHENTICATED");
      const run = await this.lockRun(tx, by, sessionId);
      const received = await this.take(tx, sessionId, run.open, by);
      if (received.messages.length) {
        await models.insertMcpAudit(tx, {
          ...{ connectionId: by.connectionId, userId: by.userId, sessionId },
          ...{ action: "receive", outcome: "retrieved" },
          requestId: by.requestId,
        });
        tell(sessionChange(by.userId, sessionId));
      }
      return received;
    });
  }

  // For machines

  /** The machine itself fetches the messages of one of its runs. */
  receiveOnDevice(principal: DevicePrincipal, runId: string) {
    const { deviceId } = principal;
    return publish(this.db, this.signals, async (tx, tell) => {
      await models.lockDeviceForIngestion(tx, principal);
      if (!(await models.isCredentialActive(tx, principal)))
        throw new AppError("UNAUTHENTICATED");
      const run = await models.lockRun(tx, { deviceId, runId });
      if (!run) throw new AppError("NOT_FOUND");
      const received = await this.take(tx, runId, isOpen(run));
      if (received.messages.length)
        tell(sessionChange(principal.userId, runId));
      return received;
    });
  }

  /** Runs regularly. Expiry already counts before this records it. */
  expireDue(limit = 200): Promise<number> {
    return models.expireMessages(this.db, limit);
  }

  private async take(
    tx: DatabaseExecutor,
    runId: string,
    open: boolean,
    by?: ConnectionPrincipal,
  ): Promise<ReceivedMessages> {
    // Consent is checked now, not when the message was written.
    if (!open || !(await models.acceptsMessages(tx, runId)))
      return { messages: [], more: false };
    const rows = await models.takeMessages(tx, runId, {
      limit: MAX_RECEIVED_MESSAGES,
      notFrom: by?.connectionId,
    });
    return {
      messages: rows.map(toView),
      // Perhaps none, which the next call finds out.
      more: rows.length === MAX_RECEIVED_MESSAGES,
    };
  }

  private async lockRun(
    tx: DatabaseExecutor,
    reader: Reader,
    sessionId: string,
  ) {
    const found = await models.getOwnedSession(tx, reader, sessionId);
    if (!found) throw new AppError("NOT_FOUND");
    const { deviceId } = found.session;
    const userId = typeof reader === "string" ? reader : reader.userId;
    await models.lockDeviceForIngestion(tx, { userId, deviceId });
    const run = await models.lockRun(tx, { deviceId, runId: sessionId });
    if (!run) throw new AppError("NOT_FOUND");
    return { open: isOpen(run) };
  }
}
const isOpen = (run: { trackingEndedAt: Date | null; status: string }) =>
  !run.trackingEndedAt && run.status !== "ended";
