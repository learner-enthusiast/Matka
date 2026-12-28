import { z } from "zod";

/**
 * What a program printed in a run that Matka manages, after it was cleaned on
 * its own machine. Never keystrokes, and never an exact copy of the screen:
 * parts that look like secrets are hidden, and gaps are marked.
 */
export const TERMINAL_VERSION = 1;
/** In UTF-16 units, as JavaScript counts. */
export const MAX_TERMINAL_TEXT = 8_192;
export const MAX_TERMINAL_RECORDS = 500;

/**
 * Colors, moving the cursor, erasing, and a few modes that only change how
 * text is drawn. Nothing that sets titles, links or the clipboard, shows
 * images, or makes a terminal answer.
 */
const escapes =
  /\u001b(?:\[(?:[\d;:]{0,64}m|[\d;]{0,64}[@A-HJKLMPSTXdfr]|[su]|\?(?:7|25|47|1047|1048|1049|2026)[hl])|[78DEMc]|\([0B])/gu;
/** Control characters except tab, newline, return and backspace. */
const forbidden =
  /[\u0000-\u0007\u000b\u000c\u000e-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]|[\ud800-\udfff]/u;

export const isAllowedEscape = (sequence: string) =>
  sequence !== "" && sequence.replace(escapes, "") === "";
export const isSafeTerminalText = (text: string) =>
  !forbidden.test(text.replace(escapes, ""));

/**
 * Text for a reader that is not a terminal. Programs that draw on the whole
 * screen repeat themselves in it.
 */
export const plainTerminalText = (text: string) =>
  text
    .replace(escapes, "")
    .replace(/[^\n]*\r(?!\n)/gu, "")
    .replace(/[\r\u0008]/gu, "");

/** Cuts text into pieces without cutting a character or an escape. */
export function splitTerminalText(
  text: string,
  max = MAX_TERMINAL_TEXT,
): string[] {
  const pieces: string[] = [];
  let rest = text;
  while (rest.length > max) {
    let cut = max;
    const code = rest.charCodeAt(cut - 1);
    if (code >= 0xd800 && code < 0xdc00) cut -= 1;
    // The longest allowed escape is shorter than this.
    const from = rest.lastIndexOf("\u001b", cut - 1);
    if (from > 0 && cut - from < 80) {
      escapes.lastIndex = from;
      const found = escapes.exec(rest);
      escapes.lastIndex = 0;
      if (found?.index === from && from + found[0].length > cut) cut = from;
    }
    pieces.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  if (rest) pieces.push(rest);
  return pieces;
}

const time = z.iso
  .datetime({ precision: 3 })
  .refine((value) => value >= "2020" && value < "2100");
const count = z.int().nonnegative();
const size = z.int().min(1).max(1_000);
const place = {
  /** Counts the records of a stream from 1, without holes. */
  seq: z.int().positive(),
  /** Bytes of UTF-8 text in this stream before this record. */
  offset: count,
  at: time,
};

export const terminalGapSchema = z.enum([
  ...["paused", "storage_full", "storage_failed", "receiver_lost"],
  ...["sanitizer_failed", "too_fast"],
] as const);
export type TerminalGap = z.infer<typeof terminalGapSchema>;
export const terminalRecordSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    ...place,
    kind: z.literal("output"),
    text: z
      .string()
      .min(1)
      .max(MAX_TERMINAL_TEXT)
      .refine(isSafeTerminalText, "Unsafe terminal text"),
  }),
  z.strictObject({
    ...place,
    kind: z.literal("resize"),
    columns: size,
    rows: size,
  }),
  /** Something was printed here that is not included. */
  z.strictObject({
    ...place,
    kind: z.literal("gap"),
    reason: terminalGapSchema,
    /** Null when nobody knows how much. */
    bytes: count.nullable(),
  }),
  z.strictObject({ ...place, kind: z.literal("end") }),
]);
export type TerminalRecord = z.infer<typeof terminalRecordSchema>;

const encoder = new TextEncoder();
export const terminalBytes = (record: TerminalRecord) =>
  record.kind === "output" ? encoder.encode(record.text).length : 0;
/** Where the next record of the stream has to begin. */
export const afterRecord = (record: TerminalRecord) => ({
  seq: record.seq + 1,
  offset: record.offset + terminalBytes(record),
});

/** One stream belongs to one shared run and one session of a managed run. */
export const terminalBodySchema = z.strictObject({
  v: z.literal(TERMINAL_VERSION),
  /** The shared run, as in event ingestion. */
  runId: z.uuid(),
  stream: z.strictObject({
    id: z.uuid(),
    /** Which session of the managed run this is. */
    generation: z.int().positive(),
    startedAt: time,
  }),
  records: z
    .array(terminalRecordSchema)
    .min(1)
    .max(MAX_TERMINAL_RECORDS)
    .refine((records) =>
      records.every((record, index) => {
        const previous = records[index - 1];
        if (!previous) return record.seq > 1 || record.offset === 0;
        const next = afterRecord(previous);
        return (
          previous.kind !== "end" &&
          record.seq === next.seq &&
          record.offset === next.offset
        );
      }),
    ),
});
export type TerminalBody = z.infer<typeof terminalBodySchema>;

// What the owner reads and decides

/** Opaque, and only meaningful when it comes from an earlier page. */
const position = z
  .string()
  .regex(/^[\w-]{1,100}$/u)
  .optional();
export const terminalInputSchema = z.strictObject({
  sessionId: z.uuid(),
  /** Older output, starting at the newest. */
  before: position,
  /** Newer output than what the caller already has. */
  after: position,
  /** Each item can be large, so pages are short. */
  limit: z.int().min(1).max(8).default(4),
});
export type TerminalInput = z.input<typeof terminalInputSchema>;
export const terminalPageSchema = z.object({
  /** In the order in which it was printed. */
  items: z.array(
    z.object({
      cursor: z.string(),
      streamId: z.uuid(),
      generation: z.int().positive(),
      receivedAt: z.iso.datetime(),
      /** Empty once the retention time has passed or the owner deleted it. */
      records: z.array(terminalRecordSchema),
      removed: z.boolean(),
    }),
  ),
  /** There is more in the direction that was asked for. */
  more: z.boolean(),
  /** Whether the account accepts terminal output now. */
  collecting: z.boolean(),
});
export type TerminalPage = z.infer<typeof terminalPageSchema>;

export const MAX_LOG_TEXT = 20_000;
/** For connected agents: words without colors and movements. */
export const sessionLogSchema = z.object({
  /** In the order in which it was printed. */
  text: z.string(),
  /** Text at the beginning was left out, because it was too long. */
  cut: z.boolean(),
  /** For what was printed before this. Null at the beginning. */
  before: z.string().nullable(),
  /** For what is printed after this. Null while there is nothing. */
  after: z.string().nullable(),
});
export type SessionLog = z.infer<typeof sessionLogSchema>;

export const logSettingsSchema = z.strictObject({
  /** Off until the owner turns it on. */
  terminalOutput: z.boolean(),
  retentionDays: z.int().min(1).max(365),
});
export type LogSettings = z.infer<typeof logSettingsSchema>;
