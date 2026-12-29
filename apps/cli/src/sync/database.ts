import { chmodSync, closeSync, lstatSync, openSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { assertPrivate, errorCode, StorageError } from "../local/files.ts";

const WAIT_MS = 1_000;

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

/**
 * The file must exist privately before SQLite opens it and adds others.
 *
 * One that exists is never opened here. This process may have it open, and
 * closing any other handle of it drops the locks of all of them, after which
 * another process can write at the same time and corrupt it.
 * https://www.sqlite.org/howtocorrupt.html, section 2.2
 */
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

const BUSY = 5;
const isBusy = (error: unknown) =>
  error instanceof Error &&
  "errcode" in error &&
  (Number(error.errcode) & 0xff) === BUSY;
/**
 * SQLite does not wait for others while it changes the journal of a new file,
 * whatever its timeout is. Several commands may be the first at once.
 */
function whenFree(action: () => void) {
  const until = Date.now() + WAIT_MS;
  for (;;)
    try {
      action();
      return;
    } catch (error) {
      if (!isBusy(error) || Date.now() >= until) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
}

/**
 * Opens a private, durable database and creates its tables if it is new.
 * Throws a StorageError with a message that is safe to display.
 */
export function openDatabase(
  path: string,
  schema: {
    version: number;
    sql: string;
    /** By version, what leads from it to the next one. */
    upgrades?: Readonly<Record<number, string>>;
  },
  problem: string,
): DatabaseSync {
  try {
    prepareFile(path);
    const { DatabaseSync } = sqlite();
    const db = new DatabaseSync(path, { timeout: WAIT_MS });
    whenFree(() => {
      db.exec("PRAGMA journal_mode = WAL");
    });
    db.exec(
      // FULL survives a power failure. Withdrawn data must not linger.
      "PRAGMA synchronous = FULL; PRAGMA secure_delete = ON; PRAGMA foreign_keys = ON;",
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
    const { upgrades = {} } = schema;
    if (upgrades[versionOf()] !== undefined)
      transaction(db, () => {
        // All steps or none. Another process may have taken them already.
        for (let from = versionOf(); from < schema.version; from++) {
          const sql = upgrades[from];
          if (sql === undefined)
            throw new StorageError(
              `${path} belongs to another version of Matka.`,
            );
          db.exec(sql);
        }
        if (versionOf() < schema.version)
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
