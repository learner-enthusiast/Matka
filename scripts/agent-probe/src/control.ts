import type { Agent } from "./events.ts";

export type Control = "start" | "stop" | "status";

const commands: Record<Agent, RegExp> = {
  claude_code: /^\/matka (start|stop|status)$/u,
  codex: /^\$matka (start|stop|status)$/u,
};

/**
 * Recognizes a control command only when it is the entire prompt. Text around
 * it, another agent's spelling, extra arguments and paste markers all make it
 * an ordinary prompt, so quoted or pasted discussion never changes tracking.
 */
export function parseControl(
  agent: Agent,
  prompt: string,
): Control | undefined {
  const match = commands[agent].exec(prompt.replace(/[ \t\r\n]+$/u, ""))?.[1];
  return match === "start" || match === "stop" || match === "status"
    ? match
    : undefined;
}
