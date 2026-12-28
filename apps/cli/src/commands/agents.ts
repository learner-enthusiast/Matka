import { adapters } from "@matka/adapters";
import type { AgentKind } from "@matka/protocol";

/** The agents by the word that people type for them. */
export const agents: Readonly<Record<string, AgentKind>> = Object.fromEntries(
  Object.values(adapters).map(({ agent, launch }) => [launch.word, agent]),
);
export const agentWords = Object.keys(agents).join("|");
