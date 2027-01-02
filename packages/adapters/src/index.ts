import type { AgentKind } from "@matka/protocol";
import type { Adapter } from "./adapter.ts";
import { antigravity } from "./antigravity.ts";
import { claudeCode } from "./claude-code.ts";
import { codex } from "./codex.ts";
import { copilot } from "./copilot.ts";
import { cursor } from "./cursor.ts";
import { gemini } from "./gemini.ts";
import { grok } from "./grok.ts";

export type {
  Adapter,
  Capabilities,
  HookFile,
  HookRegistration,
  Launch,
  Outcome,
  Program,
  StateCommand,
} from "./adapter.ts";
export { isRunByOther, renaming, shellLine } from "./adapter.ts";
export { settingArguments, type Model, type ModelList } from "./models.ts";
export const adapters: Record<AgentKind, Adapter> = {
  claude_code: claudeCode,
  ...{ codex, grok, cursor, copilot, antigravity, gemini },
};
export {
  describeTool,
  toolIdentity,
  type Interaction,
} from "./intervention.ts";
export { HIDDEN, makeVisible, redact } from "./redact.ts";
export { TerminalSanitizer } from "./terminal.ts";
