import { readFileSync } from "node:fs";
import { adapters, makeVisible, redact } from "@matka/adapters";
import {
  agentKindSchema,
  decideInputSchema,
  deviceFrameSchema,
  ingestRequestSchema,
  interventionDecisionSchema,
  interventionRequestSchema,
  localRequestSchema,
  observationSchema,
  registerRequestSchema,
  reportRequestSchema,
  type AgentKind,
} from "@matka/protocol";
import fc from "fast-check";
import {
  FrameDecoder,
  encodeFrame,
} from "../../../../apps/cli/src/local/frames.ts";
import { check, same, type Family, type Json } from "../family.ts";

type Payload = Record<string, Json>;
const captured = (agent: string) =>
  (
    JSON.parse(
      readFileSync(
        new URL(
          `../../../agent-probe/fixtures/${agent}/events.json`,
          import.meta.url,
        ),
        "utf8",
      ),
    ) as { events: Record<string, Payload> }
  ).events;
const fixtures: Record<AgentKind, Record<string, Payload>> = {
  ...{ claude_code: captured("claude"), codex: captured("codex") },
  ...{ grok: captured("grok"), cursor: captured("cursor") },
  ...{ copilot: captured("copilot"), gemini: captured("gemini") },
  antigravity: captured("agy"),
};
const CANARY = "canary-7f3a-private";
const agent = fc.constantFrom<AgentKind>("claude_code", "codex");
/** Those that can only be followed speak the same to the hook. */
const anyAgent = fc.constantFrom(...agentKindSchema.options);
const words = fc.string({ unit: "grapheme", maxLength: 40 });
const secretText = fc.string({
  unit: fc.constantFrom(
    ..."abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789",
  ),
  ...{ minLength: 20, maxLength: 36 },
});

const hook = anyAgent.chain((of) =>
  fc.record({
    kind: fc.constant("hook"),
    agent: fc.constant(of),
    event: fc.constantFrom(...Object.keys(fixtures[of])),
    session: fc.uuid(),
    /** Content that must never leave the hook. */
    leakIn: fc.constantFrom(
      "prompt",
      "tool_input",
      "tool_response",
      "cwd",
      "extra",
      "last_assistant_message",
    ),
    drop: fc.option(
      fc.constantFrom(
        "session_id",
        "hook_event_name",
        "tool_name",
        "turn_id",
        "source",
        "prompt",
      ),
      { nil: undefined },
    ),
    mislabel: fc.boolean(),
  }),
);
const command = fc.record({
  kind: fc.constant("command"),
  agent,
  before: fc.constantFrom("", " ", "please ", '"', "> ", "\n"),
  word: fc.constantFrom(
    "start",
    "stop",
    "status",
    "START",
    "begin",
    "starts",
    "",
  ),
  after: fc.constantFrom("", " ", "\n", " now", '"', "."),
  session: fc.uuid(),
});
const formats: Record<string, (value: string) => string> = {
  github: (v) => `ghp_${v}`,
  openai: (v) => `sk-${v}`,
  slack: (v) => `xoxb-${v}`,
  matka: (v) => `matka_dev_${v}`,
  aws: (v) =>
    `AKIA${v
      .toUpperCase()
      .replace(/[^A-Z0-9]/gu, "A")
      .slice(0, 16)}`,
  jwt: (v) => `eyJ${v}.eyJ${v}.${v}`,
};
const places: Record<string, (secret: string) => string> = {
  env: (s) => `API_TOKEN=${s} ./deploy`,
  header: (s) => `curl -H "Authorization: Bearer ${s}" https://api.test/x`,
  flag: (s) => `tool --password ${s} --verbose`,
  equals: (s) => `tool --api-key=${s}`,
  json: (s) => `echo '{"password": "${s}"}'`,
  address: (s) => `git clone https://me:${s}@git.test/a.git`,
  user: (s) => `curl -u me:${s} https://api.test`,
};
const secret = fc.oneof(
  fc.record({
    kind: fc.constant("secret"),
    format: fc.constantFrom(...Object.keys(formats)),
    value: secretText,
    before: fc.constantFrom("", "echo ", "a && ", "x|"),
    after: fc.constantFrom("", " && ls", ";", "\nnext"),
  }),
  fc.record({
    kind: fc.constant("secret"),
    place: fc.constantFrom(...Object.keys(places)),
    value: secretText,
    before: fc.constantFrom("", "cd /tmp && "),
    after: fc.constantFrom("", " && ls", " # done"),
  }),
);
const permission = fc.record({
  kind: fc.constant("permission"),
  agent,
  tool: fc.constantFrom(
    "Bash",
    "Edit",
    "Write",
    "Read",
    "WebFetch",
    "apply_patch",
    "mcp__private__tool",
    "Unknown",
    "ExitPlanMode",
  ),
  text: fc.oneof(
    words,
    fc.constantFrom(
      "rm -rf ./build",
      "ls \u202Etxt.exe",
      "a\u200bb",
      "x\u0007",
      "echo ok\r\n",
    ),
    fc.string({ minLength: 3_990, maxLength: 4_010 }),
  ),
  description: words,
});
const answered = fc.record({
  kind: fc.constant("question"),
  questions: fc.uniqueArray(
    fc.record({
      text: fc.string({ minLength: 1, maxLength: 60 }),
      options: fc.array(fc.string({ minLength: 1, maxLength: 20 }), {
        maxLength: 4,
      }),
      multi: fc.boolean(),
    }),
    { minLength: 1, maxLength: 4, selector: ({ text }) => text },
  ),
  answers: fc.array(
    fc.string({ unit: "grapheme", minLength: 1, maxLength: 60 }),
    { minLength: 1, maxLength: 4 },
  ),
});
const typed = fc.record({
  kind: fc.constant("typed-text"),
  text: fc.oneof(
    fc.string({ unit: "binary", maxLength: 30 }),
    fc
      .tuple(
        fc.constantFrom("", " ", "\n"),
        fc.constantFrom("$matka", "/matka", "/MATKA", "$matkas", "matka"),
        fc.constantFrom("", " start", "x"),
      )
      .map((parts) => parts.join("")),
  ),
});
const frames = fc.record({
  kind: fc.constant("frames"),
  values: fc.array(fc.record({ text: words, n: fc.nat() }), {
    minLength: 1,
    maxLength: 6,
  }),
  cuts: fc.array(fc.nat({ max: 400 }), { maxLength: 8 }),
});

const at = "2026-01-01T00:00:00.000Z";
const id = "6b0c4a52-7a5d-4b0e-9c62-0e8a6f0f5b11";
const run = {
  id,
  agent: "codex",
  agentSessionId: "thread-12345678",
  startedAt: at,
};
const valid: Record<
  string,
  readonly [{ safeParse: (value: unknown) => { success: boolean } }, Payload]
> = {
  register: [
    registerRequestSchema,
    { v: 1, id, runId: id, ttlSeconds: 60, request: { kind: "reply" } },
  ],
  report: [
    reportRequestSchema,
    { v: 1, id, outcome: "closed", reason: "timed_out" },
  ],
  sync: [deviceFrameSchema, { v: 1, type: "sync", ids: [id] }],
  decide: [
    decideInputSchema,
    { id, sessionId: id, decision: { kind: "permission", action: "deny" } },
  ],
  ingest: [
    ingestRequestSchema,
    {
      v: 1,
      run,
      events: [
        {
          id,
          seq: "1",
          occurredAt: at,
          status: "idle",
          event: { type: "tracking.started" },
        },
      ],
    },
  ],
  local: [localRequestSchema, { v: 1, id, type: "await", interventionId: id }],
};
const mutation = fc.record({
  kind: fc.constant("schema"),
  schema: fc.constantFrom(...Object.keys(valid)),
  field: fc.nat({ max: 5 }),
  change: fc.oneof(
    fc.record({
      add: fc
        .string({ minLength: 1, maxLength: 12 })
        .filter(
          (name) => !["v", "id", "__proto__", "requestId"].includes(name),
        ),
      value: fc.oneof(words, fc.integer()),
    }),
    fc.record({
      replace: fc.oneof(
        fc.constant(null),
        fc.array(fc.nat(), { maxLength: 2 }),
        fc.double({ noInteger: true, noNaN: true, noDefaultInfinity: true }),
        fc.constantFrom("", "x", "-1", "null"),
      ),
    }),
  ),
});

const oracles: Record<string, (input: never) => void> = {
  hook({
    agent: of,
    event,
    session,
    leakIn,
    drop,
    mislabel,
  }: Record<string, string>) {
    const sent = fixtures[of as AgentKind][String(event)];
    const payload: Payload = {
      ...sent,
      session_id: session ?? "",
      // Grok and Copilot have a second name for it.
      ...(sent?.["sessionId"] ? { sessionId: session ?? "" } : {}),
      ...(sent?.["conversationId"]
        ? {
            conversationId: session ?? "",
            rootConversationId: session ?? "",
            hookEventName: event,
          }
        : {}),
    };
    if (leakIn === "cwd") payload["cwd"] = `/home/x/${CANARY}/project`;
    else if (leakIn === "tool_input")
      payload["tool_input"] = { command: CANARY };
    else if (leakIn) payload[leakIn] = CANARY;
    if (drop) payload[drop] = undefined as unknown as Json;
    if (drop === "session_id") {
      delete payload["sessionId"];
      delete payload["conversationId"];
    }
    const label = mislabel ? "SomethingElse" : String(event);
    const outcome = adapters[of as AgentKind].normalize(label, payload);
    check(
      !JSON.stringify(outcome).includes(CANARY),
      "Content passed the adapter",
    );
    if (mislabel || drop === "session_id" || drop === "hook_event_name")
      same(outcome.kind, "ignored", "A payload without identity");
    if (outcome.kind === "ignored") return;
    check(
      observationSchema.safeParse(outcome.observation).success,
      "Invalid observation",
    );
    same(
      [outcome.observation.agent, outcome.observation.sessionId],
      [of, session],
      "Identity",
    );
  },
  command({ agent: of, before, word, after, session }: Record<string, string>) {
    const known = ["start", "stop", "status"].includes(word ?? "");
    const adapter = adapters[of as AgentKind];
    if (of === "codex") {
      const text = `${before ?? ""}$matka ${word ?? ""}${after ?? ""}`;
      const outcome = adapter.normalize("UserPromptSubmit", {
        ...fixtures.codex["UserPromptSubmit"],
        session_id: session,
        prompt: text,
      });
      // Only the whole prompt counts. Trailing space is what terminals add.
      const expected = before === "" && known && (after ?? "").trim() === "";
      same(outcome.kind, expected ? "control" : "observation", text);
      if (outcome.kind === "control") same(outcome.action, word, "Action");
      return;
    }
    // Claude Code reports typed commands apart from prompts.
    const text = `${before ?? ""}/matka ${word ?? ""}${after ?? ""}`;
    const outcome = adapter.normalize("UserPromptSubmit", {
      ...fixtures.claude_code["UserPromptSubmit"],
      session_id: session,
      prompt: text,
    });
    check(outcome.kind !== "control", "A prompt became a command");
  },
  secret({ format, place, value, before, after }: Record<string, string>) {
    const plain = String(value);
    const hidden = format ? (formats[format]?.(plain) ?? "") : plain;
    const text = `${before ?? ""}${format ? hidden : (places[String(place)]?.(plain) ?? "")}${after ?? ""}`;
    const result = redact(text);
    check(
      !result.text.includes(hidden),
      "Not hidden: " + String(format ?? place),
    );
    check(result.hidden && result.text.includes("[hidden]"), "Not marked");
    same(redact(result.text).text, result.text, "Hiding twice");
    // What comes after is still visible, so nothing is approved unseen.
    if (after?.includes("&& ls"))
      check(result.text.endsWith(" && ls"), "Hid too much");
  },
  permission({ agent: of, tool, text, description }: Record<string, string>) {
    const field =
      {
        Edit: "file_path",
        Write: "file_path",
        Read: "file_path",
        WebFetch: "url",
      }[tool ?? ""] ?? "command";
    const payload = {
      ...fixtures.claude_code["PermissionRequest"],
      tool_name: tool,
      tool_input: { [field]: text, description },
    };
    const found = adapters[of as AgentKind].describe(
      "PermissionRequest",
      payload,
    );
    if (tool === "ExitPlanMode") {
      check(!found, "A plan was offered");
      return;
    }
    if (!found) return;
    const { request } = found;
    check(
      interventionRequestSchema.safeParse(request).success,
      "Invalid request",
    );
    if (request.kind !== "permission") throw new Error("Wrong kind");
    const approve = found.reply({ kind: "permission", action: "approve" });
    same(
      approve !== undefined,
      request.allowed.includes("approve"),
      "Approval",
    );
    check(
      found.reply({ kind: "permission", action: "deny" })?.includes('"deny"'),
      "Denial",
    );
    check(
      found.reply({ kind: "reply", text: "x" }) === undefined,
      "A foreign answer",
    );
    if (request.allowed.includes("approve")) {
      check(
        ["Bash", "Edit", "Write", "Read", "WebFetch", "apply_patch"].includes(
          tool ?? "",
        ),
        "Approval without detail",
      );
      check(request.detail !== undefined, "Approval without detail");
      if (!request.hidden && tool === "Bash" && !(text ?? "").includes("/"))
        same(request.detail, makeVisible(text ?? ""), "Shown text");
    }
    check(
      !/[\u202A-\u202E\u200B\u0007]/u.test(request.detail ?? ""),
      "Invisible text",
    );
    if (
      description &&
      description.length > 6 &&
      !(text ?? "").includes(description)
    )
      check(
        !JSON.stringify(request).includes(
          JSON.stringify(description).slice(1, -1),
        ),
        "The agent's own claim was shown",
      );
  },
  question({ questions, answers }: never) {
    const asked = questions as {
      text: string;
      options: string[];
      multi: boolean;
    }[];
    const given = answers as string[];
    const input = {
      questions: asked.map(({ text, options, multi }) => ({
        question: text,
        header: "H",
        multiSelect: multi,
        options: options.map((label) => ({ label, description: "" })),
      })),
    };
    const payload = {
      ...fixtures.claude_code["PermissionRequest"],
      tool_name: "AskUserQuestion",
      tool_input: input,
    };
    check(
      !adapters.codex.describe("PermissionRequest", payload),
      "Codex cannot do this",
    );
    const found = adapters.claude_code.describe("PermissionRequest", payload);
    if (!found) return;
    const output = found.reply({ kind: "question", answers: given });
    same(
      output !== undefined,
      given.length === asked.length,
      "Number of answers",
    );
    if (!output) return;
    const { decision } = (
      JSON.parse(output) as {
        hookSpecificOutput: {
          decision: {
            behavior: string;
            updatedInput: {
              questions: unknown;
              answers: Record<string, string>;
            };
          };
        };
      }
    ).hookSpecificOutput;
    same(decision.behavior, "allow", "Behavior");
    same(
      decision.updatedInput.questions,
      input.questions,
      "The question changed",
    );
    for (const [index, { text }] of asked.entries())
      same(
        decision.updatedInput.answers[text],
        given[index],
        "Answer " + String(index),
      );
  },
  "typed-text"({ text }: Record<string, string>) {
    const value = text ?? "";
    // Written without the product's expressions, so both must agree.
    const clean = [...value].every((character) => {
      const code = character.codePointAt(0) ?? 0;
      const control =
        (code < 32 && code !== 9 && code !== 10) || (code >= 127 && code < 160);
      return !control && !(code >= 0xd800 && code <= 0xdfff);
    });
    const usable = clean && value.trim() !== "";
    const own = /^[$/]matka(?![a-z0-9_])/iu.test(value.trimStart());
    same(
      interventionDecisionSchema.safeParse({ kind: "reply", text: value })
        .success,
      usable && !own,
      JSON.stringify(value),
    );
    same(
      interventionDecisionSchema.safeParse({
        kind: "question",
        answers: [value],
      }).success,
      usable,
      JSON.stringify(value),
    );
  },
  frames({ values, cuts }: never) {
    const all = values as object[];
    const bytes = Buffer.from(all.map(encodeFrame).join(""));
    const marks = [
      0,
      ...(cuts as number[])
        .map((cut) => cut % (bytes.length + 1))
        .sort((a, b) => a - b),
      bytes.length,
    ];
    const decoder = new FrameDecoder(64 * 1024);
    const found = marks
      .slice(1)
      .flatMap((end, index) => decoder.push(bytes.subarray(marks[index], end)));
    same(
      found.map((text) => JSON.parse(text) as unknown),
      all,
      "Frames",
    );
  },
  schema({ schema, field, change }: never) {
    const [target, instance] = valid[String(schema)] ?? [];
    if (!target || !instance) throw new Error("No schema");
    check(target.safeParse(instance).success, "The valid example is invalid");
    const { add, value, replace } = change as {
      add?: string;
      value?: Json;
      replace?: Json;
    };
    const names = Object.keys(instance);
    const name = add ?? names[Number(field) % names.length] ?? "";
    if (add !== undefined && Object.hasOwn(instance, add)) return;
    const changed = {
      ...instance,
      [name]: add === undefined ? (replace ?? null) : (value ?? null),
    };
    // A machine that connects while nothing waits has no questions to name.
    const isValid =
      schema === "sync" &&
      name === "ids" &&
      Array.isArray(replace) &&
      !replace.length;
    same(
      target.safeParse(changed).success,
      isValid,
      `Accepting ${String(schema)}.${name}`,
    );
  },
};

export const protocol: Family = {
  id: "protocol",
  title: "Hook payloads, redaction, questions, answers, frames and schemas",
  minimum: 2_500,
  environment:
    "Shipped adapters and schemas. Payloads derive from ones captured from the real agents.",
  database: false,
  open: () => ({
    scenarios: fc.oneof(
      hook,
      hook,
      command,
      secret,
      permission,
      answered,
      typed,
      frames,
      mutation,
    ),
    run: (scenario) => {
      const oracle = oracles[scenario.kind];
      if (!oracle) throw new Error("No oracle");
      oracle(scenario as unknown as never);
    },
    close: () => undefined,
  }),
};
