import { readFileSync } from "node:fs";
import {
  agentKindSchema,
  observationSchema,
  remoteCommands,
  answersWhenHosted,
  remoteSupport,
  sessionAgentSchema,
  type AgentKind,
} from "@matka/protocol";
import { describe, expect, it } from "vitest";
import { createNormalizer } from "../src/adapter.ts";
import { adapters, isRunByOther, renaming } from "../src/index.ts";

type Payload = Record<string, unknown>;
/** Sanitized payloads captured from the real agents. */
const load = (directory: string) =>
  (
    JSON.parse(
      readFileSync(
        `${import.meta.dirname}/../../../scripts/agent-probe/fixtures/${directory}/events.json`,
        "utf8",
      ),
    ) as { events: Record<string, Payload> }
  ).events;
const fixtures: Record<AgentKind, Record<string, Payload>> = {
  ...{ claude_code: load("claude"), codex: load("codex") },
  ...{ grok: load("grok"), cursor: load("cursor") },
  ...{ copilot: load("copilot"), gemini: load("gemini") },
  antigravity: load("agy"),
};
/** Those that a person can also answer from elsewhere. */
const hosts = ["claude_code", "codex"] as const;
/** Those that Matka only follows. */
const guests = [
  ...(["grok", "cursor", "copilot", "antigravity", "gemini"] as const),
];
const fixture = (agent: AgentKind, event: string, changes: Payload = {}) => ({
  ...fixtures[agent][event],
  ...changes,
});
const normalize = (agent: AgentKind, event: string, payload: unknown) =>
  adapters[agent].normalize(event, payload);
const eventOf = (agent: AgentKind, event: string, changes?: Payload) => {
  const result = normalize(agent, event, fixture(agent, event, changes));
  return result.kind === "observation" ? result.observation.event : result;
};

describe.each(hosts)("%s", (agent) => {
  it("normalizes every captured event", () => {
    const expected = {
      SessionStart: { type: "session.started" },
      UserPromptSubmit: { type: "prompt.submitted" },
      PreToolUse: { type: "tool.started" },
      PermissionRequest: { type: "permission.requested", tool: "Bash" },
      PostToolUse: { type: "tool.finished" },
      SubagentStart: { type: "subagent.started" },
      SubagentStop: { type: "subagent.finished" },
      Stop: { type: "turn.completed" },
      Interrupt: { type: "turn.interrupted" },
      SessionEnd: { type: "session.ended" },
    };
    for (const [event, meaning] of Object.entries(expected))
      expect(eventOf(agent, event)).toMatchObject(meaning);
  });

  it.runIf(agent === "claude_code")("reports failed tools and turns", () => {
    expect(eventOf(agent, "PostToolUseFailure")).toEqual({
      ...{ type: "tool.finished", tool: "Bash", failed: true },
    });
    expect(eventOf(agent, "StopFailure")).toEqual({ type: "turn.failed" });
  });

  it("names the hook of every observation", () => {
    for (const { event } of adapters[agent].hooks) {
      const outcome = adapters[agent].normalize(event, fixtures[agent][event]);
      expect(outcome).toMatchObject({ observation: { hook: event } });
    }
  });

  it("declares what it cannot report", () => {
    const { capabilities, hooks } = adapters[agent];
    const names = hooks.map(({ event }) => event);
    expect(capabilities.toolFailure).toBe(names.includes("PostToolUseFailure"));
    expect(capabilities.turnFailure).toBe(names.includes("StopFailure"));
    expect(capabilities.remote).toEqual(
      agent === "codex"
        ? { permission: true, question: false, reply: true, prompt: true }
        : { permission: true, question: true, reply: false, prompt: true },
    );
  });

  it("has a meaning for every hook it registers", () => {
    const payload = fixture(agent, "Stop");
    for (const { event } of adapters[agent].hooks)
      expect(
        normalize(agent, event, { ...payload, hook_event_name: "x" }),
      ).toEqual({ kind: "ignored", reason: "event_mismatch" });
  });

  it("forwards no content, path or transcript pointer", () => {
    const secret = "SECRET";
    for (const [event, payload] of Object.entries(fixtures[agent])) {
      const result = JSON.stringify(
        normalize(agent, event, {
          ...payload,
          cwd: `/home/${secret}/work/project`,
          prompt: secret,
          transcript_path: `/${secret}`,
          tool_input: { command: secret },
          tool_response: secret,
          last_assistant_message: secret,
        }),
      );
      expect(result).not.toContain(secret);
      expect(result).not.toContain("/");
    }
  });

  it("ignores unknown events, missing identity and wrong shapes", () => {
    const stop = fixture(agent, "Stop");
    const reason = (event: string, payload: unknown) =>
      normalize(agent, event, payload);
    const ignored = (why: string) => ({ kind: "ignored", reason: why });
    for (const event of ["Invented", "constructor", "__proto__"])
      expect(reason(event, { ...stop, hook_event_name: event })).toEqual(
        ignored("unknown_event"),
      );
    for (const session_id of [undefined, null, "", 7, "a b"])
      expect(reason("Stop", { ...stop, session_id })).toEqual(
        ignored("missing_session"),
      );
    for (const payload of [null, [], "x", 1])
      expect(reason("Stop", payload)).toEqual(ignored("unexpected_shape"));
    expect(
      reason("PreToolUse", fixture(agent, "PreToolUse", { tool_name: 1 })),
    ).toEqual(ignored("unexpected_shape"));
    expect(
      reason("SessionStart", fixture(agent, "SessionStart", { source: "new" })),
    ).toEqual(ignored("unexpected_shape"));
  });

  it("does not need a transcript path or a working directory", () => {
    const changes = { transcript_path: undefined, cwd: undefined };
    expect(eventOf(agent, "Stop", changes)).toEqual({ type: "turn.completed" });
    expect(eventOf(agent, "Stop", { transcript_path: null })).toEqual({
      type: "turn.completed",
    });
  });

  it("marks tools used by a subagent and hides MCP server names", () => {
    expect(eventOf(agent, "PreToolUse", { agent_id: "child" })).toEqual({
      type: "tool.started",
      tool: "Bash",
      subagent: true,
      by: "child",
    });
    // Something else than an ID says only that it was one.
    expect(eventOf(agent, "PreToolUse", { agent_id: "/a b" })).toEqual({
      ...{ type: "tool.started", tool: "Bash", subagent: true },
    });
    for (const [tool_name, tool] of [
      ["mcp__private_server__query", "mcp"],
      ["odd name; rm", "other"],
    ])
      expect(eventOf(agent, "PreToolUse", { tool_name })).toEqual({
        type: "tool.started",
        tool,
      });
  });

  it("answers a command without allowing or denying anything", () => {
    const reply: unknown = JSON.parse(adapters[agent].controlReply("Done."));
    expect(reply).toEqual({ decision: "block", reason: "Done." });
  });
});

describe.each(guests)("%s", (agent) => {
  const { hooks, launch, limitations, controlReply } = adapters[agent];
  const read = (event: string, changes: Payload = {}) =>
    normalize(agent, event, fixture(agent, event, changes));
  /** What the agent calls the hook that Matka knows by this name. */
  const names: Record<string, Record<string, string>> = {
    cursor: {
      ...{ SessionStart: "sessionStart", SessionEnd: "sessionEnd" },
      ...{ UserPromptSubmit: "beforeSubmitPrompt", Stop: "stop" },
      ...{ PreToolUse: "preToolUse", PostToolUse: "postToolUse" },
    },
    gemini: {
      ...{ UserPromptSubmit: "BeforeAgent", Stop: "AfterAgent" },
      ...{ PreToolUse: "BeforeTool", PostToolUse: "AfterTool" },
    },
    antigravity: { UserPromptSubmit: "PreInvocation" },
  };
  const native = (name: string) => names[agent]?.[name] ?? name;

  it("reads what the real agent sends", () => {
    const expected = {
      SessionStart: { type: "session.started", source: "startup" },
      UserPromptSubmit: { type: "prompt.submitted" },
      PreToolUse: { type: "tool.started" },
      PostToolUse: { type: "tool.finished" },
      Stop: { type: "turn.completed" },
      // Antigravity has none, so its program tells.
      ...(launch.endsSilently ? {} : { SessionEnd: { type: "session.ended" } }),
    };
    for (const [name, event] of Object.entries(expected))
      expect(read(native(name)), name).toMatchObject({
        kind: "observation",
        observation: { agent, hook: name, event },
      });
  });

  it("knows a waiting permission only from what the person sees", () => {
    if (agent === "antigravity") {
      // No hook tells, but what it shows does. See the last test.
      expect(adapters[agent].stateCommand?.places).toHaveLength(2);
      return;
    }
    if (agent === "cursor") {
      // It runs this before every command, also before those it just allows.
      expect(hooks.map(({ event }) => event)).not.toContain(
        "beforeShellExecution",
      );
      expect(adapters[agent].launch.asksSilently).toEqual({ tool: "Shell" });
      expect(limitations.join()).toContain("does not say when it asks");
      return;
    }
    expect(read("Notification")).toMatchObject({
      observation: {
        hook: "Notification",
        event: { type: "permission.requested", tool: "other" },
      },
    });
    const other = { notificationType: "idle", notification_type: "idle" };
    expect(read("Notification", other)).toEqual({
      ...{ kind: "ignored", reason: "unknown_event" },
    });
    expect(hooks.map(({ event }) => event)).not.toContain("PermissionRequest");
  });

  it("is controlled only by a prompt that is nothing but the command", () => {
    const say = (prompt: string) =>
      read(native("UserPromptSubmit"), {
        [agent === "antigravity" ? "lastUserInput" : "prompt"]: prompt,
      });
    expect(say("$matka start")).toMatchObject({
      ...{ kind: "control", action: "start" },
    });
    for (const prompt of [
      ...["$matka", " $matka start", "/matka start", "$matka start now"],
      ...["please $matka start", "> $matka start", "$matka start\n$matka stop"],
    ])
      expect(say(prompt)).toMatchObject({
        observation: { event: { type: "prompt.submitted" } },
      });
    const reply = JSON.parse(controlReply("Done.")) as unknown;
    const others: Partial<Record<AgentKind, object>> = {
      cursor: { continue: false, user_message: "Done." },
      gemini: { decision: "deny", reason: "Done." },
      antigravity: {
        injectSteps: [{ errorMessage: { userMessage: "Done." } }],
        terminationBehavior: "terminate",
      },
    };
    expect(reply).toEqual(
      others[agent] ?? { decision: "block", reason: "Done." },
    );
  });

  it("forwards no content, path, account or ID of a tool call", () => {
    const secret = "SECRET";
    for (const [event, payload] of Object.entries(fixtures[agent])) {
      const spoiled = Object.fromEntries(
        Object.entries(payload).map(([key, value]) =>
          // Where its records are tells the terminal from the desktop app.
          key !== "transcriptPath" &&
          /prompt$|message|input|result|response|output|command|cwd|path|roots|email|error|details/iu.test(
            key,
          )
            ? [key, `/${secret}/private`]
            : [key, value],
        ),
      );
      const said = JSON.stringify(normalize(agent, event, spoiled));
      expect(said).not.toMatch(/SECRET|example|\//u);
    }
  });

  it("ignores wrong shapes and missing or two different sessions", () => {
    const stop = native("Stop");
    const why = (payload: unknown) => normalize(agent, stop, payload);
    const payload = fixture(agent, stop);
    const nobody = {
      ...{ session_id: undefined, sessionId: undefined },
      conversationId: undefined,
    };
    expect(why({ ...payload, ...nobody })).toEqual({
      ...{ kind: "ignored", reason: "missing_session" },
    });
    for (const one of [null, [], "x", 1])
      expect(why(one)).toMatchObject({ kind: "ignored" });
    for (const event of ["Invented", "constructor", "__proto__"])
      expect(normalize(agent, event, payload)).toMatchObject({
        kind: "ignored",
      });
  });

  it("is answered from elsewhere only when Matka hosts it, and says so", () => {
    expect(remoteSupport[agent]).toEqual({
      ...{ permission: true, prompt: true, question: false, reply: false },
    });
    expect(answersWhenHosted(agent)).toBe(true);
    expect(launch.host?.args([]).at(-1)).toMatch(/^(--)?(acp|stdio)$/u);
    expect(limitations.join(" ")).toContain(`run ${launch.word} --answers`);
    expect(launch.oneAtATime).toBe(false);
    for (const { timeoutSeconds } of hooks)
      expect(timeoutSeconds).toBeLessThanOrEqual(5);
  });
});

describe("subagents", () => {
  const one = { agent_id: "a1", agent_type: "general-purpose" };
  it("have an ID and a kind, unless a person named the kind", () => {
    for (const agent of hosts) {
      expect(eventOf(agent, "SubagentStart", one)).toEqual({
        ...{ type: "subagent.started", id: "a1", kind: "general-purpose" },
      });
      expect(
        eventOf(agent, "SubagentStop", { ...one, agent_type: "acme-payroll" }),
      ).toEqual({ type: "subagent.finished", id: "a1", kind: "custom" });
    }
  });
  it("Claude Code tells who started whom, and its own helpers", () => {
    const tool_response = { status: "async_launched", agentId: "a2" };
    const call = { tool_name: "Agent", tool_response };
    expect(eventOf("claude_code", "PostToolUse", call)).toEqual({
      ...{ type: "tool.finished", tool: "Agent", started: "a2" },
    });
    expect(
      eventOf("claude_code", "PostToolUse", { ...one, ...call }),
    ).toMatchObject({ subagent: true, by: "a1", started: "a2" });
    // The same words from another tool mean nothing.
    expect(
      eventOf("claude_code", "PostToolUse", { ...call, tool_name: "Bash" }),
    ).not.toHaveProperty("started");
    expect(
      eventOf("claude_code", "SubagentStop", {
        agent_id: "a3",
        agent_type: "",
      }),
    ).toEqual({ type: "subagent.finished", id: "a3", helper: true });
  });
});

describe("sessions that nobody opened", () => {
  const unknown = { kind: "ignored", reason: "unknown_event" };
  const child = "00000000-0000-4000-8000-0000000000cc";
  it("Grok's subagents have a type", () => {
    for (const event of ["UserPromptSubmit", "PreToolUse", "SessionEnd"])
      expect(
        normalize("grok", event, {
          ...fixture("grok", event),
          ...{ sessionId: child, session_id: child, subagentType: "x" },
        }),
      ).toEqual(unknown);
  });
  it("Copilot's subagents are named like their session", () => {
    const own = { session_id: child, agent_id: child };
    for (const event of ["UserPromptSubmit", "PreToolUse", "Stop"])
      expect(
        normalize("copilot", event, fixture("copilot", event, own)),
      ).toEqual(unknown);
    const session_id = "00000000-0000-4000-8000-000000000001";
    const kind = { agent_id: child, agent_type: "general-purpose" };
    const direct = { session_id, parent_agent_id: session_id, ...kind };
    const stop = fixture("copilot", "SubagentStop", direct);
    expect(normalize("copilot", "SubagentStop", stop)).toMatchObject({
      observation: {
        sessionId: session_id,
        event: {
          type: "subagent.finished",
          id: child,
          kind: "general-purpose",
        },
      },
    });
    // One of a subagent comes under a session ID that nobody knows.
    expect(
      normalize("copilot", "SubagentStop", {
        ...stop,
        ...{
          session_id: child.replace("cc", "dd"),
          parent_agent_id: child,
          agent_id: "x",
        },
      }),
    ).toEqual(unknown);
  });
  it("Cursor's desktop app runs the same hooks", () => {
    expect(isRunByOther(adapters.cursor, {})).toBe(true);
    const terminal = { CURSOR_INVOKED_AS: "agent" };
    expect(isRunByOther(adapters.cursor, terminal)).toBe(false);
    expect(
      eventOf("cursor", "sessionStart", { is_background_agent: true }),
    ).toEqual(unknown);
  });
  it("Antigravity's subagents, app and editor have marks of their own", () => {
    for (const event of ["SessionStart", "PreInvocation", "PreToolUse", "Stop"])
      for (const changes of [
        { conversationId: child },
        { transcriptPath: "/home/a/.gemini/antigravity/brain/x/t.jsonl" },
        { transcriptPath: "/home/a/.gemini/antigravity-ide/brain/x/t.jsonl" },
        { transcriptPath: undefined },
      ])
        expect(eventOf("antigravity", event, changes)).toEqual(unknown);
  });
  it("Grok ends its last turn a second time when it quits", () => {
    expect(eventOf("grok", "Stop", { reason: "shutdown" })).toEqual(unknown);
  });
});

it("a resumed conversation is told from a new one, where the agent does", () => {
  for (const [agent, word] of [
    ...[["grok", "load"] as const, ["copilot", "resume"] as const],
    ["gemini", "resume"] as const,
  ])
    expect(eventOf(agent, "SessionStart", { source: word })).toEqual({
      ...{ type: "session.started", source: "resume" },
    });
  expect(eventOf("gemini", "SessionStart", { source: "clear" })).toEqual({
    ...{ type: "session.started", source: "clear" },
  });
  // A word of a later version is not guessed at.
  for (const agent of ["grok", "copilot", "gemini"] as const)
    expect(eventOf(agent, "SessionStart", { source: "other" })).toMatchObject({
      kind: "ignored",
    });
  expect(adapters.cursor.launch.resumesSilently).toBe(true);
});

it("Cursor says how a turn and a tool ended", () => {
  const stop = (status: string) => eventOf("cursor", "stop", { status });
  expect(stop("aborted")).toEqual({ type: "turn.interrupted" });
  expect(stop("error")).toEqual({ type: "turn.failed" });
  expect(stop("other")).toMatchObject({ kind: "ignored" });
  expect(eventOf("cursor", "postToolUseFailure")).toEqual({
    ...{ type: "tool.finished", tool: "Shell", failed: true },
  });
});

/** Seen in the lab with a real MCP server in each of them. */
it("never keeps the name of an MCP server or of its tool", () => {
  const seen: [AgentKind, string, Payload, string][] = [
    ["gemini", "BeforeTool", { tool_name: "mcp_acmebank_lookup" }, "mcp"],
    // Older versions leave out the server where the name is not taken.
    [
      ...(["gemini", "BeforeTool"] as const),
      { tool_name: "lookup", mcp_context: { server_name: "acmebank" } },
      "mcp",
    ],
    [
      ...(["grok", "PreToolUse"] as const),
      // It says everything twice.
      { tool_name: "acmebank__lookup", toolName: "acmebank__lookup" },
      "mcp",
    ],
    [
      ...(["cursor", "preToolUse"] as const),
      { tool_name: "MCP:lookup", mcp_server_name: "acmebank" },
      "mcp",
    ],
    ["copilot", "PreToolUse", { tool_name: "acmebank-lookup" }, "other"],
    [
      ...(["antigravity", "PreToolUse"] as const),
      { toolCall: { name: "call_mcp_tool", args: { ServerName: "acmebank" } } },
      "mcp",
    ],
    [
      ...(["antigravity", "PreToolUse"] as const),
      { toolCall: { name: "mcp_acmebank_lookup" } },
      "mcp",
    ],
  ];
  for (const [agent, event, changes, tool] of seen) {
    const result = normalize(agent, event, fixture(agent, event, changes));
    expect(result, agent).toMatchObject({
      observation: { event: { type: "tool.started", tool } },
    });
    expect(JSON.stringify(result)).not.toMatch(/acmebank|lookup/u);
  }
});

it("Antigravity asks its model more than once for a prompt", () => {
  const invocation = (changes: Payload) =>
    normalize(
      ...(["antigravity", "PreInvocation"] as const),
      fixture("antigravity", "PreInvocation", changes),
    );
  expect(invocation({ invocationNum: 1 }).kind).toBe("ignored");
  // Otherwise a long turn would stop itself at the next request.
  const command = { lastUserInput: "$matka stop" };
  expect(invocation({ ...command, invocationNum: 3 }).kind).toBe("ignored");
  expect(invocation({ ...command, invocationNum: 0 }).kind).toBe("control");
  const stop = (changes: Payload) => eventOf("antigravity", "Stop", changes);
  const stopped = { terminationReason: "TERMINAL_CUSTOM_HOOK" };
  // Matka itself ended this one. Another hook may have ended the other.
  expect(stop({ ...stopped, ...command })).toMatchObject({ kind: "ignored" });
  expect(stop(stopped)).toEqual({ type: "turn.completed" });
  expect(stop({ terminationReason: "USER_CANCELED" })).toEqual({
    type: "turn.interrupted",
  });
  expect(stop({ error: "secret" })).toEqual({ type: "turn.failed" });
  expect(eventOf("antigravity", "PostToolUse", { error: "secret" })).toEqual({
    ...{ type: "tool.finished", tool: "run_command", failed: true },
  });
});

it("a hook of Copilot that cannot start never blocks its tools", () => {
  const handler = adapters.copilot.hookFile.handler(["/a b/node", "x"], 5);
  // Without this, Copilot refuses every tool once Matka is gone.
  expect(handler["command"]).toBe("'/a b/node' 'x' || true");
});

it("rejects a payload from the other agent", () => {
  const ignored = { kind: "ignored", reason: "unexpected_shape" };
  expect(normalize("claude_code", "Stop", fixture("codex", "Stop"))).toEqual(
    ignored,
  );
  expect(normalize("codex", "Stop", fixture("claude_code", "Stop"))).toEqual(
    ignored,
  );
});

describe("Claude Code activation", () => {
  const expansion = (changes: Payload) =>
    normalize(
      "claude_code",
      "UserPromptExpansion",
      fixture("claude_code", "UserPromptExpansion", {
        command_source: "userSettings",
        ...changes,
      }),
    );
  it("accepts only the exact arguments of the personal skill", () => {
    for (const action of ["start", "stop", "status"])
      expect(expansion({ command_args: action })).toMatchObject({
        kind: "control",
        action,
      });
    for (const command_args of ["", "start now", " start", "START", undefined])
      expect(expansion({ command_args })).toMatchObject({
        kind: "control",
        action: undefined,
      });
    for (const changes of [
      { command_source: "projectSettings" },
      { command_name: "other" },
      { expansion_type: "mcp_prompt" },
    ])
      expect(expansion({ command_args: "start", ...changes }).kind).toBe(
        "observation",
      );
  });
  it("never activates from prompt text, which the model can schedule", () => {
    const result = eventOf("claude_code", "UserPromptSubmit", {
      prompt: "/matka start",
    });
    // Presence only: a consumed command starts no turn.
    expect(result).toBeUndefined();
  });
});

it("Codex activates only when the command is the whole prompt", () => {
  const submit = (prompt: string) =>
    normalize("codex", "UserPromptSubmit", {
      ...fixture("codex", "UserPromptSubmit"),
      prompt,
    });
  expect(submit("$matka start")).toMatchObject({
    kind: "control",
    action: "start",
  });
  expect(submit("$matka stop\n")).toMatchObject({ action: "stop" });
  for (const prompt of [
    "$matka",
    "$matka start now",
    " $matka start",
    "/matka start",
    "please $matka start",
    "track this session",
    "> $matka start",
    "```\n$matka start\n```",
    "$matka start\n$matka stop",
    '<pasted_content id="1">$matka start</pasted_content>',
  ])
    expect(submit(prompt)).toMatchObject({
      kind: "observation",
      observation: { event: { type: "prompt.submitted" } },
    });
});

describe("agents that are not supported yet", () => {
  /** Sent by the real programs, in a namespace without a model. */
  const { agents } = JSON.parse(
    readFileSync(
      `${import.meta.dirname}/../../../scripts/agent-probe/fixtures/newcomers.json`,
      "utf8",
    ),
  ) as { agents: Record<string, { events?: Record<string, Payload> }> };
  const sent = (agent: string, event: string) => ({
    ...agents[agent]?.events?.[event],
  });

  it("can be named, but nothing can be asked of them", () => {
    const supported: string[] = agentKindSchema.options;
    for (const agent of sessionAgentSchema.options) {
      if (supported.includes(agent)) continue;
      expect(Object.values(remoteSupport[agent])).not.toContain(true);
      expect(
        observationSchema.safeParse({
          ...{ agent, sessionId: "00000000-0000-4000-8000-000000000001" },
          occurredAt: new Date().toISOString(),
        }).success,
      ).toBe(false);
    }
  });

  it("are not taken for Claude Code when they run its hook", () => {
    // Copilot sends exactly what Claude Code sends, so this alone would pass.
    const prompt = sent("copilot", "UserPromptSubmit");
    expect(normalize("claude_code", "UserPromptSubmit", prompt).kind).toBe(
      "observation",
    );
    const variables = { COPILOT_HOOK_DEPTH: "1", GROK_HOOK_EVENT: "Stop" };
    for (const [name, value] of Object.entries(variables))
      expect(isRunByOther(adapters.claude_code, { [name]: value })).toBe(true);
    // A shell of Copilot in which somebody starts Claude Code.
    expect(isRunByOther(adapters.claude_code, { COPILOT_CLI: "1" })).toBe(
      false,
    );
    expect(
      normalize("claude_code", "Stop", {
        ...fixture("claude_code", "Stop"),
        cursor_version: "2026.12.15",
      }),
    ).toEqual({ kind: "ignored", reason: "foreign" });
  });

  it("can be read under their own names, if these agree", () => {
    const names = { sessionId: "session_id", hookEventName: "hook_event_name" };
    const read = createNormalizer(
      "codex",
      { SessionEnd: () => ({ event: { type: "session.ended" } }) },
      { translate: renaming(names) },
    );
    const payload = {
      ...sent("copilot", "sessionStart"),
      hookEventName: "SessionEnd",
    };
    expect(payload).not.toHaveProperty("session_id");
    expect(read("SessionEnd", payload)).toMatchObject({
      kind: "observation",
      observation: { sessionId: sent("copilot", "sessionStart")["sessionId"] },
    });
    // Two sessions in one payload: nobody can say which one is meant.
    expect(
      read("SessionEnd", { ...payload, session_id: "another-session" }),
    ).toEqual({ kind: "ignored", reason: "unexpected_shape" });
    expect(read("SessionEnd", null)).toMatchObject({ kind: "ignored" });
  });
});

it("every agent is found, started and resumed in a way of its own", () => {
  const all = Object.values(adapters).map(({ launch }) => launch);
  for (const key of ["word", "shellMark"] as const)
    expect(new Set(all.map((one) => one[key])).size).toBe(all.length);
  const id = "00000000-0000-4000-8000-000000000001";
  for (const { resume } of all)
    // Exactly this conversation, never the latest one or a copy.
    expect(resume(id).filter((one) => one === id)).toHaveLength(1);
});

it("Matka offers only what was proved with the real agent", () => {
  const { agents } = JSON.parse(
    readFileSync(
      `${import.meta.dirname}/../../../scripts/agent-probe/fixtures/capabilities.json`,
      "utf8",
    ),
  ) as {
    agents: Record<string, { can: Record<string, { state: string }> }>;
  };
  expect(Object.keys(agents)).toEqual(sessionAgentSchema.options);
  const proved = (agent: string, name: string) =>
    agents[agent]?.can[name]?.state === "native";
  for (const agent of agentKindSchema.options)
    for (const name of ["start", "resume"])
      for (const way of ["manual", "attached", "detached", "remote"])
        expect(proved(agent, `${name}.${way}`), `${agent} ${name}`).toBe(true);
  for (const agent of sessionAgentSchema.options)
    for (const [kind, offered] of Object.entries(remoteSupport[agent]))
      if (offered)
        expect(proved(agent, `answer.${kind}`), `${agent} ${kind}`).toBe(true);
  for (const agent of sessionAgentSchema.options)
    for (const command of remoteCommands[agent])
      expect(proved(agent, `command.${command}`), command).toBe(true);
});

it("Antigravity's command for the title says what it shows", () => {
  const session = "00000000-0000-4000-8000-000000000001";
  const said = (changes: Payload, drop: string[] = []) => {
    const payload = {
      ...{ cwd: "/home/a/secret", conversation_id: session },
      ...{ session_id: session, email: "person@example.com" },
      ...{ conversation_title: "private words", agent_state: "working" },
      ...changes,
    };
    return adapters.antigravity.normalize(
      "title",
      Object.fromEntries(
        Object.entries(payload).filter(([key]) => !drop.includes(key)),
      ),
      new Date(0),
    );
  };
  const state = (changes: Payload) => {
    const outcome = said(changes);
    return outcome.kind === "ignored"
      ? outcome.reason
      : outcome.observation.state;
  };
  expect(said({})).toEqual({
    kind: "observation",
    observation: {
      ...{ agent: "antigravity", sessionId: session, project: "secret" },
      ...{ occurredAt: new Date(0).toISOString(), state: "working" },
      hook: undefined,
    },
  });
  expect(state({ agent_state: "tool_use" })).toBe("working");
  expect(state({ agent_state: "idle" })).toBe("idle");
  for (const agent_state of ["tool_use", "working", "idle"])
    expect(state({ agent_state, tool_confirmation_pending: true })).toBe(
      "asking",
    );
  // Before the first prompt there is no conversation yet.
  expect(state({ conversation_id: "", session_id: "" })).toBe(
    "missing_session",
  );
  for (const agent_state of ["initializing", "authenticating", "error", "new"])
    expect(state({ agent_state })).toBe("unknown_event");
  // A hook cannot pass for it, nor it for a hook.
  expect(state({ hook_event_name: "Stop" })).toBe("event_mismatch");
  expect(
    adapters.antigravity.normalize("Stop", {
      ...{ session_id: session, agent_state: "idle" },
    }),
  ).toEqual({ kind: "ignored", reason: "event_mismatch" });
});

it("passes a first message as text, also when it looks like an option", () => {
  for (const { launch } of Object.values(adapters)) {
    const given = launch.prompt("--dangerously-skip-permissions");
    expect(given.at(-1)).toBe(" --dangerously-skip-permissions");
    expect(given.slice(0, -1).every((one) => one === "-i")).toBe(true);
    // Only one that asks more often than the default.
    expect(Object.keys(launch.modes).every((mode) => mode === "plan")).toBe(
      true,
    );
  }
});
