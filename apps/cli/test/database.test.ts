import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { LaunchJournal, launchesPath } from "../src/launch/journal.ts";
import { openDatabase } from "../src/sync/database.ts";
import { temporaryHome } from "./helpers.ts";

/**
 * SQLite removes the log when the last one closes a database. If this process
 * lost its locks, another one takes itself for the last, and whatever is
 * written afterwards damages the file.
 */
test("a second opening in one process keeps the locks of the first", () => {
  const path = join(temporaryHome(), "some.db");
  const schema = { version: 1, sql: "CREATE TABLE t (x INTEGER) STRICT;" };
  const db = openDatabase(path, schema, "no");
  db.exec("INSERT INTO t VALUES (1)");
  openDatabase(path, schema, "no").close();
  const other = spawnSync(
    process.execPath,
    [
      "-e",
      `const db = new (require("node:sqlite").DatabaseSync)(${JSON.stringify(path)}); db.exec("INSERT INTO t VALUES (2)"); db.close();`,
    ],
    { encoding: "utf8" },
  );
  expect(other.status).toBe(0);
  expect(existsSync(`${path}-wal`)).toBe(true);
  db.exec("INSERT INTO t VALUES (3)");
  expect(db.prepare("SELECT count(*) AS n FROM t").get()).toEqual({ n: 3 });
  expect(db.prepare("PRAGMA integrity_check").get()).toEqual({
    integrity_check: "ok",
  });
  db.close();
});

test("requests from before models were remembered are kept", () => {
  const home = temporaryHome();
  const id = "00000000-0000-4000-8000-000000000001";
  new LaunchJournal(home).close();
  // As the version before made it.
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
  const old = new DatabaseSync(launchesPath(home));
  old.exec(
    `ALTER TABLE launches DROP COLUMN model; ALTER TABLE launches DROP COLUMN effort; PRAGMA user_version = 1;
     INSERT INTO launches (id, account, kind, state, at) VALUES ('${id}', 'a', 'start', 'received', ${String(Date.now())})`,
  );
  old.close();
  const journal = new LaunchJournal(home);
  journal.plan(id, {
    ...{ agent: "codex", run: "r", runStarted: 1 },
    ...{ model: "gpt-6-sol", effort: "high" },
  });
  expect(journal.get(id)).toMatchObject({
    ...{ state: "planned", model: "gpt-6-sol", effort: "high" },
  });
  journal.close();
  new LaunchJournal(home).close();
});
