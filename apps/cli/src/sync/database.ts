import { chmodSync, closeSync, constants, lstatSync, openSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { assertPrivate, errorCode, StorageError } from "../local/files.ts";

/** Loads Node's SQLite without its warning on the daemon's own output. */
function sqlite() {
  // eslint-disable-next-line @typescript-eslint/unbound-method -- restored below
  const original = process.emitWarning;
  process.emitWarning = () => undefined;
  try {
    return process.getBuiltinModule("node:sqlite");
  } finally {
    process.emitWarning = original;
  }
}

/** The file must exist privately before SQLite opens it and adds others. */
function prepareFile(path: string) {
  try {
    closeSync(openSync(path, "wx", 0o600));
    chmodSync(path, 0o600);
  } catch (error) {
    if (errorCode(error) !== "EEXIST") throw error;
    const stats = lstatSync(path);
    if (!stats.isFile())
      throw new StorageError(`${path} is not a valid Matka file.`);
    assertPrivate(stats, path, "600");
    closeSync(openSync(path, constants.O_RDWR | constants.O_NOFOLLOW));
  }
}

export function transaction<T>(db: DatabaseSync, action: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = action();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

/**
 * Opens a private, durable database and creates its tables if it is new.
 * Throws a StorageError with a message that is safe to display.
 */
export function openDatabase(
  path: string,
  schema: { version: number; sql: string },
  problem: string,
): DatabaseSync {
  try {
    prepareFile(path);
    const { DatabaseSync } = sqlite();
    const db = new DatabaseSync(path, { timeout: 1_000 });
    db.exec(
      // FULL survives a power failure. Withdrawn data must not linger.
      "PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA secure_delete = ON; PRAGMA foreign_keys = ON;",
    );
    const versionOf = () =>
      z
        .object({ user_version: z.number() })
        .parse(db.prepare("PRAGMA user_version").get()).user_version;
    if (versionOf() === 0)
      transaction(db, () => {
        // Another process may have created the tables in the meantime.
        if (versionOf() !== 0) return;
        db.exec(schema.sql);
        db.exec(`PRAGMA user_version = ${String(schema.version)}`);
      });
    if (versionOf() !== schema.version)
      throw new StorageError(`${path} belongs to another version of Matka.`);
    return db;
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError(problem);
  }
}
