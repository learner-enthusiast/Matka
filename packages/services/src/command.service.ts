import { AppError } from "@matka/core";
import { models, type MatkaDatabase } from "@matka/db";
import type {
  CommandNotice,
  CommandRefusal,
  CommandSubmission,
} from "@matka/protocol";
import { InterventionService } from "./intervention.service.ts";
import { Signals } from "./utils/signals.ts";

export type Submitted =
  | { status: "stored" }
  /** Submitting the same again cannot help. */
  | { status: "refused"; reason: CommandRefusal };

/** Answers wait this long before the relay looks after them. */
const RELAY_AFTER_SECONDS = 5;

/**
 * The background's part in commands: storing what was submitted to the queue,
 * and finding what was committed but not delivered. PostgreSQL decides both.
 */
export class CommandService {
  private readonly db: MatkaDatabase;
  private readonly interventions: InterventionService;
  constructor(db: MatkaDatabase) {
    this.db = db;
    // Nobody listens in this process. The commit itself tells the others.
    this.interventions = new InterventionService(db, new Signals());
  }

  /** Every right is checked again, since time passed in the queue. */
  async submit({ actor, request }: CommandSubmission): Promise<Submitted> {
    try {
      const by =
        actor.kind === "human"
          ? actor.userId
          : { ...actor, expiresAt: new Date(actor.expiresAt) };
      const { status } = await this.interventions.decide(by, request.input);
      if (status === "recorded" || status === "repeated")
        return { status: "stored" };
      return {
        status: "refused",
        reason: status === "already_answered" ? "conflict" : "closed",
      };
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      return {
        status: "refused",
        reason:
          error.code === "VALIDATION_ERROR"
            ? "invalid"
            : error.code === "NOT_FOUND"
              ? "not_found"
              : "not_allowed",
      };
    }
  }

  /** Committed commands whose machine has not confirmed them. */
  async undelivered(limit = 1_000): Promise<CommandNotice[]> {
    const old = { olderThanSeconds: RELAY_AFTER_SECONDS };
    const [answers, launches] = await Promise.all([
      models.listUndelivered(this.db, old, limit),
      models.listUndeliveredLaunches(this.db, old, limit),
    ]);
    return [
      ...answers.map(({ deviceId, id }) => ({ deviceId, commandId: id })),
      ...launches.map(({ deviceId, id }) => ({
        ...{ deviceId, commandId: id, kind: "launch" as const },
      })),
    ];
  }

  /** Asked right before a delivery, which may have happened long ago. */
  isUndelivered(notice: CommandNotice): Promise<boolean> {
    const { deviceId, commandId: id, kind } = notice;
    return kind === "launch"
      ? models.isUndeliveredLaunch(this.db, { deviceId, id })
      : models.isUndelivered(this.db, { deviceId, id });
  }
}
