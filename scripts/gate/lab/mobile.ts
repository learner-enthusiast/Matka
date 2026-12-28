import { deepStrictEqual, equal, ok } from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { loadEnvFile } from "node:process";
import { eq, schema } from "@matka/db/testing";
import {
  createPerson,
  deletePerson,
  launchBrowser,
  signIn,
  type Person,
} from "./people.ts";
import { Phone } from "./phone.ts";
import { Stack, WEB } from "./stack.ts";
import { sleep, until, World, type AgentName } from "./world-client.ts";

/**
 * Real Claude Code and Codex sessions, answered in the phone app on an Android
 * emulator by people signed in with Clerk.
 *
 *   MATKA_LAB_PHONE=emulator-5580 MATKA_LAB_TOOLS=<dir with maestro/> \
 *     node lab/mobile.ts [--record] [part of a journey's name...]
 *
 * Simulated: the model's words, that the machines are namespaces of this
 * computer, and the phone. The app is a release build from phone-app.ts.
 */
const repo = resolve(import.meta.dirname, "../../..");
loadEnvFile(join(repo, ".env"));
const args = process.argv.slice(2);
const record = args.includes("--record");
const only = args.filter((arg) => !arg.startsWith("--"));
const run = randomBytes(3).toString("hex");
const root = mkdtempSync(join(tmpdir(), `matka-phone-lab-${run}-`));
const shots = record
  ? join(repo, "docs/screenshots/part-03")
  : join(root, "shots");
mkdirSync(shots, { recursive: true });
const phone = new Phone(
  process.env["MATKA_LAB_PHONE"] ?? "emulator-5580",
  process.env["MATKA_LAB_TOOLS"] ?? "",
);
const shot = (name: string) => {
  phone.screenshot(join(shots, name + ".png"));
};

type Evidence = Record<string, unknown>;
type Journey = { id: string; title: string; passed: boolean; ms: number } & {
  evidence?: Evidence;
  failure?: string;
};
const journeys: Journey[] = [];
const opened: { world: World; name: string }[] = [];
let count = 0;
async function journey(
  title: string,
  body: () => Promise<Evidence>,
  needed = false,
): Promise<void> {
  const id = `M${String(++count).padStart(2, "0")}`;
  if (!needed && only.length && !only.some((part) => title.includes(part)))
    return;
  const started = Date.now();
  const done = (rest: Partial<Journey> & { passed: boolean }) => {
    journeys.push({ id, title, ms: Date.now() - started, ...rest });
    console.log(rest.passed ? "✓" : "✗", id, title, rest.failure ?? "");
  };
  try {
    done({ passed: true, evidence: await body() });
  } catch (error) {
    phone.screenshot(join(root, `${id}-failed.png`));
    writeFileSync(join(root, `${id}-server.txt`), stack.logs.join(""));
    done({ passed: false, failure: String(error).slice(0, 1_200) });
    phone.connect(true);
    if (needed) throw error;
    // An agent that still waits would spoil the journeys after this one.
    for (const { world, name } of opened)
      if ((await world.state(name)).asked)
        await world.call("interrupt", { name });
  }
}

const stack = new Stack(run);
const worlds: World[] = [];
let alice!: Person, bob!: Person;
const people: Person[] = [];
const browser = await launchBrowser();
const sentinels: string[] = [];
const sentinel = (text = "") => {
  const value = `S-${randomBytes(6).toString("hex")}${text}`;
  sentinels.push(value);
  return value;
};

const runs = (agentSessionId: string) =>
  stack.database.db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.agentSessionId, agentSessionId));
const questions = (runId: string) =>
  stack.database.db
    .select()
    .from(schema.pendingInputs)
    .where(eq(schema.pendingInputs.sessionId, runId))
    .orderBy(schema.pendingInputs.createdAt);
const openQuestion = (runId: string) =>
  until("question", async () =>
    (await questions(runId)).find(
      ({ status, type }) => status === "waiting" && type !== "reply",
    ),
  );
const actions = async (questionId: string) =>
  (
    await stack.database.db
      .select()
      .from(schema.approvalAudit)
      .where(eq(schema.approvalAudit.pendingInputId, questionId))
      .orderBy(schema.approvalAudit.createdAt)
  ).map(({ action }) => action);
const settled = (questionId: string, action: string, ms = 20_000) =>
  until(
    "audit " + action,
    async () => {
      const all = await actions(questionId);
      return all.some((one) => one === action) && all;
    },
    ms,
  );

async function session(
  world: World,
  name: string,
  agent: AgentName,
  consent: Parameters<World["open"]>[2] = "remote",
) {
  const id = await world.open(name, agent, consent);
  opened.push({ world, name });
  const runId =
    consent === "share" || consent === "remote"
      ? (await until("run", async () => (await runs(id)).at(-1))).id
      : "";
  return { world, name, agent, id, runId };
}
type Session = Awaited<ReturnType<typeof session>>;
async function ask(
  { world, name, runId }: Session,
  file: string,
  kind = "touch",
) {
  await world.prompt(name, `LAB:${kind} FILE-${file}`);
  return openQuestion(runId);
}
const label = ({ agent, id }: Session) =>
  `${agent === "claude" ? "Claude Code" : "Codex"} ${id.slice(-8)}`;

/** Pairing stays in the browser, as it is for a person. */
async function pair(
  world: World,
  owner: Person,
  first: boolean,
  daemon = true,
) {
  const code = await world.call<string>("login");
  const { page } = owner;
  if (first) await signIn(owner, "/device/activate");
  else await page.goto(WEB + "/device/activate");
  await page.getByRole("textbox").fill(code);
  const press = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await press("Continue");
  await page.getByText("Approve this machine?").waitFor();
  await press("Approve");
  await page.getByText("Return to your terminal").waitFor();
  equal((await world.call<{ code: number }>("loggedIn")).code, 0);
  if (daemon) await world.call("startDaemon");
}

const PASSED = /^Passed to (Claude Code|Codex)/u;
async function signInOnPhone({ email, password }: Person) {
  await phone.waitFor("Email address");
  await phone.fill(email);
  phone.hideKeyboard();
  await phone.tap("Continue");
  await phone.waitFor(/^Signing in as/u);
  await phone.waitFor("Password");
  await phone.fill(password);
  phone.hideKeyboard();
  await phone.tap("Continue");
  await phone.waitFor(/^Enter the code we sent/u);
  // Clerk's documented code for its test addresses. No mail is sent.
  await phone.fill("424242");
  phone.hideKeyboard();
  await phone.tap("Continue");
}
const tab = (name: string) =>
  phone.tap(new RegExp(`^${name}( \\(\\d+\\)|, \\d+ waiting)?$`, "u"));
/** By the inbox, as a person who sees a question there. */
async function openFromInbox(text: string) {
  phone.open("matka:///");
  await phone.tap(text, true);
  await phone.waitFor("Question");
}
const openLink = async (kind: "sessions" | "questions", id: string) => {
  phone.open(`matka:///${kind}/${id}`);
  await phone.waitFor(kind === "sessions" ? "Session" : "Question");
};
async function approve() {
  await phone.tap("Approve…", true);
  await phone.waitFor(/goes ahead at once/u);
  await phone.tap("Approve", true);
}
await phone.listen();
try {
  phone.adb("install", "-r", process.env["MATKA_LAB_APK"] ?? "");
  phone.shell("pm", "clear", phone.app);
  phone.shell("settings", "put", "system", "font_scale", "1.0");
  phone.adb("logcat", "-c");
  phone.connect(true);
  for (const name of ["lab-one", "lab-two", "lab-three"])
    worlds.push(new World(name, root));
  const [one, two, three] = worlds;
  if (!one || !two || !three) throw new Error("No machines");
  await Promise.all([stack.start(), phone.ready()]);
  const bridges = await Promise.all(
    worlds.map((world) => stack.bridge(world.bridge)),
  );
  await Promise.all(worlds.map((world) => world.ready()));
  for (const name of ["alice", "bob"])
    people.push(await createPerson(browser, name, run));
  [alice, bob] = people as [Person, Person];

  await journey(
    "machines of two accounts are paired in the browser",
    async () => {
      await Promise.all([
        pair(one, alice, true).then(() => pair(two, alice, false)),
        pair(three, bob, true),
      ]);
      const devices = await stack.database.db.select().from(schema.devices);
      equal(devices.length, 3);
      return { machines: devices.map(({ name }) => name).sort() };
    },
    true,
  );
  await journey(
    "a server that does not admit the app refuses its real token",
    async () => {
      phone.open();
      await phone.waitFor("Sign in to Matka", 60_000);
      shot("sign-in");
      await signInOnPhone(alice);
      await phone.waitFor(/^Your session has ended/u, 30_000);
      await phone.waitFor(/^Not live\. Sign in again/u);
      await stack.stopServer();
      stack.native = true;
      await stack.startServer();
      return { refused: true };
    },
    true,
  );
  await journey(
    "after the server admits the app, the same sign-in works",
    async () => {
      phone.kill();
      phone.open();
      await phone.waitFor("Nothing is waiting for you.", 30_000);
      await phone.waitFor("Live");
      shot("inbox-empty");
      return { live: true, keptSignIn: true };
    },
    true,
  );
  let a!: Session, b!: Session, x!: Session, y!: Session, t!: Session;
  let foreign!: Session, quiet!: Session;
  await journey(
    "only shared sessions of this account appear, and appear live",
    async () => {
      await tab("Sessions");
      await phone.waitFor("No sessions are shared yet");
      quiet = await session(one, "quiet", "claude", "track");
      a = await session(one, "a", "claude");
      await phone.waitFor(`${label(a)} on lab-one`);
      [b, x, y, t, foreign] = await Promise.all([
        session(one, "b", "claude"),
        session(one, "x", "codex"),
        session(one, "y", "codex"),
        session(two, "t", "claude"),
        session(three, "f", "claude"),
      ]);
      for (const own of [b, x, y])
        await phone.reach(`${label(own)} on lab-one`);
      for (const other of [quiet, foreign])
        equal(await phone.sees(new RegExp(other.id.slice(-8), "u")), false);
      return { shared: 5, hidden: 2 };
    },
    true,
  );

  await journey(
    "the timeline shows the hooks of a real turn in order",
    async () => {
      await a.world.turn("a", "LAB:read");
      await a.world.turn("a", "LAB:plain");
      const rows = await until("events", async () => {
        const all = await stack.database.db
          .select()
          .from(schema.events)
          .where(eq(schema.events.sessionId, a.runId))
          .orderBy(schema.events.seq);
        return all.at(-1)?.type === "turn.completed" && all.length > 6 && all;
      });
      await openLink("sessions", a.runId);
      await phone.waitFor(label(a));
      shot("session");
      await phone.reach("Events");
      // From the newest to the first, collected while scrolling.
      const seen: string[] = [];
      for (let i = 0; i < 15; i++) {
        const screen = (await phone.screen())
          .filter(({ text }) => /, from \w+$/u.test(text))
          .map(({ text }) => text.replace(/^.*, from /u, ""));
        const overlap = Array.from(
          { length: Math.min(seen.length, screen.length) + 1 },
          (_, size) => size,
        )
          .reverse()
          .find(
            (size) =>
              size === 0 ||
              seen.slice(-size).join() === screen.slice(0, size).join(),
          );
        seen.push(...screen.slice(overlap ?? 0));
        if (await phone.sees("That is everything since sharing started."))
          break;
        phone.swipe(true);
        await sleep(700);
      }
      const hooks = rows
        .map(({ payload }) => String(payload.data["source"]))
        .filter((source) => source !== "matka")
        .reverse();
      deepStrictEqual(seen, hooks);
      shot("timeline");
      return { hooks };
    },
  );

  for (const [title, of, near] of [
    ["Claude Code", () => a, () => b],
    ["Codex", () => x, () => y],
  ] as const) {
    await journey(`approve a command of ${title} on the phone`, async () => {
      const own = of();
      const neighbour = near();
      const before = (await neighbour.world.state(neighbour.name)).turns;
      const file = `ok${title.slice(0, 2)}`;
      phone.open("matka:///");
      const question = await ask(own, file);
      // It appears by itself, with the session and the machine.
      await phone.waitFor(`touch ${file}`);
      ok(await phone.sees(`${label(own)} on lab-one`));
      if (title === "Claude Code") shot("inbox");
      await phone.tap(`touch ${file}`);
      await phone.waitFor("Question");
      ok(!(await own.world.made(file)), "Ran before the answer");
      if (title === "Claude Code") shot("permission");
      await phone.tap("Approve…");
      await phone.waitFor(/goes ahead at once/u);
      if (title === "Claude Code") shot("confirm");
      ok(!(await own.world.made(file)), "Ran before it was confirmed");
      await phone.tap("Approve");
      await phone.waitFor(PASSED);
      await until("command", () => own.world.made(file));
      if (title === "Claude Code") shot("passed");
      equal((await neighbour.world.state(neighbour.name)).turns, before);
      return {
        commandRan: true,
        audit: await settled(question.id, "handed_off"),
      };
    });
    await journey(`deny a command of ${title} on the phone`, async () => {
      const own = of();
      const file = `no${title.slice(0, 2)}`;
      const { turns } = await own.world.state(own.name);
      const question = await ask(own, file);
      await openFromInbox(`touch ${file}`);
      await phone.tap("Deny");
      await phone.waitFor(PASSED);
      await until(
        "turn",
        async () => (await own.world.state(own.name)).turns > turns,
      );
      equal(await own.world.made(file), false);
      return {
        commandRan: false,
        audit: await settled(question.id, "handed_off"),
      };
    });
  }
  await journey(
    "typed text reaches exactly the Claude Code session that asked",
    async () => {
      const question = await ask(a, "text", "ask");
      await openFromInbox("Which color for text?");
      const text = sentinel(' "quoted" $(id)');
      await phone.reach(/^Your answer\. Choose/u);
      await phone.fill(text);
      shot("question");
      phone.hideKeyboard();
      await phone.tap("Send answer", true);
      await phone.waitFor(PASSED);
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
    "a message reaches exactly the idle Codex session",
    async () => {
      const { turns } = await one.state("x");
      const others = (await one.state("y")).turns;
      const offer = await until("offer", async () =>
        (await questions(x.runId)).find(
          ({ status, type }) => status === "waiting" && type === "reply",
        ),
      );
      await openLink("questions", offer.id);
      await phone.waitFor("Is idle and can take a message");
      const text = `LAB:plain ${sentinel()}`;
      await phone.waitFor(/^Message\. Codex starts/u);
      await phone.fill(text);
      phone.hideKeyboard();
      await phone.tap("Send message", true);
      await phone.waitFor(PASSED);
      await until("turn", async () => (await one.state("x")).turns > turns);
      deepStrictEqual(await one.reached(text), ["x"]);
      equal((await one.state("y")).turns, others);
      equal((await runs(x.id)).length, 1, "A new run was started");
      return { reached: ["x"], sameRun: true };
    },
  );
  await journey(
    "two machines ask at once and are answered in reverse",
    async () => {
      await ask(a, "here");
      await ask(t, "there");
      phone.open("matka:///");
      await phone.waitFor("2 questions are waiting for you.");
      await phone.waitFor(/^Inbox \(2\)$|^Inbox, 2 waiting$/u);
      shot("inbox-two");
      await openFromInbox("touch there");
      await phone.waitFor(/on lab-two/u);
      await approve();
      await until("there", () => two.made("there"));
      equal(await one.made("here"), false);
      equal(await one.made("there"), false);
      await phone.waitFor(PASSED);
      await openFromInbox("touch here");
      await phone.waitFor(/on lab-one/u);
      await phone.tap("Deny");
      await phone.waitFor(PASSED);
      equal(await one.made("here"), false);
      return { machines: 2 };
    },
  );
  await journey("a draft stays with its own question", async () => {
    await ask(a, "drafta", "ask");
    await ask(b, "draftb", "ask");
    const text = sentinel();
    await openFromInbox("Which color for drafta?");
    await phone.reach(/^Your answer/u);
    await phone.fill(text);
    phone.hideKeyboard();
    await openFromInbox("Which color for draftb?");
    equal(await phone.sees(text), false);
    await phone.reach(/^Your answer/u);
    await phone.fill("blue");
    phone.hideKeyboard();
    await phone.tap("Send answer", true);
    await phone.waitFor(PASSED);
    equal((await one.reached(text)).length, 0);
    await openFromInbox("Which color for drafta?");
    await phone.reach(text);
    await phone.tap("Send answer", true);
    await phone.waitFor(PASSED);
    deepStrictEqual(
      await until("text", async () => {
        const all = await one.reached(text);
        return all.length > 0 && all;
      }),
      ["a"],
    );
    return { reached: ["a"] };
  });

  await journey(
    "a link to another account's session or question shows nothing",
    async () => {
      const question = await ask(foreign, "guard");
      await openLink("sessions", foreign.runId);
      await phone.waitFor(/no longer exists, or belongs to another account/u);
      shot("not-found");
      equal(await phone.sees(/lab-three|Events/u), false);
      await openLink("questions", question.id);
      await phone.waitFor(/no longer exists, or belongs to another account/u);
      equal(await phone.sees(/guard|Approve|Deny/u), false);
      phone.open("matka:///sessions/not-an-id");
      await phone.waitFor("There is nothing here");
      equal(await three.made("guard"), false);
      equal((await openQuestion(foreign.runId)).id, question.id);
      await three.call("reply", { name: "f", allow: false });
      return { stillWaiting: true };
    },
  );
  await journey(
    "answering at the machine closes the question on the phone",
    async () => {
      const question = await ask(a, "race");
      await openFromInbox("touch race");
      await until("own prompt", async () => (await one.state("a")).asked);
      await one.call("reply", { name: "a", allow: true });
      await phone.waitFor(/It was answered on the machine\./u);
      equal(await phone.sees("Deny"), false);
      return { audit: await settled(question.id, "cancelled") };
    },
  );
  await journey(
    "an answer without a connection is refused and never sent later",
    async () => {
      const question = await ask(a, "offline");
      await openFromInbox("touch offline");
      phone.connect(false);
      await approve();
      await phone.waitFor(/Cannot reach the Matka server/u, 30_000);
      await phone.waitFor(/may not have been saved/u);
      shot("offline");
      // Meanwhile the person denies it at the computer.
      await until("own prompt", async () => (await one.state("a")).asked);
      await one.call("reply", { name: "a", allow: false });
      await settled(question.id, "cancelled");
      phone.connect(true);
      await phone.waitFor("Live", 60_000);
      await phone.waitFor(/^No answer is needed any more\./u, 40_000);
      equal(await phone.sees(/Cannot reach|may not have been/u), false);
      await sleep(3_000);
      equal(await one.made("offline"), false);
      const audit = await actions(question.id);
      ok(!audit.some((action) => action === "answered"));
      return { audit };
    },
  );
  await journey(
    "the server restarts, and the phone recovers by itself",
    async () => {
      const question = await ask(x, "restart");
      await openFromInbox("touch restart");
      await stack.stopServer("SIGKILL");
      await phone.waitFor(/^Not live\. Reconnecting/u);
      await stack.startServer();
      await phone.waitFor("Live", 60_000);
      await approve();
      await phone.waitFor(PASSED, 40_000);
      await until("restart", () => one.made("restart"), 40_000);
      return { audit: await settled(question.id, "handed_off", 40_000) };
    },
  );
  await journey(
    "in the background nothing stays open, and coming back is current",
    async () => {
      phone.open("matka:///");
      await phone.waitFor("Live");
      const before = phone.connections();
      ok(before > 0);
      phone.home();
      await until(
        "closed connections",
        () => phone.connections() === 0,
        60_000,
      );
      const question = await ask(a, "away");
      // Longer than a sign-in token is valid.
      await sleep(70_000);
      equal(phone.connections(), 0);
      phone.open();
      await phone.waitFor("touch away", 30_000);
      await phone.tap("touch away");
      await approve();
      await phone.waitFor(PASSED);
      await until("away", () => one.made("away"));
      return {
        ...{ open: before, inBackground: 0 },
        audit: await settled(question.id, "handed_off"),
      };
    },
  );
  await journey(
    "a killed app keeps the sign-in and forgets the draft",
    async () => {
      await ask(a, "kill", "ask");
      const text = sentinel();
      await openFromInbox("Which color for kill?");
      await phone.reach(/^Your answer/u);
      await phone.fill(text);
      phone.kill();
      phone.open();
      await phone.waitFor("Which color for kill?", 60_000);
      await phone.tap("Which color for kill?");
      await phone.reach("Send answer");
      equal(await phone.sees(text), false);
      phone.open("matka:///");
      await until("own prompt", async () => (await one.state("a")).asked);
      await one.call("interrupt", { name: "a" });
      await phone.gone("Which color for kill?");
      return { signedIn: true, draftKept: false };
    },
  );
  await journey(
    "a message that no agent asked for is sent from the phone",
    async () => {
      await openLink("sessions", b.runId);
      await phone.reach(/^This session takes no messages/u);
      await one.matka("remote", b.id, "--prompts", "--yes");
      await phone.reach("Send message");
      const text = sentinel();
      await phone.reach(/did not ask for this/u);
      await phone.fill(text);
      phone.hideKeyboard();
      await phone.tap("Send message", true);
      // First where it is said, since the words change while one scrolls.
      await phone.reach(/^(?:Saved|Sent to the machine|The machine has it)/u);
      await phone.waitFor(/^The machine has it/u);
      await one.prompt(b.name, "LAB:plain");
      await phone.waitFor(PASSED);
      shot("steer");
      const reached = await until("model", async () => {
        const all = await one.reached(text);
        return all.length > 0 && all;
      });
      deepStrictEqual(reached, [b.name]);
      return { reached };
    },
  );
  await journey("what a run prints is followed on the phone", async () => {
    const four = new World("lab-four", root);
    worlds.push(four);
    bridges.push(await stack.bridge(four.bridge));
    await four.ready();
    await pair(four, alice, false, false);
    const { run: short, session: id } = await four.call<{
      run: string;
      session: string;
    }>("printer", { name: "shown", lines: 120 });
    await until("printer", async () =>
      (await four.matka("sessions")).includes(id.slice(-8)),
    );
    await four.matka("track", id);
    await four.matka("share", id, "--yes");
    const { id: runId } = await until("run", async () =>
      (await runs(id)).at(-1),
    );
    await openLink("sessions", runId);
    await phone.tap("Terminal output", true);
    await phone.waitFor(/^Your account does not accept terminal output/u);
    await alice.page.goto(`${WEB}/sessions/${runId}`);
    await alice.page
      .getByRole("button", { name: "Allow terminal output" })
      .click();
    await alice.page.getByText("Nothing was sent yet").waitFor();
    await four.matka("logs", short, "upload", "--yes");
    await four.call("print", { name: "shown" });
    // It stays at the end while more arrives.
    await phone.waitFor("PRINTED shown 119 .", 40_000);
    shot("terminal");
    await phone.waitFor("The program ended.", 40_000);
    await openLink("sessions", b.runId);
    await phone.tap("Terminal output", true);
    await phone.waitFor(/^Nothing was sent yet/u);
    equal(await phone.sees(/PRINTED/u), false);
    return { lines: 120 };
  });
  await journey(
    "the phone says when a machine is cut off, and what it did",
    async () => {
      phone.open("matka:///devices");
      await phone.waitFor("Activity of lab-one");
      await one.call("network", { up: false });
      await phone.waitFor(/^Not connected\./u, 60_000);
      await one.call("network", { up: true });
      await phone.gone(/^Not connected\./u);
      await phone.tap("Activity of lab-one", true);
      await phone.waitFor(/^Events of its shared sessions/u);
      await phone.waitFor("Finished its turn");
      equal(await phone.sees(/lab-two|lab-three/u), false);
      shot("machine-activity");
      return { live: true };
    },
  );
  await journey(
    "large text on a small screen keeps everything reachable",
    async () => {
      const question = await ask(b, "small");
      phone.shell("wm", "size", "720x1280");
      phone.shell("wm", "density", "320");
      phone.shell("settings", "put", "system", "font_scale", "2.0");
      try {
        // Android starts the page again, which would swallow the link.
        await sleep(3_000);
        await phone.waitFor("Account", 60_000);
        phone.open("matka:///");
        await phone.waitFor("Inbox");
        await phone.reach("touch small");
        shot("large-text-inbox");
        await phone.tap("touch small", true);
        await phone.waitFor("Question");
        await phone.reach("Approve…");
        shot("large-text-question");
        for (const name of ["sessions", "devices", "account"]) {
          phone.open(`matka:///${name}`);
          await sleep(1_500);
          shot("large-text-" + name);
        }
        await openLink("questions", question.id);
        await phone.tap("Deny", true);
        await phone.waitFor(PASSED);
      } finally {
        phone.shell("wm", "size", "reset");
        phone.shell("wm", "density", "reset");
        phone.shell("settings", "put", "system", "font_scale", "1.0");
        await sleep(3_000);
      }
      return { answered: true };
    },
  );
  await journey(
    "everything to touch is large enough and has a name",
    async () => {
      const density = 420 / 160;
      const checked: Record<string, number> = {};
      await ask(b, "size", "ask");
      for (const path of [
        "",
        "sessions",
        "devices",
        "account",
        "session",
        "question",
      ]) {
        if (path === "session") await openLink("sessions", a.runId);
        else if (path === "question")
          await openFromInbox("Which color for size?");
        else phone.open(`matka:///${path}`);
        await sleep(2_000);
        const { height } = phone.size();
        const nodes = await phone.screen();
        const targets = nodes.filter(
          ({ clickable, box }) =>
            clickable && box.top > 0 && box.bottom < height - 1,
        );
        ok(targets.length > 0);
        // A row that the bar at the bottom covers in part is not too small.
        const tab = nodes.find(
          ({ label, clickable }) => clickable && /^Account\b/u.test(label),
        );
        const bar = tab?.box.top ?? height * 0.88;
        for (const { box, text, label: name, kind } of targets) {
          const what = `${path}: ${text || name || kind}`;
          ok((text || name).trim(), what + " has no name");
          const cut = box.bottom >= bar - 1 && box.top < bar;
          ok(cut || (box.bottom - box.top) / density >= 47.5, what + " height");
          ok((box.right - box.left) / density >= 47.5, what + " width");
        }
        checked[path || "inbox"] = targets.length;
      }
      await one.call("interrupt", { name: "b" });
      return checked;
    },
  );
  await journey(
    "revoking a machine on the phone stops it at once",
    async () => {
      const question = await ask(t, "revoke");
      phone.open("matka:///devices");
      // Its question a moment ago counts as a sign of life.
      await phone.waitFor("Revoke lab-two");
      const seen = (await phone.screen()).map(({ text }) => text);
      const said = seen
        .slice(seen.indexOf("lab-two"))
        .find((text) => text.startsWith("Connected. Last seen"));
      ok(/just now|seconds? ago|\b1 minute ago/u.test(said ?? ""), said);
      await phone.tap("Revoke lab-two", true);
      await phone.waitFor(/must be paired again/u);
      shot("revoke");
      await phone.tap("Revoke access", true);
      await phone.waitFor(/^Access revoked/u);
      const audit = await settled(question.id, "cancelled");
      await until("own prompt", async () => (await two.state("t")).asked);
      equal(await two.made("revoke"), false);
      await two.call("reply", { name: "t", allow: false });
      shot("devices");
      return { audit };
    },
  );
  await journey(
    "signing out and in as someone else shows nothing of before",
    async () => {
      phone.open("matka:///account");
      await phone.waitFor(alice.email);
      shot("account");
      await phone.tap("Sign out");
      await phone.waitFor("Sign in to Matka");
      await until(
        "closed connections",
        () => phone.connections() === 0,
        30_000,
      );
      // A link does not get around the sign-in.
      phone.open(`matka:///sessions/${a.runId}`);
      await phone.waitFor("Sign in to Matka");
      await signInOnPhone(bob);
      await phone.waitFor("Nothing is waiting for you.", 30_000);
      await tab("Sessions");
      await phone.waitFor(`${label(foreign)} on lab-three`);
      equal(await phone.sees(new RegExp(a.id.slice(-8), "u")), false);
      await openLink("sessions", a.runId);
      await phone.waitFor(/belongs to another account/u);
      phone.back();
      return { switched: true };
    },
  );
  await journey("clearing the phone works without a connection", async () => {
    phone.open("matka:///account");
    await phone.waitFor(bob.email);
    phone.connect(false);
    await phone.tap("Clear data…", true);
    await phone.tap("Clear this phone", true);
    await phone.waitFor("Cannot reach the sign-in service", 60_000);
    phone.connect(true);
    await phone.tap("Try again");
    await phone.waitFor("Sign in to Matka", 60_000);
    return { signedOut: true };
  });
  await journey("nothing private is in the logs", async () => {
    const texts = {
      server: [...stack.logs, ...stack.webLogs].join(""),
      phone: phone
        .log()
        .split("\n")
        // The test tool itself says what it types.
        .filter((line) => !/maestro/iu.test(line))
        .join("\n"),
    };
    for (const [where, text] of Object.entries(texts)) {
      ok(text.length > 1_000);
      for (const secret of [
        ...sentinels,
        ...["matka_dev_", "Bearer ", "eyJhbGci", "Which color"],
        ...[alice.password, bob.password],
        ...(where === "server" ? [alice.email, bob.email, "touch "] : []),
      ])
        ok(!text.includes(secret), `${where}: ${secret.slice(0, 12)}`);
    }
    return Promise.resolve({
      serverBytes: texts.server.length,
      phoneBytes: texts.phone.length,
    });
  });
  for (const server of bridges) server.close();
} catch (error) {
  console.error("The lab ended early:", error);
} finally {
  for (const world of worlds) world.stop();
  await browser.close();
  const deleted = await Promise.all(
    people.map((one) => deletePerson(one).then(() => "deleted")),
  );
  const android = phone.shell("getprop", "ro.build.version.release").trim();
  phone.connect(true);
  phone.adb("uninstall", phone.app);
  phone.adb("reverse", "--remove-all");
  phone.stop();
  const cleanup = { ...(await stack.close()), testUsers: deleted };
  const version = (name: string) =>
    execFileSync(name, ["--version"], { encoding: "utf8" }).trim();
  const failed = journeys.filter(({ passed }) => !passed);
  const report = {
    real: "The app as a release build on Android, Claude Code and Codex binaries, hooks, CLI, daemons, HTTP, WebSocket, PostgreSQL in Docker, Clerk development accounts",
    simulated:
      "the phone is an emulator; model answers; three logical machines are namespaces of one computer; the server is reached over adb instead of a network",
    versions: {
      ...{ claude: version("claude"), codex: version("codex"), android },
    },
    ...{ passed: journeys.length - failed.length, failed: failed.length },
    ...{ journeys, cleanup },
  };
  const target = record
    ? join(repo, "docs/testing/results/mobile-lab.json")
    : join(root, "report.json");
  writeFileSync(target, JSON.stringify(report, null, 2) + "\n");
  console.log(
    `${String(report.passed)} passed, ${String(report.failed)} failed. ${target}`,
  );
  if (failed.length) console.log("Evidence kept in", root);
  else if (record) rmSync(root, { recursive: true, force: true });
  process.exit(failed.length || !journeys.length ? 1 : 0);
}
