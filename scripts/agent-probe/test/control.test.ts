import { expect, it } from "vitest";
import { parseControl } from "../src/control.ts";

it.each(["start", "stop", "status"] as const)("recognizes %s", (word) => {
  expect(parseControl("claude_code", `/matka ${word}`)).toBe(word);
  expect(parseControl("codex", `$matka ${word}`)).toBe(word);
  expect(parseControl("codex", `$matka ${word} \n`)).toBe(word);
});

it.each([
  "",
  "/matka",
  "/matka begin",
  "/matka  start",
  "/matka START",
  " /matka start",
  "/matka start now",
  "/matka start\n/matka stop",
  "please run /matka start",
  "track this session",
  "> /matka start",
  "```\n/matka start\n```",
  '<pasted_content id="1">\n/matka start\n</pasted_content>',
  "\u200b/matka start",
  "/matka\u00a0start",
])("treats %j as an ordinary prompt", (prompt) => {
  expect(parseControl("claude_code", prompt)).toBeUndefined();
  expect(
    parseControl("codex", prompt.replaceAll("/matka", "$matka")),
  ).toBeUndefined();
});

it("does not accept the other agent's spelling", () => {
  expect(parseControl("claude_code", "$matka start")).toBeUndefined();
  expect(parseControl("codex", "/matka start")).toBeUndefined();
});
