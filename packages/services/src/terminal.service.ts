import { AppError } from "@matka/core";
import { models, type MatkaDatabase, type Reader } from "@matka/db";
import {
  logSettingsSchema,
  terminalInputSchema,
  terminalRecordSchema,
  type LogSettings,
  type TerminalInput,
  type TerminalPage,
} from "@matka/protocol";
import { readEntry } from "./batch.service.ts";
import { decodeSequence, encodeSequence } from "./utils/cursor.ts";

/** What people read of their own runs' terminal output, and their choices. */
export class TerminalService {
  private readonly db: MatkaDatabase;
  constructor(db: MatkaDatabase) {
    this.db = db;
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
