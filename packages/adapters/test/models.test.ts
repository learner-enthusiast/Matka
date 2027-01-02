import type { AgentKind } from "@matka/protocol";
import { expect, test } from "vitest";
import { adapters, settingArguments } from "../src/index.ts";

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
  const opened = JSON.stringify({
    ...{ jsonrpc: "2.0", id: 2 },
    result: {
      models: {
        currentModelId: "auto",
        availableModels: [
          { modelId: "auto", name: "Auto", description: "Let Copilot pick" },
          { modelId: "auto", name: "Auto", _meta: { copilotUsage: "1x" } },
        ],
      },
    },
  });
  expect(
    read(
      "copilot",
      `{"jsonrpc":"2.0","id":1,"result":{}}\n{"method":"session/update"}\n${opened}\n`,
    ),
  ).toEqual([{ id: "auto", name: "Auto" }]);
  const claude = JSON.stringify({
    type: "control_response",
    response: {
      ...{ subtype: "success", request_id: "models" },
      response: {
        account: { email: "someone@example.com" },
        models: [
          { value: "default", displayName: "Default (recommended)" },
          {
            ...{ value: "opus", displayName: "Opus 5.6" },
            supportedEffortLevels: ["low", "max", "--yolo"],
          },
          { value: "old", displayName: "Old" },
        ],
      },
    },
  });
  expect(
    read("claude_code", `{"type":"system"}\n${claude}\n{"type":"sys`),
  ).toEqual([
    { id: "opus", name: "Opus 5.6", efforts: ["low", "max"] },
    { id: "old", name: "Old", efforts: [] },
  ]);
  const codex = JSON.stringify({
    id: 2,
    result: {
      data: [
        {
          ...{ id: "gpt-6.3-astra", displayName: "GPT-6.3-Astra" },
          hidden: false,
          supportedReasoningEfforts: [{ reasoningEffort: "ultra" }],
        },
        { id: "secret", displayName: "Hidden", hidden: true },
      ],
    },
  });
  expect(read("codex", `{"id":1,"result":{}}\n${codex}\n`)).toEqual([
    { id: "gpt-6.3-astra", name: "GPT-6.3-Astra", efforts: ["ultra"] },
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

const cursor = read(
  "cursor",
  [
    "composer-2.5 - Composer 2.5 (current, default)",
    ...["low", "high", "xhigh"].flatMap((one) => [
      `grok-4.7-${one} - Grok 4.7 ${one === "xhigh" ? "Extra High" : one === "low" ? "Low" : "High"}`,
      `grok-4.7-${one}-fast - Grok 4.7 ${one === "xhigh" ? "Extra High" : one === "low" ? "Low" : "High"} Fast`,
    ]),
    "cursor-grok-4.6-medium - Grok 4.6 Medium",
    ...["gpt-7 - GPT 7", "gpt-7-low - GPT 7 Low", "gpt-7-high - GPT 7 High"],
  ].join("\n"),
);
test("models that differ only in their level become one with levels", () => {
  expect(
    JSON.parse(
      JSON.stringify(cursor, (key, value: unknown) =>
        key === "byEffort" ? undefined : value,
      ),
    ),
  ).toEqual([
    { id: "composer-2.5", name: "Composer 2.5" },
    {
      ...{ id: "grok-4.7", name: "Grok 4.7", needsEffort: true },
      efforts: ["low", "high", "xhigh"],
    },
    {
      ...{ id: "grok-4.7-fast", name: "Grok 4.7 Fast", needsEffort: true },
      efforts: ["low", "high", "xhigh"],
    },
    { id: "cursor-grok-4.6-medium", name: "Grok 4.6 Medium" },
    // This one also exists without a level.
    { id: "gpt-7", name: "GPT 7", efforts: ["low", "high"] },
  ]);
  expect(
    read(
      "antigravity",
      "gemini-4-hydrogen-xhigh\tGemini Hydrogen (XHigh)\ngemini-4-hydrogen-low\tGemini Hydrogen (Low)\n",
    ),
  ).toMatchObject([
    { id: "gemini-4-hydrogen", name: "Gemini Hydrogen", needsEffort: true },
  ]);
});

test("one word for the effort becomes what each agent calls it", () => {
  const say = (
    agent: AgentKind,
    choice: { model?: string; effort?: string },
    known = cursor,
  ) => settingArguments(adapters[agent].launch, choice, known)?.join(" ");
  const high = { effort: "high" };
  expect(say("claude_code", high)).toBe("--effort high");
  expect(say("codex", { model: "gpt-6-sol", ...high })).toBe(
    '--model gpt-6-sol -c model_reasoning_effort="high"',
  );
  expect(say("copilot", high)).toBe("--reasoning-effort high");
  expect(say("grok", high)).toBe("--reasoning-effort high");
  expect(say("cursor", { model: "grok-4.7", ...high })).toBe(
    "--model grok-4.7-high",
  );
  expect(say("cursor", { model: "grok-4.7-fast", effort: "xhigh" })).toBe(
    "--model grok-4.7-xhigh-fast",
  );
  expect(say("cursor", { model: "gpt-7" })).toBe("--model gpt-7");
  // Its own full name still works, and nothing is ever guessed.
  expect(say("cursor", { model: "grok-4.7-low" })).toBe("--model grok-4.7-low");
  expect(say("cursor", { model: "grok-4.7" })).toBeUndefined();
  expect(say("cursor", { model: "grok-4.7", effort: "max" })).toBeUndefined();
  expect(say("cursor", high)).toBeUndefined();
  expect(say("gemini", { model: "pro", ...high })).toBeUndefined();
  expect(say("gemini", { model: "pro" })).toBe("--model pro");
  const old = [{ id: "old", name: "Old", efforts: [] }];
  expect(say("claude_code", { model: "old", ...high }, old)).toBeUndefined();
  expect(say("claude_code", {})).toBe("");
});
