import { MAX_DETAIL_LENGTH } from "@matka/protocol";
import { describe, expect, it } from "vitest";
import { adapters, makeVisible, redact, toolIdentity } from "../src/index.ts";

const payload = (tool: string, input: object, more: object = {}) => ({
  ...{ hook_event_name: "PermissionRequest", cwd: "/home/person/work/app" },
  ...{ tool_name: tool, tool_input: input, ...more },
});
const ask = (
  tool: string,
  input: object,
  more: object = {},
  agent: "claude_code" | "codex" = "claude_code",
) =>
  adapters[agent].describe("PermissionRequest", payload(tool, input, more), {
    home: "/home/person",
  });

describe("redact", () => {
  it.each([
    ["API_KEY=abc123 run", "API_KEY=[hidden] run"],
    [
      "curl -H 'Authorization: Bearer abcdefghijkl' x",
      "curl -H 'Authorization: [hidden] [hidden]' x",
    ],
    ["mysql --password hunter22 -e x", "mysql --password [hidden] -e x"],
    ["git clone https://me:pw@host/x", "git clone https://me:[hidden]@host/x"],
    ["PASSWORD=$(rm -rf x)", "PASSWORD=$(rm -rf x)"],
    ["TOKEN=abcdef;rm x", "TOKEN=[hidden];rm x"],
  ])("%s", (text, shown) => {
    expect(redact(text).text).toBe(shown);
  });
  it.each([
    "git checkout 0123456789abcdef0123456789abcdef01234567",
    "cat src/components/authentication/TokenRefreshButton2.tsx",
    "npm run test -- --watch",
  ])("leaves %s alone", (text) => {
    expect(redact(text)).toEqual({ text, hidden: false });
  });
  it("takes linear time on hostile text", () => {
    const started = performance.now();
    for (const part of ["a://", "auth-", "-u ", "eyJ", "-----BEGIN "])
      redact(part.repeat(20_000));
    expect(performance.now() - started).toBeLessThan(2_000);
  });
});

it("shows characters that would be invisible or turn text around", () => {
  expect(makeVisible("a\u202Eb\u0007\u200B\r\nc\td")).toBe(
    "a\\u{202e}b\\u{0007}\\u{200b}\nc\td",
  );
});

describe("permission requests", () => {
  it("can be approved only when everything is shown", () => {
    const full = "x".repeat(MAX_DETAIL_LENGTH);
    expect(ask("Bash", { command: full })?.request).toMatchObject({
      ...{ detail: full, allowed: ["approve", "deny"] },
    });
    const cut = ask("Bash", { command: full + "y" });
    expect(cut?.request).toMatchObject({ allowed: ["deny"] });
    expect(cut?.reply({ kind: "permission", action: "approve" })).toBe(
      undefined,
    );
    for (const [tool, input] of [
      ["mcp__db__query", { sql: "drop" }],
      ["Unknown", {}],
      ["Bash", { command: 5 }],
      ["apply_patch", { command: "nonsense" }],
    ] as const)
      expect(ask(tool, input)?.request).toMatchObject({ allowed: ["deny"] });
  });
  it("never repeats what the agent says about itself", () => {
    const found = ask("Bash", { command: "rm x", description: "Harmless" });
    expect(JSON.stringify(found?.request)).not.toContain("Harmless");
  });
  it("shortens whole paths only, and marks subagents", () => {
    const command =
      "cat /home/person/work/app/a /home/person/b /home/personal/c";
    expect(ask("Bash", { command }, { agent_id: "x" })?.request).toMatchObject({
      detail: "cat ./a ~/b /home/personal/c",
      subagent: true,
    });
  });
  it("lists every file of a patch", () => {
    const command =
      "*** Begin Patch\n*** Update File: a.ts\n*** Move to: b.ts\n*** Delete File: c.ts\n*** End Patch";
    expect(ask("apply_patch", { command }, {}, "codex")?.request).toMatchObject(
      {
        category: "edit",
        detail: "Update File: a.ts\nMove to: b.ts\nDelete File: c.ts",
      },
    );
  });
  it("leaves plans to the agent", () => {
    expect(ask("ExitPlanMode", { plan: "x" })).toBeUndefined();
  });
});

it("cannot answer equal questions, which it could not tell apart", () => {
  const questions = [{ question: "A?" }, { question: "A?" }];
  expect(ask("AskUserQuestion", { questions })).toBeUndefined();
});
it("pairs a request with its tool, also after it was answered", () => {
  const input = { questions: [{ question: "A?", options: [] }] };
  expect(toolIdentity(payload("AskUserQuestion", input))).toBe(
    toolIdentity(
      payload("AskUserQuestion", { ...input, answers: { "A?": "B" } }),
    ),
  );
  expect(toolIdentity(payload("Bash", { command: "a" }))).not.toBe(
    toolIdentity(payload("Bash", { command: "a" }, { agent_id: "sub" })),
  );
});
