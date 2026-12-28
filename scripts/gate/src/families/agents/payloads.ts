import { adapters, isRunByOther } from "@matka/adapters";
import type { AgentKind } from "@matka/protocol";
import fc from "fast-check";
import { check, same, type Family } from "../../family.ts";
import {
  agents,
  command,
  hookOf,
  recordedAs,
  say,
  terminalOf,
  title,
} from "./speech.ts";

const CANARY = "canary-51c0-private";
const some = <T>(...values: T[]) => fc.constantFrom(...values);
/** Names as the agents write them, and what may be kept of each. */
const tools: [string, string][] = [
  ...["Bash", "Shell", "run_command", "apply_patch", "x", "T".repeat(64)].map(
    (name): [string, string] => [name, name],
  ),
  [`mcp__${CANARY}__query`, "mcp"],
  [`mcp_${CANARY}_query`, "mcp"],
  ["mcp_acmebank_lookup", "mcp"],
  ["acmebank__lookup", "mcp"],
  ["MCP:lookup", "mcp"],
  [`acmebank-${CANARY}`, "other"],
  ...["T".repeat(65), "odd name; rm", "größe", "../x", "1st", "<b>"].map(
    (name): [string, string] => [name, "other"],
  ),
];
/** Folders, and the only part of each that may be kept. */
const folders: [string | null, string | undefined][] = [
  [`/home/${CANARY}/shop`, "shop"],
  [`/home/${CANARY}/my shop (2)/`, "my shop 2"],
  [`C:\\${CANARY}\\shop`, "shop"],
  [`/${CANARY}/größe`, "größe"],
  [`/${CANARY}/${"a".repeat(60)}`, "a".repeat(40)],
  [`/${CANARY}/$(id)`, "id"],
  ["/", undefined],
  ["", undefined],
  [null, undefined],
];
const id = fc.stringMatching(/^[A-Za-z0-9][A-Za-z0-9._:-]{7,40}$/u);
const words = fc.string({ unit: "grapheme", maxLength: 60 });
const agent = some(...agents);
const text = fc.oneof(
  words,
  some(
    ...["$matka", "$matka start now", " $matka start", "> $matka stop", ""],
    ...["$MATKA start", "please $matka start", "$matka  start", "/matka start"],
    ...[
      "$matka start\n$matka stop",
      "'; DROP TABLE events; --",
      "\u202e$matka",
    ],
  ),
);
const noise = fc.dictionary(
  fc.stringMatching(/^[a-z]{3,9}X[a-z]{2,6}$/u),
  fc.oneof(fc.integer(), fc.boolean(), words, fc.constant(null)),
  { maxKeys: 5 },
);
const common = { agent, id, noise, place: fc.nat({ max: folders.length - 1 }) };

const ofMoment = fc.record({
  kind: fc.constant("moment" as const),
  ...common,
  moment: some(
    ...["start", "resume", "clear", "prompt", "tool", "tooled", "failed"],
    ...["asked", "done", "end"],
  ),
  tool: fc.nat({ max: tools.length - 1 }),
  text,
});
const ofCommand = fc.record({
  kind: fc.constant("command" as const),
  ...common,
  action: some("start", "stop", "status", "pause", "start2"),
  after: some("", " ", "\n", "  \n"),
});
const ofOther = fc.record({
  kind: fc.constant("not its own session" as const),
  ...common,
  moment: some("prompt", "tool", "tooled", "done"),
  how: some("subagent", "other program", "other environment"),
  child: id,
});
const ofDamage = fc.record({
  kind: fc.constant("damaged" as const),
  ...common,
  moment: some("start", "prompt", "tool", "done"),
  how: some(
    ...["no id", "bad id", "two ids", "other event", "no object", "unknown"],
    ...["no tool", "number"],
  ),
  bad: fc.oneof(
    some("", "short", "a b c d e", "../../etc/passwd", "-leading-dash", "x'--"),
    fc.string({ maxLength: 7 }),
  ),
});
const says = ({ agent, moment }: { agent: AgentKind; moment: string }) =>
  hookOf[agent][moment] !== undefined;
/** Antigravity asks without a hook, and shows it instead. */
const shows = ({ agent, moment }: { agent: AgentKind; moment: string }) =>
  agent === "antigravity" && moment === "asked";
/** Only what can be checked counts, so the rest is never made. */
const renames = ["grok", "copilot", "antigravity"];
const realMoments = ofMoment.filter(
  (one) =>
    (says(one) || shows(one)) &&
    // A command is another kind of scenario.
    (one.moment !== "prompt" ||
      !/^\$matka (?:start|stop|status)\s*$/u.test(one.text)),
);
const realOthers = ofOther.filter(
  ({ agent, how, child, id }) =>
    how === "other environment" ||
    (how === "other program"
      ? agent !== "cursor"
      : renames.includes(agent) && child !== id),
);
const realDamage = ofDamage.filter(
  (one) =>
    says(one) &&
    (one.how !== "two ids" || renames.includes(one.agent)) &&
    (one.how !== "no tool" || one.moment === "tool"),
);
type Of<T> = T extends fc.Arbitrary<infer U> ? U : never;
type Any = Of<
  typeof ofMoment | typeof ofCommand | typeof ofOther | typeof ofDamage
>;

/** With everything that a person would not want to see anywhere else. */
function build(one: Any, moment: string, extra: object = {}) {
  const { event, payload } = say(one.agent, moment, {
    session: one.id,
    ...extra,
  });
  const place = folders[one.place] ?? [null, undefined];
  const secrets = Object.fromEntries(
    Object.entries(payload).map(([key, value]) =>
      /message|input$|Input|response|output|result|details|email|title/u.test(
        key,
      ) && key !== "lastUserInput"
        ? [key, typeof value === "object" ? { text: CANARY } : CANARY]
        : [key, value],
    ),
  );
  const full: Record<string, unknown> = {
    ...{ ...one.noise, ...secrets, unknownToMatka: { deep: [CANARY] } },
    ...(place[0] === null ? {} : { cwd: place[0] }),
  };
  if (place[0] === null) delete full["cwd"];
  return { event, full, label: place[1] };
}
const hear = (agent: AgentKind, event: string, payload: unknown) => {
  const outcome = adapters[agent].normalize(event, payload);
  check(
    !JSON.stringify(outcome).includes(CANARY),
    `Something private got through: ${JSON.stringify(outcome)}`,
  );
  return outcome;
};
const ignored = (agent: AgentKind, event: string, payload: unknown) => {
  const { kind } = hear(agent, event, payload);
  same(kind, "ignored", "Nothing may come of this");
};

const isCommand = (agent: AgentKind, prompt: string) =>
  agent === "claude_code"
    ? /^\/matka(\s|$)/u.test(prompt)
    : /^\$matka \S+\s*$/u.test(prompt);

function runMoment(one: Of<typeof ofMoment>) {
  const { agent, moment } = one;
  if (shows(one)) {
    const { event, payload } = title(one.id, "asked");
    const outcome = hear(agent, event, {
      ...{ ...one.noise, ...payload, email: CANARY },
      ...{ conversation_title: CANARY, account: { deep: [CANARY] } },
    });
    check(outcome.kind === "observation", `Not understood: ${outcome.kind}`);
    const { sessionId, state, event: none, hook } = outcome.observation;
    same(
      [sessionId, state, none ?? null, hook ?? null],
      [one.id, "asking", null, null],
      "It asks",
    );
    return;
  }
  const [tool = "", kept = ""] = tools[one.tool] ?? [];
  const { event, full, label } = build(one, moment, { tool, prompt: one.text });
  const outcome = hear(agent, event, full);
  const names =
    ["claude_code", "codex"].includes(agent) && moment === "asked"
      ? kept
      : "other";
  const events: Record<string, object | undefined> = {
    start: { type: "session.started", source: "startup" },
    resume: { type: "session.started", source: "resume" },
    clear: { type: "session.started", source: "clear" },
    prompt:
      agent === "claude_code" && isCommand(agent, one.text)
        ? undefined
        : { type: "prompt.submitted" },
    tool: { type: "tool.started", tool: kept },
    tooled: { type: "tool.finished", tool: kept },
    failed: { type: "tool.finished", tool: kept, failed: true },
    asked: { type: "permission.requested", tool: names },
    done: { type: "turn.completed" },
    end: { type: "session.ended" },
  };
  check(outcome.kind === "observation", `Not understood: ${outcome.kind}`);
  const { observation } = outcome;
  same(
    [observation.agent, observation.sessionId, observation.project ?? null],
    [agent, one.id, label ?? null],
    "Whose it is",
  );
  same(observation.event ?? null, events[moment] ?? null, "What it means");
  const recorded =
    moment === "asked"
      ? hookOf[agent][moment]
      : agent === "antigravity" && moment === "failed"
        ? "PostToolUse"
        : recordedAs[moment];
  same(observation.hook, recorded, "The hook");
}

function runCommand(one: Of<typeof ofCommand>) {
  const { agent, action, after } = one;
  // Claude Code has a command of its own, which only a person can type.
  if (agent === "claude_code") {
    const { full, event } = build(one, "prompt", { prompt: "/matka start" });
    const outcome = hear(agent, event, full);
    check(
      outcome.kind === "observation" && !outcome.observation.event,
      "Text alone controls nothing",
    );
    return;
  }
  const prompt = command(action) + after;
  const { event, full } = build(one, "prompt", { prompt });
  const outcome = hear(agent, event, full);
  if (["start", "stop", "status"].includes(action))
    same(
      outcome.kind === "control" && [
        outcome.action,
        outcome.observation.sessionId,
      ],
      [action, one.id],
      "The command",
    );
  else if (outcome.kind === "control")
    same(outcome.action ?? null, null, "A command that does not exist");
  else same(outcome.kind, "observation", "Just a prompt");
}

/** A subagent, the desktop app or a different agent that runs these hooks. */
function runOther(one: Of<typeof ofOther>) {
  const { agent, how, moment, child } = one;
  const { event, full } = build(one, moment, { prompt: "x", tool: "Bash" });
  if (how === "other environment") {
    const env = {
      ...(agent === "grok" ? {} : { GROK_HOOK_EVENT: "x" }),
      ...(agent === "copilot" ? {} : { COPILOT_HOOK_DEPTH: "1" }),
    };
    check(isRunByOther(adapters[agent], { ...terminalOf[agent], ...env }), how);
    check(!isRunByOther(adapters[agent], { ...terminalOf[agent] }), "Its own");
    if (agent === "cursor") check(isRunByOther(adapters.cursor, {}), "The app");
    return;
  }
  if (how === "other program") {
    if (agent === "antigravity") {
      const path = String(full["transcriptPath"]);
      for (const other of ["antigravity", "antigravity-ide"])
        ignored(agent, event, {
          ...full,
          transcriptPath: path.replace("antigravity-cli", other),
        });
    } else ignored(agent, event, { ...full, cursor_version: "1" });
    return;
  }
  if (agent === "grok")
    ignored(agent, event, { ...full, subagentType: "general" });
  if (agent === "copilot") ignored(agent, event, { ...full, agent_id: one.id });
  if (agent === "antigravity")
    ignored(agent, event, { ...full, rootConversationId: child });
}

function runDamage(one: Of<typeof ofDamage>) {
  const { agent, how, moment, bad } = one;
  const { event, full } = build(one, moment, { prompt: "x", tool: "Bash" });
  const ids = ["session_id", "sessionId", "conversationId"].filter((name) =>
    Object.hasOwn(full, name),
  );
  const withId = (value: unknown) => ({
    ...full,
    ...Object.fromEntries(ids.map((name) => [name, value])),
  });
  if (how === "no id") ignored(agent, event, withId(undefined));
  else if (how === "bad id") ignored(agent, event, withId(bad));
  else if (how === "number") ignored(agent, event, withId(12_345_678));
  else if (how === "two ids") {
    // Only those that rename a field could be led astray by the other one.
    const [ours, theirs] =
      agent === "antigravity"
        ? ["session_id", "conversationId"]
        : ["session_id", "sessionId"];
    ignored(agent, event, {
      ...{ ...full, [ours]: one.id, [theirs]: `${one.id}x` },
    });
  } else if (how === "other event") {
    const name = agent === "antigravity" ? "hookEventName" : "hook_event_name";
    ignored(agent, event, { ...full, [name]: "Else" });
  } else if (how === "no object")
    for (const value of [null, [], bad, 1, true]) ignored(agent, event, value);
  else if (how === "unknown")
    for (const name of ["constructor", "__proto__", "toString", bad])
      ignored(agent, name, full);
  else {
    const rest = { ...full, tool_name: undefined, toolName: undefined };
    ignored(agent, event, { ...rest, toolCall: { id: "x" } });
  }
}

export const agentPayloads: Family = {
  id: "agent-payloads",
  title: "What all agents send, against meanings written down by hand",
  minimum: 4_500,
  environment:
    "Shipped adapters, with payloads that the real agents sent and generated changes to them.",
  database: false,
  open: () => ({
    scenarios: fc.oneof(
      { weight: 5, arbitrary: realMoments },
      { weight: 2, arbitrary: ofCommand },
      { weight: 2, arbitrary: realOthers },
      { weight: 2, arbitrary: realDamage },
    ),
    run: (scenario) => {
      const one = scenario as unknown as Any;
      if (one.kind === "moment") runMoment(one);
      else if (one.kind === "command") runCommand(one);
      else if (one.kind === "damaged") runDamage(one);
      else runOther(one);
    },
    close: () => undefined,
  }),
};
