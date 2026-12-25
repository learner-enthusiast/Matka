import type { MatkaDatabase } from "@matka/db";
import {
  AuthService,
  DeviceAuthService,
  DeviceService,
  IngestionService,
  RateLimiter,
  type DeviceAuthConfig,
  type HumanVerifier,
} from "@matka/services/auth";

export interface AuthRuntime {
  webOrigins: readonly string[];
  auth: AuthService;
  deviceAuth: DeviceAuthService;
  devices: DeviceService;
  ingestion: IngestionService;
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
  return {
    webOrigins,
    auth: new AuthService(db, verifier),
    deviceAuth: new DeviceAuthService(db, device),
    devices: new DeviceService(db),
    ingestion: new IngestionService(db),
    allowCodeAttempt: (userId) => codeAttempts.attempt(userId) === 0,
  };
}
