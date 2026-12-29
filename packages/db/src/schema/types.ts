/** Redacted agent version map reported by the device CLI. */
export type AgentVersions = Partial<Record<"claude_code" | "codex", string>>;

/** External event envelope; validated at API boundaries before insert. */
export type EventPayload = {
  kind: string;
  data: Record<string, unknown>;
};

/** Transcript content after redaction; structure varies by entry type. */
export type TranscriptContent = {
  blocks: Array<{
    type: string;
    text?: string;
    data?: Record<string, unknown>;
  }>;
};

/** Pending input request body (redacted operation + options). */
export type PendingInputRequest = {
  operation: string;
  options?: string[];
  context?: Record<string, unknown>;
};

/** Structured answer/decision for a pending input. */
export type PendingInputAnswer = {
  decision: string;
  rationale?: string;
  metadata?: Record<string, unknown>;
};

/** What a machine is asked to do. The protocol package has its exact form. */
export type DeviceCommandRequest = { type: string } & Record<string, unknown>;

/** Bounded audit metadata. */
export type AuditMetadata = Record<string, unknown>;
