import { AppError } from "@matka/core";
import type { Position } from "@matka/db";
import { z } from "zod";

const time = z
  .string()
  .regex(/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/u)
  .refine((value) => !Number.isNaN(Date.parse(value)));
const positionSchema = z.tuple([time, z.uuid()]);

const encode = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");
function decode<T>(schema: z.ZodType<T>, cursor: string): T {
  try {
    return schema.parse(
      JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")),
    );
  } catch {
    throw new AppError("VALIDATION_ERROR");
  }
}

export function decodePosition(cursor: string | undefined) {
  if (cursor === undefined) return undefined;
  const [at, id] = decode(positionSchema, cursor);
  return { at, id };
}
export const encodePosition = ({ at, id }: Position) => encode([at, id]);

const MAX_SEQUENCE = 2n ** 63n - 1n;
const sequenceCursor = z
  .string()
  .regex(/^\d{1,19}$/u)
  .transform(BigInt)
  .refine((value) => value <= MAX_SEQUENCE);
export const decodeSequence = (cursor: string | undefined) =>
  cursor === undefined ? undefined : decode(sequenceCursor, cursor);
export const encodeSequence = (seq: bigint) => encode(String(seq));

/** Asks for one row more than the page, which tells whether more follow. */
export function paginate<Row, Item>(
  rows: readonly Row[],
  limit: number,
  toItem: (row: Row) => Item,
  toCursor: (row: Row) => string,
): { items: Item[]; nextCursor: string | null } {
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    items: page.map(toItem),
    nextCursor: rows.length > limit && last ? toCursor(last) : null,
  };
}
