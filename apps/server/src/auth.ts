import type { MatkaDatabase } from "@matka/db";
import {
  AuthService,
  BatchService,
  DeviceAuthService,
  DeviceService,
  IngestionService,
  InterventionService,
  LaunchService,
  LiveTickets,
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
import {
  BatchIngress,
  directStore,
  type BatchStore,
} from "./realtime/batch-ingress.ts";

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
  launches: LaunchService;
  /** What machines send over their connection. */
  batches: BatchIngress;
  /** Absent when this server offers no MCP. */
  mcp?: { service: McpService; resource: string; issuer: string };
  /** Connects commits with open streams and sockets of this process. */
  signals: Signals;
  /** Let signed-in pages open their connection. */
  tickets: LiveTickets;
  allowCodeAttempt(userId: string): boolean;
}

/** The verifier is a parameter: only code that builds an app can replace it. */
export function createAuthRuntime(options: {
  db: MatkaDatabase;
  verifier: HumanVerifier;
  webOrigins: readonly string[];
  device: DeviceAuthConfig;
  mcp?: McpOptions | undefined;
  /** Without a queue, this process stores batches itself. */
  queue?: BatchStore | undefined;
}): AuthRuntime {
  const { db, verifier, webOrigins, device, mcp, queue } = options;
  const codeAttempts = new RateLimiter(20, 60_000);
  const signals = new Signals();
  const devices = new DeviceService(db, signals, device.tokenTtlDays);
  const sessions = new SessionService(db, signals);
  const interventions = new InterventionService(db, signals);
  const launches = new LaunchService(db, signals);
  const messages = new MessageService(db, signals);
  const terminal = new TerminalService(db, signals);
  const batches = new BatchService(db, signals);
  return {
    webOrigins,
    signals,
    tickets: new LiveTickets(),
    auth: new AuthService(db, verifier),
    deviceAuth: new DeviceAuthService(db, device),
    devices,
    ingestion: new IngestionService(db, signals),
    ...{ sessions, interventions, messages, launches },
    batches: new BatchIngress({
      ...{ batches, producer: queue ?? directStore(batches) },
    }),
    terminal,
    connections: new McpConnectionService(db, mcp),
    ...(mcp
      ? {
          mcp: {
            ...{ resource: mcp.resource, issuer: mcp.issuer },
            service: new McpService(db, {
              ...{ devices, sessions, interventions, messages, terminal },
              launches,
            }),
          },
        }
      : {}),
    allowCodeAttempt: (userId) => codeAttempts.attempt(userId) === 0,
  };
}
