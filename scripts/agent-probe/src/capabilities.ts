import { z } from "zod";

/**
 * What is known about each agent, and how. Only `native` may be offered to
 * people: it was seen with the real agent, in the evidence that is named.
 */
export const capabilities = [
  ...["start.manual", "start.attached", "start.detached"],
  ...["resume.manual", "resume.attached", "resume.detached"],
  ...["hooks", "subagents", "tool.failure"],
  ...["answer.permission", "answer.question", "answer.reply", "answer.prompt"],
  ...["output", "history.import"],
  ...["start.remote", "resume.remote", "model.remote", "effort.remote"],
  ...["command.compact", "command.review", "command.side"],
] as const;

const note = z.string().min(1);
const evidence = z
  .string()
  .regex(/^fixtures\/[\w/-]+\.json(?:#\w+)?$/u)
  .describe("A file of this package, and an experiment in it");
const known = z.discriminatedUnion("state", [
  z.strictObject({
    state: z.literal("native"),
    evidence,
    note: note.optional(),
  }),
  /** The real agent did a part of it. Not enough to offer it. */
  z.strictObject({ state: z.literal("seen"), evidence, note }),
  z.strictObject({ state: z.literal("documented"), note }),
  z.strictObject({ state: z.literal("unsupported"), note }),
  z.strictObject({ state: z.literal("unknown"), note: note.optional() }),
]);

export const recordSchema = z.strictObject({
  platform: z.string(),
  checked: z.iso.date(),
  agents: z.record(
    z.string(),
    z.strictObject({
      program: z.string(),
      version: z.string().nullable(),
      /** Why nothing more could be tried here. */
      blocked: note.optional(),
      can: z.record(z.enum(capabilities), known),
    }),
  ),
});
export type CapabilityRecord = z.infer<typeof recordSchema>;
