import { AppError } from "@matka/core";
import { models, type DatabaseExecutor, type MatkaDatabase } from "@matka/db";
import {
  DEVICE_ACTIVATE_PATH,
  formatUserCode,
  normalizeUserCode,
  type DecisionOutput,
  type LookupOutput,
  type PollResponse,
  type StartRequest,
  type StartResponse,
  type UnavailableStatus,
} from "@matka/protocol";
import { toDeviceView } from "./device.service.ts";
import {
  createDeviceCode,
  createDeviceToken,
  createUserCode,
  digestSecret,
  digestUserCode,
} from "./utils/device-secrets.ts";

export type DeviceAuthConfig = {
  webOrigin: string;
  pepper: Buffer;
  ttlSeconds: number;
  pollIntervalSeconds: number;
  tokenTtlDays: number;
};

const MAX_CODE_ATTEMPTS = 5;
const SLOW_DOWN_SECONDS = 5;
const SECONDS_PER_DAY = 86_400;
const outcome = {
  denied: "denied",
  expired: "expired",
  cancelled: "cancelled",
  consumed: "already_consumed",
} as const;

/** Pairs a machine with an account. See docs/device-authentication.md. */
export class DeviceAuthService {
  private readonly db: MatkaDatabase;
  private readonly config: DeviceAuthConfig;
  private readonly newUserCode: () => string;

  constructor(
    db: MatkaDatabase,
    config: DeviceAuthConfig,
    newUserCode = createUserCode,
  ) {
    this.db = db;
    this.config = config;
    this.newUserCode = newUserCode;
  }

  private digest(userCode: string) {
    const code = normalizeUserCode(userCode);
    return code && digestUserCode(code, this.config.pepper);
  }

  async start(input: StartRequest): Promise<StartResponse> {
    const { ttlSeconds, pollIntervalSeconds, webOrigin } = this.config;
    const deviceCode = createDeviceCode();
    for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
      const code = this.newUserCode();
      const userCodeDigest = digestUserCode(code, this.config.pepper);
      await models.expireStaleUserCode(this.db, userCodeDigest);
      const created = await models.insertAuthRequest(this.db, {
        ...input,
        userCodeDigest,
        deviceCodeDigest: digestSecret(deviceCode),
        ttlSeconds,
      });
      if (created)
        return {
          userCode: formatUserCode(code),
          deviceCode,
          verificationUri: new URL(DEVICE_ACTIVATE_PATH, webOrigin).href,
          expiresAt: created.expiresAt.toISOString(),
          expiresIn: ttlSeconds,
          interval: pollIntervalSeconds,
        };
    }
    throw new Error("Could not allocate a user code");
  }

  /** Explains why a code cannot be acted on. */
  private async unavailable(digest: string): Promise<UnavailableStatus> {
    const status = await models.findLatestStatusByUserCode(this.db, digest);
    if (!status) return "invalid";
    return status === "pending" || status === "expired"
      ? "expired"
      : "already_decided";
  }

  async lookup(userCode: string): Promise<LookupOutput> {
    const digest = this.digest(userCode);
    if (!digest) return { status: "invalid" };
    const row = await models.findPendingByUserCode(this.db, digest);
    if (!row) return { status: await this.unavailable(digest) };
    return {
      status: "pending",
      request: {
        requestId: row.id,
        machineName: row.machineName,
        os: row.os,
        cliVersion: row.cliVersion,
        machineIdSuffix: row.machineId.slice(-6),
        expiresAt: row.expiresAt.toISOString(),
      },
    };
  }

  /**
   * Only the first valid decision counts. Both the reviewed request ID and its
   * code are required, so a decision can never land on a different request that
   * later reused the code.
   */
  async decide(
    userId: string,
    input: { requestId: string; userCode: string },
    status: "approved" | "denied",
  ): Promise<DecisionOutput> {
    const userCodeDigest = this.digest(input.userCode);
    if (!userCodeDigest) return { status: "invalid" };
    const decided = await models.decidePendingRequest(this.db, {
      requestId: input.requestId,
      userCodeDigest,
      userId,
      status,
    });
    return decided
      ? { status, machineName: decided.machineName }
      : { status: await this.unavailable(userCodeDigest) };
  }

  /** The returned plaintext token exists only after the transaction commits. */
  poll(deviceCode: string): Promise<PollResponse> {
    return this.db.transaction(async (tx) => {
      const request = await models.lockByDeviceCode(
        tx,
        digestSecret(deviceCode),
      );
      // Unknown codes look the same to clients as malformed ones.
      if (!request) throw new AppError("VALIDATION_ERROR");
      const { status, approvedByUserId: userId } = request;
      if (status !== "pending" && status !== "approved")
        return { status: outcome[status] };
      if (await models.expireIfOverdue(tx, request.id))
        return { status: "expired" };

      const interval = this.config.pollIntervalSeconds;
      if (!(await models.acceptPoll(tx, request.id, interval)))
        return { status: "slow_down", interval: interval + SLOW_DOWN_SECONDS };
      if (status === "pending" || !userId)
        return { status: "pending", interval };
      return this.redeem(tx, {
        requestId: request.id,
        userId,
        machineId: request.machineId,
        name: request.machineName,
        os: request.os,
        cliVersion: request.cliVersion,
      });
    });
  }

  /** Runs inside the poll transaction, which already holds the request lock. */
  private async redeem(
    tx: DatabaseExecutor,
    {
      requestId,
      ...machine
    }: { requestId: string } & Parameters<typeof models.upsertPairedDevice>[1],
  ): Promise<PollResponse> {
    const device = await models.upsertPairedDevice(tx, machine);
    await models.revokeDeviceCredentials(tx, device.id);
    // Sharing was agreed to under the old credential and does not carry over.
    await models.endDeviceTracking(tx, device.id, "paired_again");
    const token = createDeviceToken();
    const { expiresAt } = await models.insertCredential(tx, {
      deviceId: device.id,
      tokenDigest: digestSecret(token),
      ttlSeconds: this.config.tokenTtlDays * SECONDS_PER_DAY,
    });
    await models.markRequestConsumed(tx, requestId, device.id);
    return {
      status: "success",
      token,
      tokenExpiresAt: expiresAt.toISOString(),
      device: toDeviceView(device),
    };
  }
}
