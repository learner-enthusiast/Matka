import { AppError } from "@matka/core";
import { models, type MatkaDatabase, type Reader } from "@matka/db";
import {
  logSettingsSchema,
  MAX_LOG_TEXT,
  plainTerminalText,
  terminalInputSchema,
  terminalRecordSchema,
  type LogSettings,
  type SessionLog,
  type TerminalInput,
  type TerminalPage,
} from "@matka/protocol";
import { readEntry } from "./batch.service.ts";
import { decodeSequence, encodeSequence } from "./utils/cursor.ts";
import { publish, Signals } from "./utils/signals.ts";

/** The cursor before the first output of any run. */
export const OUTPUT_START = encodeSequence(0n);

/** What people read of their own runs' terminal output, and their choices. */
export class TerminalService {
  private readonly db: MatkaDatabase;
  private readonly signals: Signals;
  constructor(db: MatkaDatabase, signals = new Signals()) {
    this.db = db;
    this.signals = signals;
  }

  /** The newest page by default. The same failure for other people's runs. */
  async read(reader: Reader, input: TerminalInput): Promise<TerminalPage> {
    const { sessionId, limit, ...cursor } = terminalInputSchema.parse(input);
    const before = decodeSequence(cursor.before);
    const after = decodeSequence(cursor.after);
    if (before !== undefined && after !== undefined)
      throw new AppError("VALIDATION_ERROR");
    if (!(await models.getOwnedSession(this.db, reader, sessionId)))
      throw new AppError("NOT_FOUND");
    const rows = await models.listTerminalEntries(this.db, reader, sessionId, {
      ...(before === undefined ? {} : { before }),
      ...(after === undefined ? {} : { after }),
      limit: limit + 1,
    });
    const page = rows.slice(0, limit);
    if (after === undefined) page.reverse();
    const { terminalOutput } = await models.getLogSettings(this.db, reader);
    return {
      items: page.map(({ seq, receivedAt, content }) => {
        const entry = readEntry(content);
        return {
          cursor: encodeSequence(seq),
          ...{ streamId: entry.streamId, generation: entry.generation },
          receivedAt: receivedAt.toISOString(),
          records: entry.records.map((one) => terminalRecordSchema.parse(one)),
          removed: entry.removed,
        };
      }),
      more: rows.length > limit,
      collecting: terminalOutput,
    };
  }

  /**
   * Whether the output that a reader has got up to here still exists. Someone
   * who was away while it was deleted would show it for ever.
   */
  async isThere(
    reader: Reader,
    { sessionId, cursor }: { sessionId: string; cursor: string },
  ): Promise<boolean> {
    if (cursor === OUTPUT_START) return true;
    const seq = decodeSequence(cursor);
    if (seq === undefined) return false;
    const [row] = await models.listTerminalEntries(this.db, reader, sessionId, {
      ...{ after: seq - 1n, limit: 1 },
    });
    return row?.seq === seq && !readEntry(row.content).removed;
  }

  /** The same page as words, short enough for a model. */
  async log(reader: Reader, input: TerminalInput): Promise<SessionLog> {
    const { items, more } = await this.read(reader, input);
    const text = items
      .map(({ records, removed }) =>
        removed
          ? "[Output was deleted here]\n"
          : plainTerminalText(
              records
                .map((one) =>
                  one.kind === "output"
                    ? one.text
                    : one.kind === "gap"
                      ? "\n[Output is missing here]\n"
                      : "",
                )
                .join(""),
            ),
      )
      .join("");
    const older = input.after !== undefined || more;
    return {
      text: text
        .slice(-MAX_LOG_TEXT)
        // Half of a character.
        .replace(/^[\udc00-\udfff]/u, ""),
      cut: text.length > MAX_LOG_TEXT,
      before: older ? (items.at(0)?.cursor ?? null) : null,
      after: items.at(-1)?.cursor ?? input.after ?? null,
    };
  }

  settings(userId: string): Promise<LogSettings> {
    return models.getLogSettings(this.db, userId);
  }
  /** Turning it off stops new output. What is stored stays until it expires. */
  async setSettings(userId: string, input: LogSettings): Promise<LogSettings> {
    const settings = logSettingsSchema.parse(input);
    await models.setLogSettings(this.db, userId, settings);
    return settings;
  }
  /** Deletes the text for good. That it once was stored remains known. */
  async remove(userId: string, sessionId: string): Promise<void> {
    if (!(await models.getOwnedSession(this.db, userId, sessionId)))
      throw new AppError("NOT_FOUND");
    const target = { userId, sessionId };
    while ((await models.removeTerminalText(this.db, target)) > 0);
    await publish(this.db, this.signals, (_, tell) => {
      tell({ to: "terminal", sessionId, what: "deleted" });
      return Promise.resolve();
    });
  }

  /** Removes what is older than its owner wants. Returns the number. */
  async expireDue(): Promise<number> {
    let total = 0;
    for (;;) {
      const count = await models.expireTerminalText(this.db);
      total += count;
      if (!count) return total;
    }
  }
}
