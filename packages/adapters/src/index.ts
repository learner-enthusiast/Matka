import type { AgentKind } from "@matka/protocol";
import type { Adapter } from "./adapter.ts";
import { claudeCode } from "./claude-code.ts";
import { codex } from "./codex.ts";

export type {
  Adapter,
  Capabilities,
  HookRegistration,
  Outcome,
} from "./adapter.ts";
export const adapters: Record<AgentKind, Adapter> = {
  claude_code: claudeCode,
  codex,
};
export { toolIdentity, type Interaction } from "./intervention.ts";
export { HIDDEN, makeVisible, redact } from "./redact.ts";
export { TerminalSanitizer } from "./terminal.ts";
