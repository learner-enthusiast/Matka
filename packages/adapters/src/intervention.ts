import {
  interventionRequestSchema,
  MAX_DETAIL_LENGTH,
  type InterventionDecision,
  type InterventionRequest,
  type ToolCategory,
} from "@matka/protocol";
import { z } from "zod";
import { makeVisible, redact } from "./redact.ts";

/** A question that a hook can answer, and how to say the answer. */
export type Interaction = {
  request: InterventionRequest;
  /** What the hook prints. Undefined when the answer does not fit. */
  reply: (decision: InterventionDecision) => string | undefined;
};
export type DescribeOptions = {
  /** The person's home directory, which is shortened to `~`. */
  home?: string | undefined;
};

const payloadSchema = z.looseObject({
  hook_event_name: z.literal("PermissionRequest"),
  tool_name: z.string().min(1),
  tool_input: z.looseObject({}),
  cwd: z.string().optional(),
  agent_id: z.string().optional(),
});
type Payload = z.infer<typeof payloadSchema>;

const decision = (body: object) =>
  JSON.stringify({
    hookSpecificOutput: { hookEventName: "PermissionRequest", decision: body },
  });
const DENIED = "Denied by the user in the Matka dashboard.";

const askSchema = z.looseObject({
  questions: z
    .array(
      z.looseObject({
        question: z.string().min(1),
        header: z.string().optional(),
        multiSelect: z.boolean().optional(),
        options: z
          .array(
            z.looseObject({
              label: z.string().min(1),
              description: z.string().optional(),
            }),
          )
          .default([]),
      }),
    )
    .min(1),
});

const clean = (text: string) => makeVisible(redact(text).text);

/** Claude Code's own question to the person. */
function describeQuestion({ tool_input: input }: Payload) {
  const parsed = askSchema.safeParse(input);
  if (!parsed.success) return undefined;
  const { questions } = parsed.data;
  const texts = questions.map(({ question }) => question);
  // Answers are matched by text, so equal questions cannot be told apart.
  if (new Set(texts).size !== texts.length) return undefined;
  const request = interventionRequestSchema.safeParse({
    kind: "question",
    questions: questions.map((item) => ({
      text: clean(item.question),
      ...(item.header ? { header: clean(item.header) } : {}),
      options: item.options.map(({ label, description }) => ({
        label: clean(label),
        ...(description ? { description: clean(description) } : {}),
      })),
      multiple: item.multiSelect ?? false,
    })),
  });
  if (!request.success) return undefined;
  return {
    request: request.data,
    reply: (answer: InterventionDecision) => {
      if (
        answer.kind !== "question" ||
        answer.answers.length !== questions.length
      )
        return undefined;
      const answers = Object.fromEntries(
        texts.map((text, index) => [text, answer.answers[index] ?? ""]),
      );
      return decision({
        behavior: "allow",
        updatedInput: { ...input, answers },
      });
    },
  };
}

/** Files that a Codex patch touches. Undefined when it cannot be read. */
function patchedFiles(patch: string): string[] | undefined {
  const files = [
    ...patch.matchAll(
      /^\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+)$/gmu,
    ),
  ].flatMap(([line]) => (line ? [line.slice(4)] : []));
  return files.length ? files : undefined;
}

type Shown = { category: ToolCategory; detail?: string | undefined };
const field = (input: Record<string, unknown>, name: string) => {
  const value = input[name];
  return typeof value === "string" && value ? value : undefined;
};
/** `detail` is set only for tools whose effect it describes well enough. */
function show({ tool_name: tool, tool_input: input }: Payload): Shown {
  switch (tool) {
    case "Bash":
      return { category: "shell", detail: field(input, "command") };
    case "apply_patch":
      return {
        category: "edit",
        detail: patchedFiles(field(input, "command") ?? "")?.join("\n"),
      };
    case "Edit":
    case "MultiEdit":
    case "Write":
      return { category: "edit", detail: field(input, "file_path") };
    case "NotebookEdit":
      return { category: "edit", detail: field(input, "notebook_path") };
    case "Read":
      return { category: "read", detail: field(input, "file_path") };
    case "WebFetch":
      return { category: "web", detail: field(input, "url") };
    default:
      return { category: tool.startsWith("mcp__") ? "mcp" : "other" };
  }
}

/** Shorter, and says less about the machine. Whole path segments only. */
function shorten(text: string, cwd?: string, home?: string) {
  let result = text;
  for (const [path, short] of [
    [cwd, "."],
    [home, "~"],
  ] as const)
    if (path && path.length > 1)
      result = result.replace(
        new RegExp(
          String.raw`(?<![\w./~-])${path.replace(/[\\^$.*+?()[\]{}|]/gu, String.raw`\$&`)}(?=/|$|[\s'";:|&)])`,
          "gu",
        ),
        short,
      );
  return result;
}

function describePermission(payload: Payload, { home }: DescribeOptions) {
  const { category, detail } = show(payload);
  const short =
    detail === undefined ? undefined : shorten(detail, payload.cwd, home);
  const { text, hidden } = redact(short ?? "");
  const shown = makeVisible(text);
  // Nobody should approve something of which they saw only a part.
  const complete = shown !== "" && shown.length <= MAX_DETAIL_LENGTH;
  const request = interventionRequestSchema.safeParse({
    kind: "permission",
    category,
    ...(shown
      ? {
          detail: complete
            ? shown
            : Array.from(shown)
                .slice(0, MAX_DETAIL_LENGTH / 2)
                .join(""),
        }
      : {}),
    ...(hidden ? { hidden } : {}),
    ...(payload.agent_id ? { subagent: true } : {}),
    allowed: complete ? ["approve", "deny"] : ["deny"],
  });
  if (!request.success) return undefined;
  return {
    request: request.data,
    reply: (answer: InterventionDecision) => {
      if (answer.kind !== "permission") return undefined;
      if (answer.action === "deny")
        return decision({ behavior: "deny", message: DENIED });
      return complete ? decision({ behavior: "allow" }) : undefined;
    },
  };
}

/** Both agents use the same names here. Verified by the lab for each. */
export function createDescriber(options: { questions: boolean }) {
  return (
    event: string,
    payload: unknown,
    details: DescribeOptions = {},
  ): Interaction | undefined => {
    const parsed = payloadSchema.safeParse(payload);
    if (event !== "PermissionRequest" || !parsed.success) return undefined;
    if (parsed.data.tool_name === "AskUserQuestion")
      return options.questions ? describeQuestion(parsed.data) : undefined;
    // A plan needs to be read in full, in the agent.
    if (parsed.data.tool_name === "ExitPlanMode") return undefined;
    return describePermission(parsed.data, details);
  };
}

/** The same for an agent that Matka hosts, which has no hook for it. */
export const describeTool = (
  tool: { name: string; input: Record<string, unknown>; cwd: string },
  details: DescribeOptions = {},
): InterventionRequest | undefined =>
  describePermission(
    {
      hook_event_name: "PermissionRequest",
      ...{ tool_name: tool.name, tool_input: tool.input, cwd: tool.cwd },
    },
    details,
  )?.request;

const toolSchema = z.looseObject({
  tool_name: z.string(),
  tool_input: z.unknown(),
  agent_id: z.string().optional(),
});
/**
 * Text that is equal for a permission request and the tool it was about. The
 * hook only passes on a digest of it.
 */
export function toolIdentity(payload: unknown): string | undefined {
  const parsed = toolSchema.safeParse(payload);
  if (!parsed.success) return undefined;
  const {
    tool_name: tool,
    tool_input: input,
    agent_id: subagent,
  } = parsed.data;
  const questions =
    tool === "AskUserQuestion" ? askSchema.safeParse(input).data : undefined;
  return JSON.stringify([
    subagent ?? "",
    tool,
    // The answers are added to the input before the tool is reported.
    questions ? questions.questions.map(({ question }) => question) : input,
  ]);
}
