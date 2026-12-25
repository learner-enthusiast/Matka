import { createHmac } from "node:crypto";
import { z } from "zod";
import { reportable, schemaFor, type Agent } from "./events.ts";

export const MAX_INPUT_BYTES = 1024 * 1024;
const MAX_FIELDS = 64;

export type Rejection =
  | "timeout"
  | "too_large"
  | "malformed_json"
  | "not_an_object"
  | "unknown_event"
  | "event_mismatch"
  | "missing_session"
  | "unexpected_shape";

export type Report = {
  at: string;
  agent: Agent;
  /** The event this hook was registered for. */
  event: string;
} & (
  | { rejected: Rejection }
  | {
      /** Keyed hashes. They match only within one test and reveal no ID. */
      session: string;
      turn?: string;
      subagent?: string;
      transcriptPath: "present" | "null" | "absent";
      values: Record<string, string | boolean>;
      fields: Record<string, string>;
      /** Fields whose names were unusual enough to be left out. */
      otherFields: number;
    }
);

type Expected = { agent: Agent; event: string; key: Buffer; now?: Date };

const typeOf = (value: unknown) =>
  value === null ? "null" : Array.isArray(value) ? "array" : typeof value;

const identity = z.object({
  session_id: z.string(),
  turn_id: z.string().optional(),
  prompt_id: z.string().optional(),
  agent_id: z.string().optional(),
  transcript_path: z.string().nullish(),
});

/** Turns one hook payload into a report that holds none of its content. */
export function inspect(input: string, expected: Expected): Report {
  const { agent, event, key, now = new Date() } = expected;
  const base = { at: now.toISOString(), agent, event };
  const reject = (rejected: Rejection): Report => ({ ...base, rejected });

  if (Buffer.byteLength(input) > MAX_INPUT_BYTES) return reject("too_large");
  const schema = schemaFor(agent, event);
  if (!schema) return reject("unknown_event");
  let json: unknown;
  try {
    json = JSON.parse(input);
  } catch {
    return reject("malformed_json");
  }
  const object = z.record(z.string(), z.unknown()).safeParse(json);
  if (!object.success) return reject("not_an_object");
  const payload = object.data;
  if (payload["hook_event_name"] !== event)
    return reject(
      schemaFor(agent, String(payload["hook_event_name"]))
        ? "event_mismatch"
        : "unknown_event",
    );
  if (typeof payload["session_id"] !== "string" || !payload["session_id"])
    return reject("missing_session");
  const ids = identity.safeParse(payload);
  if (!schema.safeParse(payload).success || !ids.success)
    return reject("unexpected_shape");

  const pseudonym = (kind: string, value: string) =>
    createHmac("sha256", key)
      .update(JSON.stringify([agent, kind, value]))
      .digest("hex")
      .slice(0, 16);
  const { session_id, turn_id, prompt_id, agent_id, transcript_path } =
    ids.data;
  const turn = turn_id ?? prompt_id;
  const names = Object.keys(payload);
  const safeNames = names
    .filter((name) => /^[a-z][a-z_]{0,39}$/u.test(name))
    .slice(0, MAX_FIELDS);
  const values: Record<string, string | boolean> = {};
  for (const [name, allowed] of Object.entries(reportable)) {
    const value = payload[name];
    if (typeof value === "string" && allowed.includes(value))
      values[name] = value;
  }
  if (typeof payload["stop_hook_active"] === "boolean")
    values["stop_hook_active"] = payload["stop_hook_active"];
  return {
    ...base,
    session: pseudonym("session", session_id),
    ...(turn ? { turn: pseudonym("turn", turn) } : {}),
    ...(agent_id ? { subagent: pseudonym("agent", agent_id) } : {}),
    transcriptPath:
      transcript_path === undefined
        ? "absent"
        : transcript_path === null
          ? "null"
          : "present",
    values,
    fields: Object.fromEntries(
      safeNames.map((name) => [name, typeOf(payload[name])]),
    ),
    otherFields: names.length - safeNames.length,
  };
}
