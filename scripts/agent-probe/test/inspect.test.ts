import { describe, expect, it } from "vitest";
import { agents, type Agent } from "../src/events.ts";
import { inspect, MAX_INPUT_BYTES } from "../src/inspect.ts";
import { fixture, fixtures } from "./helpers.ts";

const key = Buffer.alloc(32, 1);
const run = (agent: Agent, event: string, payload: unknown, with_ = key) =>
  inspect(typeof payload === "string" ? payload : JSON.stringify(payload), {
    agent,
    event,
    key: with_,
  });

describe.each(agents)("%s events", (agent) => {
  it.each([
    ...["SessionStart", "UserPromptSubmit", "PreToolUse", "PostToolUse"],
    ...["PermissionRequest", "Stop", "Interrupt", "SessionEnd"],
    ...["SubagentStart", "SubagentStop"],
  ])("accepts the captured %s payload", (event) => {
    const payload = fixture(agent, event);
    const report = run(agent, event, payload);
    expect(report).toMatchObject({
      agent,
      event,
      session: expect.stringMatching(/^[\da-f]{16}$/u) as string,
      transcriptPath: "present",
    });
    expect(report).toHaveProperty(
      "fields",
      expect.objectContaining({ session_id: "string", cwd: "string" }),
    );
  });

  it("reports no content, path or identifier from any payload", () => {
    for (const [event, payload] of Object.entries(fixtures[agent])) {
      const secret = "SECRET-content";
      const report = JSON.stringify(
        run(agent, event, {
          ...payload,
          prompt: secret,
          tool_input: { command: secret },
          last_assistant_message: secret,
          reason: payload["reason"] ?? secret,
          "SECRET-content key": 1,
        }),
      );
      expect(report).not.toContain("rejected");
      expect(report).not.toContain(secret);
      expect(report).not.toContain("/synthetic");
      expect(report).not.toContain(String(payload["session_id"]));
    }
  });

  it("rejects bad input without echoing it", () => {
    const prompt = fixture(agent, "UserPromptSubmit");
    const cases = [
      ["{", "malformed_json"],
      ["", "malformed_json"],
      ["[]", "not_an_object"],
      ["null", "not_an_object"],
      [{ ...prompt, hook_event_name: "Stop" }, "event_mismatch"],
      [{ ...prompt, hook_event_name: "Invented" }, "unknown_event"],
      [{ ...prompt, session_id: undefined }, "missing_session"],
      [{ ...prompt, session_id: "" }, "missing_session"],
      [{ ...prompt, session_id: 7 }, "missing_session"],
      [{ ...prompt, prompt: 7 }, "unexpected_shape"],
      ["x".repeat(MAX_INPUT_BYTES + 1), "too_large"],
    ] as const;
    for (const [payload, rejected] of cases)
      expect(run(agent, "UserPromptSubmit", payload)).toEqual({
        at: expect.any(String) as string,
        agent,
        event: "UserPromptSubmit",
        rejected,
      });
    expect(run(agent, "constructor", prompt)).toHaveProperty(
      "rejected",
      "unknown_event",
    );
  });

  it("separates sessions that share a directory", () => {
    const session = (changes: object, with_ = key) => {
      const report = run(
        agent,
        "Stop",
        { ...fixture(agent, "Stop"), ...changes },
        with_,
      );
      return "session" in report ? report.session : undefined;
    };
    const a = session({ session_id: "a", cwd: "/same" });
    expect(a).toBeDefined();
    expect(session({ session_id: "b", cwd: "/same" })).not.toBe(a);
    // The directory plays no part, and another test's key gives other names.
    expect(session({ session_id: "a", cwd: "/other" })).toBe(a);
    expect(session({ session_id: "a" }, Buffer.alloc(32, 2))).not.toBe(a);
  });
});

it("detects a hook registered for the wrong agent", () => {
  expect(run("claude_code", "Stop", fixture("codex", "Stop"))).toHaveProperty(
    "rejected",
    "unexpected_shape",
  );
  expect(run("codex", "Stop", fixture("claude_code", "Stop"))).toHaveProperty(
    "rejected",
    "unexpected_shape",
  );
});

it("distinguishes a null transcript from a missing one", () => {
  const codex = fixture("codex", "Stop", { transcript_path: null });
  expect(run("codex", "Stop", codex)).toHaveProperty("transcriptPath", "null");
  const claude = fixture("claude_code", "Stop", { transcript_path: undefined });
  expect(run("claude_code", "Stop", claude)).toHaveProperty(
    "transcriptPath",
    "absent",
  );
});
