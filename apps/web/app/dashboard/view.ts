import { sessionAgentSchema } from "@matka/protocol";
import { rangeKeys, type Range } from "@matka/client";

export type View = { range: Range; agent: string; machine: string };

/** The view lives in the address, so it can be linked and reloaded. */
export function readView({
  range,
  agent,
  machine,
}: Record<string, string | string[] | undefined>): View {
  return {
    range: rangeKeys.find((key) => key === range) ?? "week",
    agent: sessionAgentSchema.safeParse(agent).data ?? "",
    machine:
      typeof machine === "string" && /^[0-9a-z-]{1,40}$/u.test(machine)
        ? machine
        : "",
  };
}
