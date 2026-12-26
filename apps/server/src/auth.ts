import type { MatkaDatabase } from "@matka/db";
import {
  AuthService,
  DeviceAuthService,
  DeviceService,
  IngestionService,
  InterventionService,
  McpConnectionService,
  McpService,
  MessageService,
  RateLimiter,
  SessionService,
  Signals,
  TerminalService,
  type DeviceAuthConfig,
  type HumanVerifier,
  type McpOptions,
} from "@matka/services/auth";

export interface AuthRuntime {
  webOrigins: readonly string[];
  auth: AuthService;
  deviceAuth: DeviceAuthService;
  devices: DeviceService;
  ingestion: IngestionService;
  sessions: SessionService;
  terminal: TerminalService;
  interventions: InterventionService;
  connections: McpConnectionService;
  messages: MessageService;
  /** Absent when this server offers no MCP. */
  mcp?: { service: McpService; resource: string; issuer: string };
  /** Connects commits with open streams and sockets of this process. */
  signals: Signals;
  allowCodeAttempt(userId: string): boolean;
}

/** The verifier is a parameter: only code that builds an app can replace it. */
export function createAuthRuntime(options: {
  db: MatkaDatabase;
  verifier: HumanVerifier;
  webOrigins: readonly string[];
  device: DeviceAuthConfig;
  mcp?: McpOptions | undefined;
}): AuthRuntime {
  const { db, verifier, webOrigins, device, mcp } = options;
  const codeAttempts = new RateLimiter(20, 60_000);
  const signals = new Signals();
  const devices = new DeviceService(db, signals);
  const sessions = new SessionService(db);
  const interventions = new InterventionService(db, signals);
  const messages = new MessageService(db, signals);
  return {
    webOrigins,
    signals,
    auth: new AuthService(db, verifier),
    deviceAuth: new DeviceAuthService(db, device),
    devices,
    ingestion: new IngestionService(db, signals),
    ...{ sessions, interventions, messages },
    terminal: new TerminalService(db),
    connections: new McpConnectionService(db, mcp),
    ...(mcp
      ? {
          mcp: {
            ...{ resource: mcp.resource, issuer: mcp.issuer },
            service: new McpService(db, {
              ...{ devices, sessions, interventions, messages },
            }),
          },
        }
      : {}),
    allowCodeAttempt: (userId) => codeAttempts.attempt(userId) === 0,
  };
}
