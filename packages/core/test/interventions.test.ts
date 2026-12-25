import type { InterventionRequest } from "@matka/protocol";
import { beforeEach, expect, it } from "vitest";
import { InterventionBook } from "../src/tracking/index.ts";

const shell: InterventionRequest = {
  ...{ kind: "permission", category: "shell", detail: "x" },
  allowed: ["approve", "deny"],
};
const approve = { kind: "permission", action: "approve" } as const;
let book: InterventionBook;
const add = (
  id: string,
  runId = "run",
  request: InterventionRequest = shell,
  toolKey = "key",
) => book.add({ id, runId, request, toolKey });
beforeEach(() => {
  book = new InterventionBook();
});

it("delivers the first fitting answer of the right run, once", () => {
  add("a");
  expect(book.decide("a", "other", approve)).toBe("unknown");
  expect(book.decide("a", "run", { kind: "reply", text: "x" })).toBe("unfit");
  expect(book.decide("a", "run", approve)).toBe("deliver");
  expect(book.decide("a", "run", approve)).toBe("duplicate");
  expect(book.close("a")).toBe(false);
  expect(book.finish("a")).toBe(true);
  expect(book.finish("a")).toBe(false);
  expect(book.decide("a", "run", approve)).toBe("duplicate");
  expect(add("a")).toBe(false);
});
it("settles one of several equal calls for each result", () => {
  add("a");
  add("b");
  const finished = { type: "tool.finished", tool: "Bash" } as const;
  expect(book.settledBy("run", finished, "other")).toEqual([]);
  expect(book.settledBy("run", finished, undefined)).toEqual([]);
  expect(book.settledBy("run", finished, "key")).toEqual([
    { id: "a", reason: "answered_locally" },
  ]);
});
it("keeps an offer for messages until the person types", () => {
  add("a");
  add("b", "run", { kind: "reply" });
  add("c", "other");
  expect(book.settledBy("run", { type: "turn.completed" }, undefined)).toEqual([
    { id: "a", reason: "session_moved_on" },
  ]);
  expect(
    book.settledBy("run", { type: "prompt.submitted" }, undefined),
  ).toEqual([
    { id: "a", reason: "session_moved_on" },
    { id: "b", reason: "answered_locally" },
  ]);
  expect(book.open()).toEqual(["a", "b", "c"]);
});
it("remembers a bounded number of answered questions", () => {
  for (let n = 0; n < 1_001; n++) {
    add(String(n));
    book.close(String(n));
  }
  expect(book.size).toBe(0);
  expect(book.decide("0", "run", approve)).toBe("unknown");
  expect(book.decide("1", "run", approve)).toBe("duplicate");
});
