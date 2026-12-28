import { spawn, type ChildProcess } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { labRoot, until, type Bench, type Json } from "./bench.ts";
import type { Matka } from "./matka.ts";

/** A real agent session, whatever its client looks like. */
type Session = {
  turn: (text: string) => Promise<void>;
  id: () => string;
  close: () => Promise<void>;
};
const bridge = join(labRoot, "bridge");
const PORT = 4100;

/**
 * The namespace has no network. This makes the server outside appear on
 * localhost. A separate process, because the lab itself often blocks.
 */
function connectOutside(): ChildProcess {
  return spawn(
    process.execPath,
    [
      "-e",
      `const net = require("node:net");
       net.createServer((from) => {
         const to = net.connect(process.argv[1]);
         for (const end of [from, to]) end.on("error", () => { from.destroy(); to.destroy(); });
         from.pipe(to).pipe(from);
       }).listen(${String(PORT)}, "127.0.0.1");`,
      join(bridge, "server.sock"),
    ],
    { stdio: "inherit" },
  );
}

/**
 * Two sessions of a real agent work in the same directory at the same time.
 * Only A is tracked and shared. What was observed here goes to the bridge,
 * where the server's side compares it with its database.
 */
export async function cloudJourney(
  bench: Bench,
  matka: Matka,
  agent: {
    a: Session;
    b: Session;
    start: string;
    resume: (id: string) => Promise<Session>;
  },
): Promise<Json> {
  const { a, b, start } = agent;
  const { project } = bench;
  writeFileSync(join(project, "notes.txt"), "PRIVATE-CONTENT\n");
  writeFileSync(
    join(project, "sample.test.mjs"),
    'import test from "node:test"; test("sample", () => {});',
  );
  let network = connectOutside();
  await matka.login(`http://127.0.0.1:${String(PORT)}`, (code) => {
    writeFileSync(join(bridge, "code"), code);
  });
  await matka.startDaemon();
  const both = (text: string) => Promise.all([a.turn(text), b.turn(text)]);
  await both("LAB:plain");
  const [idA, idB] = [a.id(), b.id()];
  await a.turn(start);
  await both("LAB:plain");
  const beforeSharing = /Sharing: \w+/u.exec(matka.run("status").text)?.[0];
  const sharedAt = Date.now();
  const share = matka.run("share", idA, "--yes");
  if (share.code) throw new Error(share.text);
  const work = [
    `LAB:look ${join(project, "notes.txt")}`,
    `LAB:write ${join(project, "made.txt")}`,
    "LAB:test",
  ];
  for (const text of work) await both(text);
  const settled = () =>
    until("delivery", () =>
      / 0 events waiting/u.test(matka.run("status").text),
    );
  await settled();

  network.kill("SIGKILL");
  await both("LAB:plain");
  const outage = await until(
    "outage",
    () => /Sharing: offline.*waiting/u.exec(matka.run("status").text)?.[0],
  );
  network = connectOutside();
  await settled();

  await a.close();
  await b.close();
  await until("end", () => matka.run("status").text.includes("Sharing: off"));
  const journal = matka.run("events", idA).text.split("\n");
  // Resuming needs a new choice to track. What was shared goes on with that.
  const chosenAt: number[] = [];
  const goOn = async () => {
    const again = await agent.resume(idA);
    await again.turn("LAB:plain");
    const listed = matka.listed(idA);
    chosenAt.push(Date.now());
    matka.run("track", idA);
    // The same command again must not begin anything else.
    matka.run("track", idA);
    await again.turn("LAB:plain");
    await again.close();
    await until("end", () => matka.run("status").text.includes("Sharing: off"));
    return listed;
  };
  const afterResume = await goOn();
  const resumedJournal = matka.run("events", idA).text.split("\n").length;
  // The next daemon knows it from what was kept on this machine.
  await matka.stopDaemon();
  await matka.startDaemon();
  const afterRestart = await goOn();
  await matka.stopDaemon();
  network.kill("SIGKILL");
  writeFileSync(
    join(bridge, "observed.json"),
    JSON.stringify({
      ...{ idA, idB, sharedAt, chosenAt, journal, project },
      hooks: bench.hooks().map(({ label, at, payload }) => ({
        ...{ label, at, session: payload?.["session_id"] },
      })),
    }),
  );
  return {
    ...{ beforeSharing, outage, afterResume, resumedJournal, afterRestart },
  };
}
