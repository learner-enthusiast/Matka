import type {
  DeviceAuthService,
  DeviceService,
  InterventionService,
  LaunchService,
  McpConnectionService,
  MessageService,
  Principal,
  SessionService,
  TerminalService,
} from "@matka/services/auth";

export interface HumanServices {
  deviceAuth: Pick<DeviceAuthService, "lookup" | "decide">;
  devices: Pick<DeviceService, "list" | "revoke">;
  sessions: Pick<
    SessionService,
    "list" | "get" | "events" | "activity" | "subagents"
  >;
  terminal: Pick<
    TerminalService,
    "read" | "settings" | "setSettings" | "remove"
  >;
  interventions: Pick<InterventionService, "list" | "get" | "decide" | "audit">;
  connections: Pick<
    McpConnectionService,
    "list" | "create" | "update" | "revoke" | "audit"
  >;
  messages: Pick<MessageService, "list" | "consent" | "setConsent">;
  launches: Pick<
    LaunchService,
    "targets" | "controls" | "list" | "get" | "request" | "cancel"
  >;
  /** False once this user has tried too many human codes. */
  allowCodeAttempt(userId: string): boolean;
}

export interface TrpcContext {
  /** The ID the HTTP layer assigned, for correlating logs. */
  requestId: string;
  /** Runs only for protected procedures, so public ones never touch auth. */
  authenticate: () => Promise<Principal>;
  /** Absent when authentication is not configured. */
  services?: HumanServices;
}
