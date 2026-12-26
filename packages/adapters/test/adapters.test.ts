import { readFileSync } from "node:fs";
import { agentKindSchema, type AgentKind } from "@matka/protocol";
import { describe, expect, it } from "vitest";
import { adapters } from "../src/index.ts";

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
const fixtures = { claude_code: load("claude"), codex: load("codex") };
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

describe.each(agentKindSchema.options)("%s", (agent) => {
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
