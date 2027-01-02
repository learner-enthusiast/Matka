import { afterEach, describe, expect, test, vi } from "vitest";
import { startAskTool, type AskTool } from "../src/host/ask-tool.ts";
import {
  questionIn,
  requestOf,
  restore,
  typedAnswer,
  type Asked,
} from "../src/host/questions.ts";

const form = (properties: object, message = "Setup") =>
  questionIn("elicitation/create", {
    ...{ mode: "form", message },
    requestedSchema: { type: "object", properties },
  });

describe("forms", () => {
  test("every kind of field is asked, and answered in its own type", () => {
    const asked = form({
      name: { type: "string", title: "Name", description: "Of the project" },
      port: { type: "integer", title: "Port" },
      tests: { type: "boolean", title: "Add tests?" },
      tools: {
        ...{ type: "array", title: "Tools" },
        items: {
          anyOf: [
            { const: "a", title: "Lint, strict" },
            { const: "b", title: "Format" },
          ],
        },
      },
    });
    expect(asked?.questions.map(({ text }) => text)).toEqual([
      ...["Setup\n\nName\nOf the project", "Port", "Add tests?", "Tools"],
    ]);
    expect(asked?.questions.map(({ multiple }) => multiple)).toEqual([
      ...[false, false, false, true],
    ]);
    // A label may hold what joins the labels.
    expect(asked?.reply(["app", "80", "Yes", "Lint, strict, Format"])).toEqual({
      action: "accept",
      content: { name: "app", port: 80, tests: true, tools: ["a", "b"] },
    });
    expect(asked?.reply(undefined)).toEqual({ action: "cancel" });
  });
  test("a page to open, or what is not understood, is no question", () => {
    expect(
      questionIn("elicitation/create", { mode: "url", message: "x", url: "y" }),
    ).toBeUndefined();
    expect(form({})).toBeUndefined();
    expect(questionIn("fs/read_text_file", {})).toBeUndefined();
    expect(questionIn("constructor", {})).toBeUndefined();
  });
});

test("Cursor gets its own options back, and other words as a reason", () => {
  const asked = questionIn("cursor/ask_question", {
    ...{ toolCallId: "1", title: "Colours" },
    questions: [
      {
        ...{ id: "q", prompt: "Which?", allowMultiple: true },
        options: [
          { id: "r", label: "Red" },
          { id: "b", label: "Blue" },
        ],
      },
    ],
  });
  expect(asked?.reply(["Red, Blue"])).toEqual({
    outcome: {
      outcome: "answered",
      answers: [{ questionId: "q", selectedOptionIds: ["r", "b"] }],
    },
  });
  expect(JSON.stringify(asked?.reply(["Green"]))).toContain("Which? Green");
});

test("others see no secret, and the agent gets its own label back", () => {
  const item = {
    ...{ text: "Which key?", multiple: false },
    options: [{ label: "password=hunter2hunter2" }, { label: "None" }],
  };
  const request = requestOf([item]);
  const shown = request?.questions[0]?.options[0]?.label ?? "";
  expect(shown).not.toContain("hunter2");
  expect(restore(item, request?.questions[0], shown)).toBe(
    "password=hunter2hunter2",
  );
  expect(restore(item, request?.questions[0], "Another")).toBe("Another");
  // Too long to be shown whole, so it is asked only at the terminal.
  expect(requestOf([{ ...item, text: "x".repeat(2_000) }])).toBeUndefined();
});

test("a number chooses, and everything else is an answer", () => {
  const options = [{ label: "Red" }, { label: "Blue" }];
  const one = { text: "?", options, multiple: false };
  expect(typedAnswer(one, "2")).toBe("Blue");
  expect(typedAnswer(one, "3")).toBe("3");
  expect(typedAnswer(one, " Green ")).toBe("Green");
  expect(typedAnswer(one, "1 2")).toBe("1 2");
  expect(typedAnswer({ ...one, multiple: true }, "1, 2")).toBe("Red, Blue");
});

describe("the tool for agents that have none", () => {
  let tool: AskTool | undefined;
  afterEach(() => tool?.close());
  const world = async (times: { pauseMs: number; againMs: number }) => {
    const opened: { asked: Asked; gone: AbortSignal }[] = [];
    const answers: ((text: string | undefined) => void)[] = [];
    const late: string[] = [];
    tool = await startAskTool(
      (asked, gone) => {
        opened.push({ asked, gone });
        return new Promise((resolve) => {
          answers.push((text) => {
            resolve(asked.reply(text === undefined ? undefined : [text]));
          });
          gone.addEventListener("abort", () => {
            resolve(undefined);
          });
        });
      },
      (text) => late.push(text),
      times,
    );
    const { url, headers } = tool.entry as {
      url: string;
      headers: { name: string; value: string }[];
    };
    const own = Object.fromEntries(headers.map((h) => [h.name, h.value]));
    const post = (body: object, given: Record<string, string> = own) =>
      fetch(url, {
        ...{ method: "POST", headers: given },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, ...body }),
      });
    const ask = async (question: string, meta: object = {}) => {
      const response = await post({
        method: "tools/call",
        params: {
          name: "ask_the_user",
          arguments: { questions: [{ question }] },
          ...meta,
        },
      });
      return response.text();
    };
    return { opened, answers, late, post, ask };
  };
  const slow = { pauseMs: 10_000, againMs: 10_000 };

  test("only the agent it was made for can use it", async () => {
    const { post, opened } = await world(slow);
    expect((await post({ method: "tools/list" }, {})).status).toBe(401);
    expect(
      (await post({ method: "tools/list" }, { Authorization: "Bearer x" }))
        .status,
    ).toBe(401);
    const list = await (await post({ method: "tools/list" })).text();
    expect(list).toContain('"ask_the_user"');
    const bad = await post({ method: "tools/call", params: { name: "rm" } });
    expect(await bad.text()).toContain("-32602");
    expect(opened).toEqual([]);
  });
  test("one question goes on over several calls", async () => {
    const { ask, opened, answers } = await world({
      ...{ pauseMs: 60, againMs: 5_000 },
    });
    expect(await ask("Which?")).toContain("has not answered yet");
    const again = ask("Which?");
    answers[0]?.("Blue");
    expect(await again).toContain("Blue");
    expect(opened).toHaveLength(1);
    // The same question later is a new one.
    ask("Which?").catch(() => undefined);
    await vi.waitFor(() => {
      expect(opened).toHaveLength(2);
    });
  });
  test("an answer that nobody came back for is not lost", async () => {
    const { ask, answers, late } = await world({ pauseMs: 30, againMs: 80 });
    await ask("Which?");
    answers[0]?.("Blue");
    await vi.waitFor(() => {
      expect(late).toHaveLength(1);
    });
    expect(late[0]).toContain("Blue");
  });
  test("a question that nobody waits for is withdrawn", async () => {
    const { ask, opened, late } = await world({ pauseMs: 30, againMs: 30 });
    await ask("Which?");
    await vi.waitFor(() => {
      expect(opened[0]?.gone.aborted).toBe(true);
    });
    expect(late).toEqual([]);
  });
  test("whoever follows the progress waits in one call", async () => {
    const { ask, answers } = await world({ pauseMs: 30, againMs: 30 });
    const text = ask("Which?", { _meta: { progressToken: 7 } });
    await new Promise((resolve) => setTimeout(resolve, 120));
    answers[0]?.("Blue");
    expect(await text).toContain("Blue");
    expect(await text).toContain("notifications/progress");
  });
});
