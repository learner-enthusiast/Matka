import { expect, test } from "vitest";
import type { AgentQuestion } from "@matka/protocol";
import {
  ago,
  choose,
  messageProblem,
  promptHelp,
  relative,
} from "../src/index.ts";

test("each agent is named when it gets a message", () => {
  expect(promptHelp({ agent: "copilot", status: "working" })).toBe(
    "Copilot CLI did not ask for this. It gets this once its turn is over. It approves nothing.",
  );
  expect(promptHelp({ agent: "cursor", status: "idle" })).toContain(
    "It starts a new turn.",
  );
  expect(promptHelp({ agent: "codex", status: "working" })).toContain("joins");
  expect(promptHelp({ agent: "claude_code", status: "working" })).toContain(
    "Claude gets it after its next tool",
  );
});

test("times read the same without RelativeTimeFormat", () => {
  // Null, because the default would replace undefined.
  const none = null as unknown as typeof Intl.RelativeTimeFormat;
  const english = class extends Intl.RelativeTimeFormat {
    constructor() {
      super("en", { numeric: "auto" });
    }
  } as unknown as typeof Intl.RelativeTimeFormat;
  for (const unit of ["second", "minute", "hour", "day"] as const)
    for (const value of [-45, -2, -1, 1, 2, 30])
      expect(relative(value, unit, none)).toBe(relative(value, unit, english));
  expect(ago(new Date(1_000).toISOString(), 5_000)).toBe("just now");
});

test("choosing keeps the order of the options", () => {
  const question = (multiple: boolean): AgentQuestion => ({
    ...{ text: "Which?", multiple },
    options: ["a", "b", "c"].map((label) => ({ label })),
  });
  const many = question(true);
  expect(choose(many, "c", "a", true)).toBe("a, c");
  expect(choose(many, "a, c", "a", false)).toBe("c");
  expect(choose(many, "own words", "b", true)).toBe("b");
  expect(choose(question(false), "a", "b", true)).toBe("b");
});

test("a message must say something and must not be Matka's own command", () => {
  expect(messageProblem(" \n")).not.toBe("");
  expect(messageProblem(" $matka track")).not.toBe("");
  expect(messageProblem("/MATKA untrack")).not.toBe("");
  expect(messageProblem("explain matka")).toBe("");
});
