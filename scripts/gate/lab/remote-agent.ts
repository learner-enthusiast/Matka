/**
 * Starting, resuming and stopping agents, their commands and their subagents,
 * in the dashboard's own components in Chromium, with the server app and
 * PostgreSQL. No agent runs here, and Next.js and Clerk are left out: the agent
 * lab starts the real agents. Pictures go to the folder given as `--out`.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type { LaunchOffer, LaunchReport } from "@matka/protocol";
import { device, until } from "../../../apps/server/test/helpers/device.ts";
import {
  buildHarness,
  disposableDatabase,
} from "../../../apps/server/test/helpers/harness.ts";
import { linkSocket } from "../../../apps/server/test/helpers/link.ts";
import { machine } from "../../../apps/server/test/helpers/machine.ts";
import { browserPage } from "../src/families/web.ts";
import { check, same } from "../src/family.ts";

const at = process.argv.indexOf("--out");
const out = at > 0 ? process.argv[at + 1] : undefined;
if (out) mkdirSync(out, { recursive: true });
const RUNTIME = "0123456789abcdef";

const { database, cleanup } = await disposableDatabase();
const site = await browserPage();
const { home, page, accessible, fits } = site;
// Otherwise a color is measured while a button still fades to it.
await page.emulateMedia({ reducedMotion: "reduce" });
const harness = buildHarness(database, {}, home);
const server = await harness.listen();
await site.start(server.origin);
const main = page.locator("main");
const results: string[] = [];
let failed = 0;
async function step(name: string, work: () => Promise<void>) {
  try {
    await site.guarded(work);
    results.push(`ok      ${name}`);
  } catch (error) {
    failed++;
    results.push(`FAILED  ${name}\n${String(error).slice(0, 1_500)}`);
  }
}
/** Looks at it on a wide and a narrow screen, as a person and as a tool. */
async function look(name: string) {
  for (const width of [1_000, 320]) {
    await page.setViewportSize({ width, height: 900 });
    // axe checks the size of every other target, with the space around it.
    await fits(main.locator("form, section, [role=group]"));
    if (out)
      await page.screenshot({
        path: join(out, `${name}-${String(width)}.png`),
        fullPage: true,
      });
  }
  await page.setViewportSize({ width: 1_000, height: 900 });
  await accessible();
}

const owner = "remote";
const mine = await device(harness, owner);
const link = await linkSocket(server.origin, mine.token);
const api = harness.human(owner);
const ready: Omit<LaunchOffer["agents"][number], "agent"> = {
  ...{ runtime: RUNTIME, version: "2.1.358", state: "ready", modes: ["plan"] },
  models: {
    source: "account",
    items: [
      { id: "opus", name: "Opus 5.6", efforts: ["low", "high"] },
      { id: "haiku", name: "Haiku 5.5", efforts: [] },
    ],
  },
  efforts: ["low", "high"],
  savesModel: false,
  needsPrompt: { start: false, resume: false },
};
const earlier = randomUUID();
const projectId = randomUUID();
const offer: LaunchOffer = {
  policy: randomUUID(),
  agents: [
    { agent: "claude_code", ...ready },
    { agent: "gemini", ...ready, state: "not_set_up", modes: [] },
  ],
  projects: [{ id: projectId, name: "webshop" }],
  conversations: [
    {
      ...{ agent: "claude_code", agentSessionId: earlier, projectId },
      at: "2026-12-28T10:00:00.000Z",
    },
  ],
  ...{ answers: false, limit: 4, running: [] },
  using: [],
};
/** Each once. The server sends one again until the machine has it. */
const launches = () => [
  ...new Map(
    link.frames.flatMap((frame) =>
      frame.type === "launch"
        ? [[frame.command.commandId, frame.command] as const]
        : [],
    ),
  ).values(),
];
const report = (id: string, outcome: LaunchReport["outcome"], more = {}) =>
  link.call("launched", { ...{ v: 1, id, outcome }, ...more });
const show = (part: Parameters<typeof site.show>[1]) =>
  site.show(`human.${owner}`, part);
let runId = "";
let launchId = "";

await step("no machine allows it, and the page says how", async () => {
  await show({ newAgent: true });
  await page.getByText("No connected machine allows").waitFor();
  await look("none");
});
await step("a machine that starts to allow it appears by itself", async () => {
  await link.call("offer", { v: 1, offer });
  await page.getByRole("button", { name: "Start Claude Code" }).waitFor();
  await look("new");
});
await step("an agent that is not ready cannot be started", async () => {
  await page.getByLabel("Agent", { exact: true }).selectOption("gemini");
  await page.getByText(/hooks for Gemini CLI are missing/u).waitFor();
  const button = page.getByRole("button", { name: /^Start / });
  check(await button.isDisabled(), "It can be started");
  await page.getByLabel("Agent", { exact: true }).selectOption("claude_code");
});
await step("an earlier conversation is chosen from a list", async () => {
  await page.getByLabel("Go on with an earlier one").check();
  await page.getByRole("button", { name: "Resume Claude Code" }).click();
  await page.getByText("Choose a session.").waitFor();
  same(launches().length, 0, "Launches");
  const list = page.getByLabel("Earlier session");
  await list.selectOption(earlier);
  await look("earlier");
  await list.selectOption("by-id");
  await page.getByLabel("Session ID").waitFor();
  await page.getByLabel("Start a new session").check();
});
await step("two fast clicks start one agent, with every step", async () => {
  await page.getByLabel(/^Model/u).selectOption("opus");
  await page.getByLabel(/^Effort/u).selectOption("high");
  await page.getByLabel(/^First message/u).fill("fix the tests");
  await page.getByRole("button", { name: "Start Claude Code" }).dblclick();
  const command = await until(() => launches()[0], "the launch");
  launchId = command.commandId;
  check(
    command.request.type === "start" &&
      command.request.model === "opus" &&
      command.request.effort === "high",
    "Another model or effort",
  );
  await report(launchId, "received");
  await report(launchId, "starting");
  await page.getByText("Starting Claude Code…").waitFor();
  runId = await mine.run();
  await report(launchId, "running", { runId, prompt: "applied" });
  await page.getByText(/It has your message\./u).waitFor();
  same(launches().length, 1, "Launches");
  same((await api.launches.list.query({})).items.length, 1, "Requests");
  await look("receipt");
});
await step("a reload shows the same receipt and starts nothing", async () => {
  const address = await page.evaluate(() => window.location.search);
  check(address.includes(launchId), "The address does not name the request");
  await show({ newAgent: true });
  await page.getByRole("button", { name: "Start Claude Code" }).waitFor();
  await page.getByRole("heading", { name: "Recent requests" }).waitFor();
  same(launches().length, 1, "Launches");
});
await step("subagents stand below the one that started them", async () => {
  const kind = "general-purpose" as const;
  await mine.send(runId, [
    { type: "subagent.started", id: "one", kind },
    {
      ...{ type: "tool.finished", category: "agent" },
      started: "one",
    },
    { type: "subagent.started", id: "two", kind },
    {
      ...{ type: "tool.finished", category: "agent" },
      ...{ subagent: true, by: "one", started: "two" },
    },
    { type: "subagent.finished", id: "side", helper: true },
  ]);
  await show({ session: runId });
  const own = page.getByRole("list", { name: "Started by the session" });
  const below = own.getByRole("list", { name: "Started by subagent 1" });
  await below.getByText(/Subagent 2/u).click();
  await below.getByText("two", { exact: true }).waitFor();
  await page.getByText(/1 helper of the agent itself/u).waitFor();
  const text = await own.innerText();
  check((text.match(/Working/gu) ?? []).length === 2, "Not both work");
  await look("subagents");
});
await step(
  "stopping asks first, and then names what became of it",
  async () => {
    await link.call("offer", {
      v: 1,
      offer: {
        ...{ ...offer, running: [launchId] },
        using: [{ launchId, model: "opus", effort: "high" }],
      },
    });
    // Another model says what it does before anything is sent.
    await page.getByRole("button", { name: "/effort" }).click();
    await page.getByText(/right now is cut off/u).waitFor();
    await page.getByText("Started with Opus 5.6 and high effort.").waitFor();
    await page.getByRole("button", { name: "Apply" }).click();
    await page.getByText(/It runs with that already/u).waitFor();
    await look("model");
    await page.getByRole("button", { name: "/effort" }).click();
    await page.getByRole("button", { name: "Stop Claude Code…" }).click();
    const group = page.getByRole("group", { name: "Confirm stopping" });
    // The safe choice has the focus.
    await group.getByRole("button", { name: "Let it run" }).waitFor();
    same(
      await page.evaluate(() => document.activeElement?.textContent),
      "Let it run",
      "Focus",
    );
    same(launches().length, 1, "Launches");
    await look("stop");
    await group.getByRole("button", { name: "Stop agent" }).click();
    const command = await until(() => launches()[1], "the stop");
    same(command.request, { type: "stop", launchId }, "Request");
    await report(command.commandId, "received");
    await report(command.commandId, "stopped");
    await page.getByText("Claude Code was stopped.").waitFor();
  },
);
await step("an ended session is resumed in the same entry", async () => {
  await mine.end(runId, "session_ended");
  await link.call("offer", { v: 1, offer });
  await page.getByRole("button", { name: "Resume" }).waitFor();
  // Nothing may seem to work after the end.
  const own = page.getByRole("list", { name: "Started by the session" });
  await own
    .getByText(/End not reported/u)
    .first()
    .waitFor();
  check(!/Working/u.test(await own.innerText()), "One still works");
  await page.getByRole("button", { name: "Resume" }).click();
  const command = await until(() => launches()[2], "the resumption");
  check(
    command.request.type === "resume" && command.request.runId === runId,
    "Another session",
  );
  await report(command.commandId, "received");
  await report(command.commandId, "refused", { reason: "already_open" });
  await page.getByText(/already open on the machine/u).waitFor();
  await look("resume");
  same((await api.sessions.list.query({})).items.length, 1, "Sessions");
});
await step("an offline machine takes no request", async () => {
  link.socket.close();
  await show({ newAgent: true });
  await page.getByText("No connected machine allows").waitFor();
});
const other = await machine(harness, server.origin, "commands");
await step("a command is chosen with the keyboard and confirmed", async () => {
  const id = await other.session("codex", "commands");
  other.codex.idle.add(id);
  const sessionId = await until(() => other.runId(id), "the session");
  await until(
    async () =>
      (
        await harness
          .human("commands")
          .sessions.get.query({ sessionId })
          .catch(() => undefined)
      )?.promptInputId,
    "a place",
  );
  await site.show("human.commands", { session: sessionId });
  const field = page.getByRole("combobox");
  await field.fill("/");
  await page.getByRole("option", { name: /^\/side/u }).waitFor();
  await look("commands");
  await field.fill("/comp");
  await field.press("Enter");
  await page.getByText(/cannot be undone/u).waitFor();
  same(other.codex.ran, [], "Commands before the answer");
  await look("confirm");
  await page.getByRole("button", { name: "Run /compact" }).click();
  await until(() => other.codex.ran.length === 1, "the command");
  same(other.codex.sent, [], "Text that was sent");
  await page
    .getByText("You ran /compact")
    .or(page.getByText(/passed/iu))
    .first()
    .waitFor();
});
await step("another account sees none of it", async () => {
  await site.show("human.commands", { session: runId });
  await page.getByText(/no longer exists, or belongs to another/u).waitFor();
});

await other.stop();
await site.close();
await server.close();
await cleanup();
console.log(results.join("\n"));
console.log(`${String(results.length - failed)} of ${String(results.length)}`);
process.exitCode = failed ? 1 : 0;
