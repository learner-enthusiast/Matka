import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { deepStrictEqual, equal, notEqual, ok } from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { loadEnvFile } from "node:process";
import { eq, schema } from "@matka/db/testing";
import type { Locator, Page } from "playwright-core";
import {
  createPerson,
  deletePerson,
  launchBrowser,
  signIn,
  type Person,
} from "./people.ts";
import { Stack, API, WEB } from "./stack.ts";
import { sleep, until, World, type AgentName } from "./world-client.ts";

/**
 * Real Claude Code and Codex sessions on three logical machines, answered on
 * the real dashboard by people signed in with Clerk.
 *
 *   node lab/dashboard.ts [--record] [part of a journey's name...]
 *
 * Simulated: the model's words, and that the machines are namespaces of this
 * computer. A journey counts only when its assertions held.
 */
const repo = resolve(import.meta.dirname, "../../..");
loadEnvFile(join(repo, ".env"));
const args = process.argv.slice(2);
const record = args.includes("--record");
const only = args.filter((arg) => !arg.startsWith("--"));
const run = randomBytes(3).toString("hex");
const root = mkdtempSync(join(tmpdir(), `matka-lab-${run}-`));
const shots = record
  ? join(repo, "docs/screenshots/part-02")
  : join(root, "shots");
mkdirSync(shots, { recursive: true });

type Evidence = Record<string, unknown>;
type Journey = {
  id: string;
  title: string;
  passed: boolean;
  ms: number;
  evidence?: Evidence;
  failure?: string;
};
const journeys: Journey[] = [];
/** Journeys that others build on. Without them the run ends. */
async function journey(
  title: string,
  body: () => Evidence | Promise<Evidence>,
  needed = false,
): Promise<void> {
  const id = `J${String(journeys.length + 1).padStart(2, "0")}`;
  if (!needed && only.length && !only.some((part) => title.includes(part)))
    return;
  const started = Date.now();
  const done = (rest: Partial<Journey> & { passed: boolean }) => {
    const entry = { id, title, ms: Date.now() - started, ...rest };
    journeys.push(entry);
    console.log(rest.passed ? "✓" : "✗", id, title, rest.failure ?? "");
  };
  try {
    done({ passed: true, evidence: await body() });
  } catch (error) {
    await alice?.page
      .screenshot({ path: join(root, `${id}-failed.png`), fullPage: true })
      .catch(() => undefined);
    if (alice)
      writeFileSync(
        join(root, `${id}-requests.txt`),
        [
          `Failed at ${new Date().toISOString()}`,
          ...(await alice.waiting()),
          ...alice.trouble.slice(-80),
        ].join("\n"),
      );
    done({ passed: false, failure: String(error).slice(0, 800) });
    if (needed) throw error;
  }
}

const stack = new Stack(run);
const worlds: World[] = [];
let alice: Person | undefined;
let bob: Person | undefined;
const browser = await launchBrowser();
const sentinels: string[] = [];
/** Unique per use, so finding it anywhere is proof of where it went. */
const sentinel = (text = "") => {
  const value = `S-${randomBytes(6).toString("hex")}${text}`;
  sentinels.push(value);
  return value;
};
const person = (value: Person | undefined) => {
  if (!value) throw new Error("Nobody is signed in");
  return value;
};

const runs = async (agentSessionId: string) =>
  stack.database.db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.agentSessionId, agentSessionId));
const runOf = (agentSessionId: string) =>
  until("run", async () => (await runs(agentSessionId)).at(-1));
const questions = async (runId: string) =>
  stack.database.db
    .select()
    .from(schema.pendingInputs)
    .where(eq(schema.pendingInputs.sessionId, runId))
    .orderBy(schema.pendingInputs.createdAt);
const actions = async (questionId: string) =>
  (
    await stack.database.db
      .select()
      .from(schema.approvalAudit)
      .where(eq(schema.approvalAudit.pendingInputId, questionId))
      .orderBy(schema.approvalAudit.createdAt)
  ).map(({ action }) => action);
const openQuestion = (runId: string) =>
  until("question", async () =>
    (await questions(runId)).find(
      // An idle Codex session is always open for a message.
      ({ status, type }) => status === "waiting" && type !== "reply",
    ),
  );
/** The end of a question's audit trail. */
const settled = (questionId: string, action: string, ms = 20_000) =>
  until(
    "audit " + action,
    async () => {
      const all = await actions(questionId);
      return all.some((one) => one === action) && all;
    },
    ms,
  );

const show = (page: Page, path: string) => page.goto(WEB + path);
const visit = async (page: Page, runId: string) => {
  await show(page, `/sessions/${runId}`);
  await page.getByText("Live", { exact: true }).waitFor();
};
const card = (page: Page, text: string): Locator =>
  page.getByRole("article").filter({ hasText: text });
const press = (where: Page | Locator, name: string) =>
  where.getByRole("button", { name, exact: true }).click();
const approve = async (where: Locator) => {
  await press(where, "Approve…");
  await press(where, "Approve");
};
const PASSED = /^Passed to (Claude Code|Codex)/u;

/** A session that the person may answer from the dashboard. */
async function session(
  world: World,
  name: string,
  agent: AgentName,
  consent: Parameters<World["open"]>[2] = "remote",
) {
  const id = await world.open(name, agent, consent);
  const runId =
    consent === "share" || consent === "remote" ? (await runOf(id)).id : "";
  return { world, name, agent, id, runId };
}
type Session = Awaited<ReturnType<typeof session>>;
/** Has the agent ask, and waits until the question is stored. */
async function ask(
  { world, name, runId }: Session,
  file: string,
  kind = "touch",
) {
  await world.prompt(name, `LAB:${kind} FILE-${file}`);
  return openQuestion(runId);
}
const idle = ({ world, name }: Session, turns: number) =>
  until("turn", async () => (await world.state(name)).turns >= turns);

async function pair(
  world: World,
  owner: Person,
  first: boolean,
  daemon = true,
) {
  const code = await world.call<string>("login");
  const { page } = owner;
  if (first) await signIn(owner, "/device/activate");
  else await show(page, "/device/activate");
  await page.getByRole("textbox").fill(code);
  await press(page, "Continue");
  await page.getByText("Approve this machine?").waitFor();
  equal(await page.getByText(world.name).count(), 1);
  await press(page, "Approve");
  await page.getByText("Return to your terminal").waitFor();
  const { code: exit } = await world.call<{ code: number }>("loggedIn");
  equal(exit, 0);
  if (daemon) await world.call("startDaemon");
}

/** One call to the API with this person's real Clerk token. */
const callApi = (page: Page, path: string, body: unknown) =>
  page.evaluate(
    async ({ url, input }) => {
      const { Clerk } = window as unknown as {
        Clerk: { session: { getToken: () => Promise<string> } };
      };
      const response = await fetch(url, {
        method: "POST",
        headers: {
          authorization: `Bearer ${await Clerk.session.getToken()}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(input),
      });
      return { status: response.status, text: await response.text() };
    },
    { url: `${API}/trpc/${path}`, input: body },
  );

try {
  for (const name of ["lab-one", "lab-two", "lab-three"])
    worlds.push(new World(name, root));
  const [one, two, three] = worlds;
  if (!one || !two || !three) throw new Error("No machines");
  await stack.start();
  const bridges = await Promise.all(
    worlds.map((world) => stack.bridge(world.bridge)),
  );
  await Promise.all(worlds.map((world) => world.ready()));
  alice = await createPerson(browser, "alice", run);
  bob = await createPerson(browser, "bob", run);
  const { page } = alice;
  const other = bob.page;

  await journey(
    "pair two machines of one account in the browser",
    async () => {
      await pair(one, person(alice), true);
      await pair(two, person(alice), false);
      await show(page, "/devices");
      await page.getByText("lab-one").first().waitFor();
      await page.getByText("lab-two").first().waitFor();
      const devices = await stack.database.db.select().from(schema.devices);
      return {
        machines: devices.map(({ name }) => name).sort(),
        machineIds: new Set(devices.map(({ machineId }) => machineId)).size,
      };
    },
    true,
  );
  await journey(
    "pair a machine of a second account",
    async () => {
      await pair(three, person(bob), true);
      await show(other, "/devices");
      await other.getByText("lab-three").first().waitFor();
      equal(await other.getByText("lab-one").count(), 0);
      const users = await stack.database.db.select().from(schema.users);
      equal(users.length, 2);
      return { accounts: users.length };
    },
    true,
  );

  // The page stays open. Everything below appears without a reload.
  await show(page, "/sessions");
  await page.getByText("Live", { exact: true }).waitFor();
  await page.screenshot({ path: join(shots, "sessions-empty.png") });
  let quiet!: Session, a!: Session, b!: Session, x!: Session, y!: Session;
  let remoteTwo!: Session, foreign!: Session;
  await journey(
    "only sessions that were shared appear, and appear live",
    async () => {
      const empty = await page
        .getByText("No sessions are shared yet")
        .isVisible();
      quiet = await session(one, "quiet", "claude", "track");
      const hidden = await session(one, "hidden", "codex", "none");
      a = await session(one, "a", "claude");
      const row = page.getByRole("link", {
        name: `Claude Code ${a.id.slice(-8)}`,
      });
      await row.waitFor();
      [b, x, y, remoteTwo, foreign] = await Promise.all([
        session(one, "b", "claude"),
        session(one, "x", "codex"),
        session(one, "y", "codex"),
        session(two, "t", "claude"),
        session(three, "f", "claude"),
      ]);
      await page
        .getByRole("link", { name: `Codex ${y.id.slice(-8)}` })
        .waitFor();
      for (const { id } of [quiet, hidden]) {
        equal((await runs(id)).length, 0);
        equal(await page.getByText(id.slice(-8)).count(), 0);
      }
      equal(await page.getByText(foreign.id.slice(-8)).count(), 0);
      return { empty, shared: 6, notShared: 2 };
    },
    true,
  );

  for (const [title, of] of [
    ["Claude Code", () => a],
    ["Codex", () => x],
  ] as const)
    await journey(
      `the hooks of plain turns of ${title} reach the timeline in order`,
      async () => {
        const one = of();
        const before = await one.world.call<string[]>("hooks", {
          session: one.id,
        });
        const { turns } = await one.world.state(one.name);
        await one.world.prompt(one.name, "LAB:read");
        if (title === "Codex") {
          // This policy asks for every command, so the hook waits.
          await openQuestion(one.runId);
          await visit(page, one.runId);
          await approve(card(page, "echo synthetic"));
        }
        await idle(one, turns + 1);
        if (title === "Claude Code") await one.world.turn(one.name, "LAB:fail");
        await one.world.turn(one.name, "LAB:plain");
        const { adapters } = await import("@matka/adapters");
        const installed = new Set<string>(
          adapters[one.agent === "claude" ? "claude_code" : "codex"].hooks.map(
            ({ event }) => event,
          ),
        );
        const hooks = (
          await one.world.call<string[]>("hooks", { session: one.id })
        )
          .slice(before.length)
          .filter((label) => installed.has(label));
        const rows = await until("events", async () => {
          const all = await stack.database.db
            .select()
            .from(schema.events)
            .where(eq(schema.events.sessionId, one.runId))
            .orderBy(schema.events.seq);
          return all.length > hooks.length && all;
        });
        deepStrictEqual(
          rows
            .slice(-hooks.length)
            .map(({ payload }) => payload.data["source"]),
          hooks,
        );
        await visit(page, one.runId);
        const items = page
          .getByRole("region", { name: "Events" })
          .getByRole("listitem");
        await until(
          "timeline",
          async () => (await items.count()) === rows.length,
        );
        const numbers = await items.evaluateAll((all) =>
          all.map((item) => (item as HTMLLIElement).value),
        );
        deepStrictEqual(numbers, rows.map(({ seq }) => Number(seq)).reverse());
        if (title === "Claude Code")
          await page.screenshot({
            path: join(shots, "session.png"),
            fullPage: true,
          });
        return { hooks, rows: rows.length };
      },
    );

  for (const [agent, of, neighbour] of [
    ["Claude Code", () => a, () => b],
    ["Codex", () => x, () => y],
  ] as const) {
    await journey(
      `approve a command of ${agent} on the dashboard`,
      async () => {
        const one = of();
        const before = (await neighbour().world.state(neighbour().name)).turns;
        const file = `ok${agent.slice(0, 2)}`;
        await visit(page, one.runId);
        const question = await ask(one, file);
        const found = card(page, `touch ${file}`);
        await found.waitFor();
        ok(!(await one.world.made(file)), "Ran before the answer");
        if (agent === "Codex")
          equal((await one.world.state(one.name)).asked, false);
        else
          await page.screenshot({
            path: join(shots, "permission.png"),
            fullPage: true,
          });
        await approve(found);
        await found.getByText(PASSED).waitFor();
        await until("command", () => one.world.made(file));
        equal((await neighbour().world.state(neighbour().name)).turns, before);
        return {
          commandRan: true,
          audit: await settled(question.id, "handed_off"),
        };
      },
    );
    await journey(`deny a command of ${agent} on the dashboard`, async () => {
      const one = of();
      const file = `no${agent.slice(0, 2)}`;
      const { turns } = await one.world.state(one.name);
      await visit(page, one.runId);
      const question = await ask(one, file);
      const found = card(page, `touch ${file}`);
      await press(found, "Deny");
      await found.getByText(PASSED).waitFor();
      await idle(one, turns + 1);
      equal(await one.world.made(file), false);
      return {
        commandRan: false,
        audit: await settled(question.id, "handed_off"),
      };
    });
  }

  await journey(
    "free text reaches exactly the Claude Code session that asked",
    async () => {
      await visit(page, a.runId);
      const question = await ask(a, "text", "ask");
      const found = card(page, "Which color for text?");
      const text = sentinel(' ünï 🟦 "quoted" $(id)');
      await found.getByRole("textbox").fill(text);
      await page.screenshot({
        path: join(shots, "question.png"),
        fullPage: true,
      });
      await press(found, "Send answer");
      await found.getByText(PASSED).waitFor();
      const reached = await until("text at the model", async () => {
        const all = await one.reached(text);
        return all.length > 0 && all;
      });
      deepStrictEqual(reached, ["a"]);
      deepStrictEqual(await two.reached(text), []);
      deepStrictEqual(await three.reached(text), []);
      return { reached, audit: await settled(question.id, "handed_off") };
    },
  );
  await journey(
    "free text reaches exactly the idle Codex session",
    async () => {
      const { turns } = await one.state("x");
      const of = (await one.state("y")).turns;
      await visit(page, x.runId);
      const found = card(page, "Is idle and can take a message");
      await found.waitFor().catch(async (error: unknown) => {
        const status = await one.call("codexStatus", { name: "x" });
        const all = (await questions(x.runId)).filter(
          ({ type }) => type === "reply",
        );
        throw new Error(
          `${String(error)} Codex: ${JSON.stringify(status)} Offers: ${JSON.stringify(all.map((row) => [row.status, row.createdAt, row.expiresAt]))}`,
        );
      });
      const text = `LAB:plain ${sentinel(" ünï")}\nsecond line`;
      await found.getByRole("textbox").fill(text);
      await page.screenshot({
        path: join(shots, "message.png"),
        fullPage: true,
      });
      await press(found, "Send message");
      await card(page, "Your answer").getByText(PASSED).waitFor();
      await idle(x, turns + 1);
      const reached = await one.reached(text);
      deepStrictEqual(reached, ["x"]);
      equal((await one.state("y")).turns, of);
      equal((await runs(x.id)).length, 1, "A new run was started");
      deepStrictEqual(await two.reached(text), []);
      return { reached, sameRun: true };
    },
  );

  await journey(
    "two waiting sessions in one directory, answered in reverse",
    async () => {
      await show(page, "/sessions");
      await page.getByText("Live", { exact: true }).waitFor();
      await ask(a, "first");
      await ask(b, "second");
      const first = card(page, "touch first");
      const second = card(page, "touch second");
      await first.waitFor();
      await second.waitFor();
      await page.screenshot({
        path: join(shots, "waiting.png"),
        fullPage: true,
      });
      equal((await one.sockets()).now, 1);
      await approve(second);
      await until("second", () => one.made("second"));
      equal(await one.made("first"), false);
      await press(first, "Deny");
      await first.getByText(PASSED).waitFor();
      equal(await one.made("first"), false);
      const sockets = await one.sockets();
      equal(sockets.most, 1);
      return { order: ["second", "first"], sockets };
    },
  );
  await journey("sessions on two machines ask at the same time", async () => {
    await show(page, "/sessions");
    await Promise.all([ask(a, "here"), ask(remoteTwo, "there")]);
    const there = card(page, "touch there");
    await there.getByText("lab-two").waitFor();
    await approve(there);
    await until("there", () => two.made("there"));
    equal(await one.made("here"), false);
    equal(await one.made("there"), false);
    await approve(card(page, "touch here"));
    await until("here", () => one.made("here"));
    equal(await two.made("here"), false);
    return { machines: 2 };
  });
  await journey(
    "sessions of both agents in two projects run only their own command",
    async () => {
      const [c, d] = await Promise.all(
        (["claude", "codex"] as const).map(async (agent) => {
          const name = agent === "claude" ? "otherc" : "otherx";
          const id = await one.call<string>("open", {
            ...{ name, agent, project: "other" },
          });
          await one.consent(id, "remote");
          return { world: one, name, agent, id, runId: (await runOf(id)).id };
        }),
      );
      if (!c || !d) throw new Error("No sessions");
      await show(page, "/sessions");
      await Promise.all([ask(a, "same"), ask(c, "same"), ask(d, "samex")]);
      const made = (file: string, project?: string) =>
        one.call<boolean>("made", { file, project });
      const of = ({ id }: Session) =>
        page
          .getByRole("article")
          .filter({ hasText: "touch same" })
          .filter({ hasText: id.slice(-8) });
      // The very same command waits in both projects.
      await of(c).waitFor();
      equal(await card(page, "touch same").count(), 3);
      await approve(of(c));
      await until("same", () => made("same", "other"));
      equal(await made("same"), false);
      await press(of(a), "Deny");
      await of(a).getByText(PASSED).waitFor();
      await approve(of(d));
      await until("samex", () => made("samex", "other"));
      equal(await made("same"), false);
      equal(await made("samex"), false);
      await one.matka("unremote", d.id);
      return { projects: 2 };
    },
  );
  await journey("both agents wait at once on one connection", async () => {
    await show(page, "/sessions");
    await Promise.all([ask(a, "mixa"), ask(x, "mixx"), ask(y, "mixy")]);
    await card(page, "touch mixy").waitFor();
    for (const file of ["mixy", "mixa", "mixx"]) {
      await approve(card(page, `touch ${file}`));
      await until(file, () => one.made(file));
    }
    const { most } = await one.sockets();
    equal(most, 1);
    return { agents: 2, waiting: 3, mostSockets: most };
  });
  await journey(
    "a session without remote answers asks only at the machine",
    async () => {
      const local = await session(one, "local", "claude", "share");
      await one.prompt("local", "LAB:touch FILE-local");
      await until("own prompt", async () => (await one.state("local")).asked);
      await sleep(1_000);
      equal((await questions(local.runId)).length, 0);
      await one.call("reply", { name: "local", allow: true });
      await until("local", () => one.made("local"));
      await visit(page, local.runId);
      await page.getByText("Nothing is waiting for you.").waitFor();
      await page.getByText("What can be answered here?").click();
      await page.getByText("offers no supported way to wake").waitFor();
      return { storedQuestions: 0 };
    },
  );

  await journey(
    "answering at the machine wins, and the page says so",
    async () => {
      await visit(page, a.runId);
      const question = await ask(a, "race");
      const found = card(page, "touch race");
      await found.waitFor();
      // A second page that no longer hears about changes.
      const stale = await person(alice).context.newPage();
      // It connects, and then hears nothing.
      await stale.routeWebSocket("**/v1/live", () => undefined);
      await stale.goto(`${WEB}/sessions/${a.runId}`);
      await card(stale, "touch race").waitFor();
      await until("own prompt", async () => (await one.state("a")).asked);
      await one.call("reply", { name: "a", allow: true });
      await until("race", () => one.made("race"));
      await settled(question.id, "cancelled");
      await found.waitFor({ state: "detached" });
      await press(card(stale, "touch race"), "Deny");
      await stale
        .getByText("It was answered on the machine.")
        .first()
        .waitFor();
      await stale.close();
      return { audit: await actions(question.id) };
    },
  );
  await journey(
    "two browser pages answer differently, the first one counts",
    async () => {
      await visit(page, a.runId);
      const second = await person(alice).context.newPage();
      // It connects, and then hears nothing.
      await second.routeWebSocket("**/v1/live", () => undefined);
      const question = await ask(a, "twice");
      await second.goto(`${WEB}/sessions/${a.runId}`);
      await card(second, "touch twice").waitFor();
      await approve(card(page, "touch twice"));
      await until("twice", () => one.made("twice"));
      await press(card(second, "touch twice"), "Deny");
      await second.getByText("only the first answer counts").waitFor();
      await second.close();
      const all = await actions(question.id);
      equal(all.filter((action) => action === "answered").length, 1);
      return { audit: all };
    },
  );

  await journey(
    "an answer given while the machine is cut off arrives later",
    async () => {
      await visit(page, a.runId);
      const question = await ask(a, "cut");
      await one.call("network", { up: false });
      const found = card(page, "touch cut");
      await approve(found);
      await found
        .getByText("Saved. Waiting for the machine to connect.")
        .waitFor();
      await page.screenshot({
        path: join(shots, "offline-machine.png"),
        fullPage: true,
      });
      equal(await one.made("cut"), false);
      await one.call("network", { up: true });
      await found.getByText(PASSED).waitFor({ timeout: 40_000 });
      await until("cut", () => one.made("cut"));
      return { audit: await settled(question.id, "handed_off") };
    },
  );
  await journey("the server restarts between question and answer", async () => {
    await visit(page, x.runId);
    const question = await ask(x, "restart");
    await card(page, "touch restart").waitFor();
    await stack.stopServer("SIGKILL");
    await page.getByText("Not live. Trying to reconnect…").waitFor();
    await approve(card(page, "touch restart"));
    await card(page, "touch restart")
      .getByRole("alert")
      .filter({ hasText: /\w/u })
      .waitFor();
    await page.screenshot({
      path: join(shots, "server-gone.png"),
      fullPage: true,
    });
    await stack.startServer();
    await press(card(page, "touch restart"), "Approve");
    await until("restart", () => one.made("restart"), 40_000);
    const audit = await settled(question.id, "handed_off", 40_000);
    equal(audit.filter((action) => action === "answered").length, 1);
    return { audit };
  });
  await journey(
    "the database fails and returns while a question waits",
    async () => {
      await visit(page, a.runId);
      const question = await ask(a, "db");
      const found = card(page, "touch db");
      await found.waitFor();
      stack.stopDatabase();
      await approve(found);
      await found
        .getByRole("alert")
        .filter({ hasText: /\w/u })
        .waitFor({ timeout: 40_000 });
      equal(await one.made("db"), false);
      await stack.startDatabase();
      await until(
        "answer",
        async () => {
          if (await one.made("db")) return true;
          const button = found.getByRole("button", {
            name: "Approve",
            exact: true,
          });
          if (await button.isEnabled().catch(() => false)) await button.click();
          await sleep(1_000);
          return one.made("db");
        },
        60_000,
      );
      const audit = await settled(question.id, "handed_off", 40_000);
      equal(audit.filter((action) => action === "answered").length, 1);
      return { audit };
    },
  );

  await journey(
    "another account sees and answers nothing of the first",
    async () => {
      const question = await ask(a, "guard");
      await show(other, `/sessions/${a.runId}`);
      await other
        .getByText("no longer exists, or belongs to another")
        .waitFor();
      await other.screenshot({
        path: join(shots, "not-found.png"),
        fullPage: true,
      });
      const decision = { kind: "permission", action: "approve" };
      const attempts = [
        await callApi(other, "interventions.decide", {
          ...{ id: question.id, sessionId: a.runId, decision },
        }),
        await callApi(other, "interventions.decide", {
          ...{ id: question.id, sessionId: foreign.runId, decision },
        }),
      ];
      for (const { status, text } of attempts) {
        equal(status, 404);
        ok(!text.includes("guard"));
      }
      await show(other, "/sessions");
      await other.getByText(foreign.id.slice(-8)).waitFor();
      equal(await other.getByText(a.id.slice(-8)).count(), 0);
      equal(await one.made("guard"), false);
      // The question itself was not harmed.
      await visit(page, a.runId);
      await press(card(page, "touch guard"), "Deny");
      await settled(question.id, "handed_off");
      return { statuses: attempts.map(({ status }) => status) };
    },
  );
  await journey(
    "a foreign machine cannot touch another machine's question",
    async () => {
      const question = await ask(a, "device");
      const result = await three.call<Record<string, unknown>>("attack", {
        ...{ runId: a.runId, id: question.id },
      });
      deepStrictEqual(result, {
        ...{ register: 409, report: "200 unknown", human: 401, stream: 401 },
        ...{ socketFrame: "closed unknown", badToken: 401, withOrigin: 403 },
      });
      equal((await openQuestion(a.runId)).id, question.id);
      await visit(page, a.runId);
      await press(card(page, "touch device"), "Deny");
      await settled(question.id, "handed_off");
      return result;
    },
  );

  await journey(
    "secrets in a command are hidden before they leave",
    async () => {
      await visit(page, b.runId);
      const question = await ask(b, "secret", "secret");
      const found = card(page, "touch secret");
      await found.getByText("API_TOKEN=[hidden] touch secret").waitFor();
      await approve(found);
      await until("secret", () => one.made("secret"));
      const stored = JSON.stringify(await questions(b.runId));
      ok(!stored.includes("synthetic-secret-value"));
      await settled(question.id, "handed_off");
      return { stored: "API_TOKEN=[hidden] touch secret" };
    },
  );

  for (const [command, words] of [
    ["unremote", "Remote answers were turned off"],
    ["unshare", "no longer shared"],
    ["untrack", "no longer shared"],
  ] as const)
    await journey(
      `${command} while a question waits hands it back to the terminal`,
      async () => {
        const name = `end${command.slice(2, 5)}`;
        const own = await session(one, name, "claude");
        await visit(page, own.runId);
        const question = await ask(own, name);
        await card(page, `touch ${name}`).waitFor();
        await one.matka(command, own.id);
        await settled(question.id, "cancelled");
        const view = page.getByText(words);
        await view.first().waitFor();
        await until("own prompt", async () => (await one.state(name)).asked);
        equal(await one.made(name), false);
        await one.call("reply", { name, allow: true });
        await until(name, () => one.made(name));
        return { audit: await actions(question.id) };
      },
    );
  await journey("interrupting the agent closes its question", async () => {
    await visit(page, b.runId);
    const question = await ask(b, "stop");
    await card(page, "touch stop").waitFor();
    await one.call("interrupt", { name: "b" });
    await settled(question.id, "cancelled");
    await card(page, "touch stop").waitFor({ state: "detached" });
    equal(await one.made("stop"), false);
    return { audit: await actions(question.id) };
  });
  await journey("a resumed session goes on once that is chosen", async () => {
    const own = await session(one, "resume", "claude");
    await one.call("close", { name: "resume" });
    await until("end", async () => (await runOf(own.id)).endedAt !== null);
    await visit(page, own.runId);
    await page.getByText("Ended", { exact: true }).first().waitFor();
    await one.open("again", "claude", "none", own.id);
    await one.prompt("again", "LAB:touch FILE-again");
    await until("own prompt", async () => (await one.state("again")).asked);
    equal((await runs(own.id)).length, 1);
    equal((await questions(own.runId)).length, 0);
    notEqual((await runOf(own.id)).endedAt, null);
    await one.call("reply", { name: "again", allow: false });
    // Tracking goes on in the same entry. Answers need a choice of their own.
    await one.consent(own.id, "track");
    await page.getByText("Went on. Matka saw nothing since").waitFor();
    await one.prompt("again", "LAB:touch FILE-more");
    await until("own prompt", async () => (await one.state("again")).asked);
    equal((await questions(own.runId)).length, 0);
    await one.call("reply", { name: "again", allow: false });
    await one.consent(own.id, "remote");
    const question = await ask({ ...own, name: "again" }, "answered");
    await approve(card(page, "touch answered"));
    await until("answered", () => one.made("answered"));
    const all = await runs(own.id);
    deepStrictEqual(
      all.map(({ id, endedAt }) => [id, endedAt]),
      [[own.runId, null]],
    );
    return { runs: all.length, audit: await actions(question.id) };
  });

  for (const [title, agent] of [
    ["Claude Code", "claude"],
    ["Codex", "codex"],
  ] as const)
    await journey(
      `every hook that Matka installs in ${title} is kept for its session`,
      async () => {
        const name = `all_${agent}`;
        const own = await session(one, name, agent);
        const seen = () => one.call<string[]>("hooks", { session: own.id });
        // Tracking starts after the first turn, and so do the events.
        const first = await seen();
        const allow = async (command: string) => {
          await openQuestion(own.runId);
          await visit(page, own.runId);
          await approve(card(page, command));
        };
        const { turns } = await one.state(name);
        await one.prompt(name, `LAB:touch FILE-${name}`);
        await allow(`touch ${name}`);
        await idle(own, turns + 1);
        ok(await one.made(name));
        if (agent === "claude") await one.turn(name, "LAB:fail");
        await one.turn(name, "LAB:subagent");
        await until("subagent", async () =>
          (await seen()).includes("SubagentStop"),
        );
        await sleep(1_500);
        await one.turn(name, "LAB:apierror");
        // Hooks at the end of a turn may finish after its result.
        if (agent === "claude")
          await until("failure", async () =>
            (await seen()).includes("StopFailure"),
          );
        await sleep(1_000);
        const before = await seen();
        await one.turn(
          name,
          agent === "claude" ? "/matka status" : "$matka status",
        );
        const control = (await seen()).slice(before.length);
        await one.prompt(name, "LAB:hang");
        await sleep(1_000);
        await one.call("interrupt", { name });
        await until("interrupt", async () =>
          (await seen()).includes("Interrupt"),
        );
        // The summary is written by the script's newest step, so not by "hang".
        await one.turn(name, "LAB:plain");
        await one.call("compact", { name });
        await one.call("end", { name });
        await until("end", async () => (await seen()).includes("SessionEnd"));
        const { adapters } = await import("@matka/adapters");
        const installed = new Set<string>(
          adapters[agent === "claude" ? "claude_code" : "codex"].hooks.map(
            ({ event }) => event,
          ),
        );
        const all = await seen();
        const missing = [...installed].filter((hook) => !all.includes(hook));
        // Commands for Matka itself are answered, not kept.
        const expected = [...all.slice(first.length, before.length)]
          .concat(all.slice(before.length + control.length))
          .filter((hook) => installed.has(hook))
          .filter((hook) => hook !== "UserPromptExpansion")
          .sort();
        let kept: string[] = [];
        await until("events", async () => {
          kept = (
            await stack.database.db
              .select()
              .from(schema.events)
              .where(eq(schema.events.sessionId, own.runId))
          )
            .map(({ payload }) => String(payload.data["source"]))
            .sort();
          return kept.length > expected.length;
        }).catch(() => undefined);
        // Sharing itself adds one entry that no hook reported.
        deepStrictEqual(
          kept.filter((hook) => installed.has(hook)),
          expected,
        );
        deepStrictEqual(missing, []);
        await visit(page, own.runId);
        await page.getByText("Session ended", { exact: true }).waitFor();
        await page.getByText("Interrupted", { exact: true }).first().waitFor();
        return {
          ...{ installed: installed.size, control, events: kept.length },
          kinds: [...new Set(expected)],
        };
      },
    );

  await journey(
    "the connection stays when nothing waits and nobody may answer",
    async () => {
      const before = await one.sockets();
      equal(before.now, 1);
      for (const { id } of [x, y]) await one.matka("unremote", id);
      // Earlier versions closed it after a minute without questions.
      await sleep(70_000);
      deepStrictEqual(await one.sockets(), before);
      return before;
    },
  );
  await journey(
    "an unanswered Codex question returns to its own prompt",
    async () => {
      const own = await session(one, "slow", "codex");
      const started = Date.now();
      const question = await ask(own, "slow");
      equal((await one.state("slow")).asked, false);
      await until(
        "own prompt",
        async () => (await one.state("slow")).asked,
        150_000,
      );
      const seconds = Math.round((Date.now() - started) / 1_000);
      ok(seconds >= 100 && seconds <= 135, String(seconds));
      equal(await one.made("slow"), false);
      await one.call("reply", { name: "slow", allow: true });
      await until("slow", () => one.made("slow"));
      return {
        seconds,
        audit: await until("end", async () => {
          const all = await actions(question.id);
          return all.length > 1 && all;
        }),
      };
    },
  );
  await journey(
    "a message that no agent asked for reaches exactly one session",
    async () => {
      await visit(page, b.runId);
      await page.getByText("This session takes no messages").waitFor();
      equal(
        await page.getByRole("button", { name: "Send message" }).count(),
        0,
      );
      const found: Record<string, string[]> = {};
      for (const target of [a, x]) {
        await one.matka("remote", target.id, "--prompts", "--yes");
        await visit(page, target.runId);
        await page.getByText(`${target.id.slice(-8)} on lab-one.`).waitFor();
        const text = `LAB:plain ${sentinel(" steer")}`;
        const steer = page.getByRole("region", { name: "Send a message" });
        await steer.getByRole("textbox").fill(text);
        await press(steer, "Send message");
        // Claude Code reads it when its turn is about to end.
        if (target === a) {
          await steer.getByText(/^The machine has it/u).waitFor();
          await one.prompt(a.name, "LAB:plain");
        }
        await steer.getByText(PASSED).waitFor();
        found[target.agent] = await until("model", async () => {
          const all = await one.reached(text);
          return all.length > 0 && all;
        });
        deepStrictEqual(found[target.agent], [target.name]);
        ok(!(await one.matka("logs")).includes(text));
      }
      return { reached: found };
    },
  );
  await journey(
    "the pages say at once when a machine is cut off, and what it did",
    async () => {
      await show(page, "/devices");
      const row = page.getByRole("listitem").filter({ hasText: "lab-one" });
      await row.getByText(/^Connected/u).waitFor();
      await one.call("network", { up: false });
      await row.getByText(/^Not connected/u).waitFor({ timeout: 60_000 });
      await one.call("network", { up: true });
      await row.getByText(/^Connected/u).waitFor({ timeout: 60_000 });
      await row.getByRole("link", { name: "Activity of lab-one" }).click();
      await page.getByRole("heading", { name: "Activity", level: 1 }).waitFor();
      equal(
        await page.getByLabel("Show", { exact: true }).inputValue(),
        "events",
      );
      await page.getByText("Finished its turn").first().waitFor();
      const events = page.getByRole("list").getByRole("listitem");
      equal(await events.filter({ hasText: "lab-two" }).count(), 0);
      equal(await page.getByText("lab-three").count(), 0);
      await page.screenshot({ path: join(shots, "machine-activity.png") });
      return { events: await events.count() };
    },
  );
  await journey(
    "a killed daemon leaves the prompt at the machine",
    async () => {
      const own = await session(two, "kill", "claude");
      const question = await ask(own, "kill");
      await two.call("stopDaemon", { signal: "SIGKILL" });
      await until("own prompt", async () => (await two.state("kill")).asked);
      await two.call("startDaemon");
      await settled(question.id, "cancelled", 40_000);
      await visit(page, own.runId);
      equal(await two.made("kill"), false);
      await two.call("reply", { name: "kill", allow: true });
      await until("kill", () => two.made("kill"));
      return { audit: await actions(question.id) };
    },
  );
  await journey("logging out ends the machine's questions", async () => {
    const own = await session(two, "logout", "claude");
    const question = await ask(own, "logout");
    await two.matka("logout");
    await settled(question.id, "cancelled");
    await until("own prompt", async () => (await two.state("logout")).asked);
    await two.call("reply", { name: "logout", allow: false });
    return { audit: await actions(question.id) };
  });
  await journey(
    "revoking a machine in the browser stops it at once",
    async () => {
      const question = await ask(a, "revoke");
      await show(page, "/devices");
      await press(page, "Revoke lab-one");
      await press(page, "Revoke access");
      await settled(question.id, "cancelled");
      await until("own prompt", async () => (await one.state("a")).asked);
      await until("socket", async () => (await one.sockets()).now === 0);
      equal(await one.made("revoke"), false);
      await one.call("reply", { name: "a", allow: false });
      await visit(page, a.runId);
      await page.getByText("access was revoked").first().waitFor();
      return { audit: await actions(question.id) };
    },
  );

  await journey(
    "what a run prints is followed live, as text, by its owner only",
    async () => {
      // Its daemon runs in the background, as `matka-cli run --detach` needs.
      const four = new World("lab-four", root);
      worlds.push(four);
      bridges.push(await stack.bridge(four.bridge));
      await four.ready();
      await pair(four, person(alice), false, false);
      const { run: short, session: id } = await four.call<{
        run: string;
        session: string;
      }>("printer", { name: "shown", lines: 200 });
      await until("printer", async () =>
        (await four.matka("sessions")).includes(id.slice(-8)),
      );
      await four.matka("track", id);
      await four.matka("share", id, "--yes");
      const { id: runId } = await runOf(id);
      await visit(page, runId);
      await press(page, "Allow terminal output");
      await page.getByText("Nothing was sent yet").waitFor();
      await four.matka("logs", short, "upload", "--yes");
      await four.call("print", { name: "shown" });
      const output = page.getByRole("region", { name: /^Output of/u });
      await output.getByText("PRINTED shown 199 .").waitFor();
      const lines = await output.evaluate((region) =>
        [...region.children].map((line) => line.textContent),
      );
      deepStrictEqual(
        lines.filter((line) => line.startsWith("PRINTED")),
        Array.from({ length: 200 }, (_, n) => `PRINTED shown ${String(n)} .`),
      );
      await page.screenshot({ path: join(shots, "terminal.png") });
      await page.getByLabel("Show only lines with").fill("shown 42 ");
      await page.getByText("1 matching lines").waitFor();
      // Neither a sibling nor another account has any of it.
      await visit(page, b.runId);
      equal(await page.getByText("PRINTED").count(), 0);
      await show(other, `/sessions/${runId}`);
      await other
        .getByText(/^That no longer exists/u)
        .first()
        .waitFor();
      equal(await other.getByText("PRINTED").count(), 0);
      await visit(page, runId);
      await press(page, "Delete…");
      await press(page, "Delete output");
      await output.getByText("PRINTED").first().waitFor({ state: "detached" });
      return { lines: 200 };
    },
  );
  await journey("the history shows every step", async () => {
    await show(page, "/activity");
    await page.getByText("Passed to the agent").first().waitFor();
    await page.screenshot({ path: join(shots, "activity.png") });
    equal(await page.getByText("lab-three").count(), 0);
    const count = (await stack.database.db.select().from(schema.approvalAudit))
      .length;
    return { stored: count };
  });
  await journey(
    "pages pass automated accessibility checks, also when narrow",
    async () => {
      const { default: axe } = await import("axe-core");
      const found: Record<string, string[]> = {};
      for (const [width, height] of [
        [1000, 800],
        [320, 640],
      ] as const)
        for (const path of [
          "/sessions",
          `/sessions/${a.runId}`,
          "/activity",
          "/activity?show=events",
          "/devices",
        ]) {
          await page.setViewportSize({ width, height });
          await show(page, path);
          await page.getByRole("heading", { level: 1 }).waitFor();
          await sleep(700);
          const wide = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth,
          );
          ok(!wide, `${path} scrolls sideways at ${String(width)}`);
          await page.evaluate(axe.source);
          const violations = await page.evaluate(async () => {
            const { axe: tool } = window as unknown as {
              axe: {
                run: (options: object) => Promise<{
                  violations: { id: string; nodes: { html: string }[] }[];
                }>;
              };
            };
            const { violations: all } = await tool.run({
              runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
            });
            return all.map(({ id, nodes }) => `${id}: ${nodes[0]?.html ?? ""}`);
          });
          if (violations.length) found[`${path} ${String(width)}`] = violations;
          if (width === 320)
            await page.screenshot({
              path: join(
                shots,
                `narrow-${path.split("/")[1]?.replace("?show=", "-") ?? ""}${path.split("/").length > 2 ? "-one" : ""}.png`,
              ),
            });
        }
      deepStrictEqual(found, {});
      await page.setViewportSize({ width: 1000, height: 800 });
      return { pages: 10, violations: 0, axe: axe.version };
    },
  );
  await journey(
    "signing out and in as someone else shows nothing of before",
    async () => {
      await show(page, "/sessions");
      await page.getByText("Live", { exact: true }).waitFor();
      await page.locator(".cl-userButtonTrigger").click();
      await page.getByText("Sign out", { exact: true }).click();
      await page.waitForURL(WEB + "/");
      await show(page, "/sessions");
      ok(page.url().includes("/sign-in"));
      await signIn(person(bob), "/sessions", page);
      await page.getByText(foreign.id.slice(-8)).waitFor();
      equal(await page.getByText(a.id.slice(-8)).count(), 0);
      return { redirected: true };
    },
  );
  await journey("nothing private is in the logs or in web addresses", () => {
    const fromWorkers = stack.workerLogs();
    const logs = [...stack.logs, ...stack.webLogs, fromWorkers].join("");
    ok(logs.length > 1_000);
    for (const secret of [
      ...sentinels,
      ...["touch ", "Which color", "matka_dev_", "synthetic-secret", "Bearer "],
      ...[person(alice).email, person(bob).email],
    ])
      ok(!logs.includes(secret), "Logged: " + secret.slice(0, 12));
    const errors = [...person(alice).errors, ...person(bob).errors];
    deepStrictEqual(errors, []);
    const batchesStoredByWorkers =
      fromWorkers.split("batch processed").length - 1;
    if (fromWorkers) ok(batchesStoredByWorkers > 0);
    return { logBytes: logs.length, batchesStoredByWorkers };
  });
  for (const server of bridges) server.close();
} catch (error) {
  console.error("The lab ended early:", error);
} finally {
  for (const world of worlds) world.stop();
  await browser.close();
  const people = await Promise.all(
    [alice, bob].map((value) =>
      value
        ? deletePerson(value).then(() => "deleted")
        : Promise.resolve("not created"),
    ),
  );
  const cleanup = { ...(await stack.close()), testUsers: people };
  const version = (name: string) =>
    execFileSync(name, ["--version"], { encoding: "utf8" }).trim();
  const failed = journeys.filter(({ passed }) => !passed);
  const report = {
    real: "Claude Code and Codex binaries, hooks, CLI, daemons, SQLite, HTTP, WebSocket, PostgreSQL in Docker, dashboard in Chromium, Clerk development accounts",
    simulated:
      "model answers; three logical machines are namespaces of one computer",
    versions: { claude: version("claude"), codex: version("codex") },
    ...{ passed: journeys.length - failed.length, failed: failed.length },
    ...{ journeys, cleanup },
  };
  const target = record
    ? join(repo, "docs/testing/results/live-lab.json")
    : join(root, "report.json");
  mkdirSync(resolve(target, ".."), { recursive: true });
  writeFileSync(target, JSON.stringify(report, null, 2) + "\n");
  console.log(
    `${String(report.passed)} passed, ${String(report.failed)} failed. ${target}`,
  );
  if (failed.length) console.log("Evidence kept in", root);
  else if (record) rmSync(root, { recursive: true, force: true });
  process.exit(failed.length || !journeys.length ? 1 : 0);
}
