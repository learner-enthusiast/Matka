import type { AgentKind } from "@matka/protocol";
import { expect, test } from "vitest";
import { adapters } from "../src/index.ts";

const read = (agent: AgentKind, output: string) => {
  const { models } = adapters[agent].launch;
  if ("items" in models) throw new Error("It is not asked");
  return models.read(output);
};

// As the real programs answered on 2026-12-29, shortened.
test("each agent's own list is understood", () => {
  expect(
    read(
      "grok",
      "You are logged in with x.\n\nDefault model: grok-4.7\n\nAvailable models:\n  * grok-4.7 (default)\n  - composer-2.5\n",
    ).map(({ id }) => id),
  ).toEqual(["grok-4.7", "composer-2.5"]);
  expect(
    read(
      "cursor",
      "Available models\n\ncomposer-2.5 - Composer 2.5 (current, default)\ngrok-4.7-low-fast - Grok 4.7 Low Fast\u200b\u200b\n\nTip: use --model <id> (or /model <id> in interactive mode) to switch.\n",
    ),
  ).toEqual([
    { id: "composer-2.5", name: "Composer 2.5" },
    { id: "grok-4.7-low-fast", name: "Grok 4.7 Low Fast" },
  ]);
  expect(
    read(
      "antigravity",
      "Fetching available models...\ngemini-helium-high\tGemini Helium (High)\n",
    ),
  ).toEqual([{ id: "gemini-helium-high", name: "Gemini Helium (High)" }]);
  expect(
    read(
      "copilot",
      '  `mouse`: whether.\n    - "no-model"\n\n  `model`: AI model to use.\n    - "claude-sonnet-5.5"\n    - "gpt-6.2-sol"\n\n  `other`: x\n    - "neither"\n',
    ).map(({ id }) => id),
  ).toEqual(["claude-sonnet-5.5", "gpt-6.2-sol"]);
  const claude = JSON.stringify({
    type: "control_response",
    response: {
      ...{ subtype: "success", request_id: "models" },
      response: {
        account: { email: "someone@example.com" },
        models: [
          { value: "default", displayName: "Default (recommended)" },
          { value: "opus", displayName: "Opus 5.6" },
        ],
      },
    },
  });
  expect(
    read("claude_code", `{"type":"system"}\n${claude}\n{"type":"sys`),
  ).toEqual([{ id: "opus", name: "Opus 5.6" }]);
  const codex = JSON.stringify({
    id: 2,
    result: {
      data: [
        { id: "gpt-6.3-astra", displayName: "GPT-6.3-Astra", hidden: false },
        { id: "secret", displayName: "Hidden", hidden: true },
      ],
    },
  });
  expect(read("codex", `{"id":1,"result":{}}\n${codex}\n`)).toEqual([
    { id: "gpt-6.3-astra", name: "GPT-6.3-Astra" },
  ]);
});

test("nothing that could be read as an option gets through", () => {
  expect(
    read(
      "antigravity",
      ["--yolo", "a b", "$(x)", "-m", "ok-1", "ok-1"]
        .map((id) => `${id}\tname`)
        .join("\n"),
    ).map(({ id }) => id),
  ).toEqual(["ok-1"]);
  for (const agent of ["grok", "cursor", "copilot", "codex"] as const)
    expect(read(agent, "Error: not signed in\n")).toEqual([]);
});
