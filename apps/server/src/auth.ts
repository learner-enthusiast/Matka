import type { MatkaDatabase } from "@matka/db";
import {
  AuthService,
  DeviceAuthService,
  DeviceService,
  IngestionService,
  InterventionService,
  RateLimiter,
  SessionService,
  Signals,
  type DeviceAuthConfig,
  type HumanVerifier,
} from "@matka/services/auth";

export interface AuthRuntime {
  webOrigins: readonly string[];
  auth: AuthService;
  deviceAuth: DeviceAuthService;
  devices: DeviceService;
  ingestion: IngestionService;
  sessions: SessionService;
  interventions: InterventionService;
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
}): AuthRuntime {
  const { db, verifier, webOrigins, device } = options;
  const codeAttempts = new RateLimiter(20, 60_000);
  const signals = new Signals();
  return {
    webOrigins,
    signals,
    auth: new AuthService(db, verifier),
    deviceAuth: new DeviceAuthService(db, device),
    devices: new DeviceService(db, signals),
    ingestion: new IngestionService(db, signals),
    sessions: new SessionService(db),
    interventions: new InterventionService(db, signals),
    allowCodeAttempt: (userId) => codeAttempts.attempt(userId) === 0,
  };
}
