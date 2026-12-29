import { z } from "zod";
import { subagentKindSchema, type SessionAgent } from "./local.ts";
import { toolCategorySchema } from "./tools.ts";

/**
 * Agents that a session's own agent started. Matka only watches them. What it
 * says about them comes from their agent's hooks, and what those do not say is
 * unknown, never guessed. See docs/subagents.md.
 */
export const MAX_SUBAGENTS = 200;
/** Events that are read for it, newest first. */
export const MAX_SUBAGENT_EVENTS = 5_000;

/**
 * What the live lab proved for each agent.
 * `nested`: each one, and which agent started it.
 * `direct`: only those that the session itself started.
 * `flat`: each one, but not which of them started another.
 * `none`: nothing, so an empty list would say nothing either.
 */
export const subagentCoverageSchema = z.enum([
  ...["nested", "direct", "flat", "none"],
] as const);
export type SubagentCoverage = z.infer<typeof subagentCoverageSchema>;
export const subagentSupport: Record<SessionAgent, SubagentCoverage> = {
  ...{ claude_code: "nested", codex: "flat", copilot: "direct" },
  ...{ grok: "none", cursor: "none", antigravity: "none", gemini: "none" },
};

const time = z.iso.datetime();
export const subagentSchema = z.object({
  /** The agent's own ID. It means something only within this session. */
  id: z.string(),
  kind: subagentKindSchema.nullable(),
  /** `root` is the session itself, null when its agent does not say. */
  parent: z.union([z.object({ id: z.string() }), z.literal("root")]).nullable(),
  /**
   * `finished` says that it stopped, not that it did what it should.
   * `unknown`: its end was never reported, but it need not run any more.
   */
  state: z.enum(["working", "finished", "unknown"]),
  /** Null when Matka began to follow the session only later. */
  startedAt: time.nullable(),
  finishedAt: time.nullable(),
  lastEventAt: time,
  /** How often it was started. An agent can go on with an earlier one. */
  starts: z.int().nonnegative(),
  /** Tools that it used, by kind. */
  tools: z.array(
    z.object({ category: toolCategorySchema, count: z.int().positive() }),
  ),
});
export type Subagent = z.infer<typeof subagentSchema>;
export const subagentListSchema = z.object({
  coverage: subagentCoverageSchema,
  /** In the order in which they were seen first. */
  items: z.array(subagentSchema).max(MAX_SUBAGENTS),
  /**
   * The agent's own helpers, for example for a side question. They belong to
   * no task, and only their end is reported.
   */
  helpers: z.int().nonnegative(),
  /** Ended without a known start, so it can be a helper or a subagent. */
  unclear: z.int().nonnegative(),
  /** There were more than fit here. */
  more: z.boolean(),
});
export type SubagentList = z.infer<typeof subagentListSchema>;
