import { z } from "zod";

// No vowels, no 0/O, 1/I/L: codes stay unambiguous and never spell words.
export const USER_CODE_ALPHABET = "BCDFGHJKMNPQRSTVWXYZ23456789";
export const USER_CODE_LENGTH = 8;
export const DEVICE_ACTIVATE_PATH = "/device/activate";
export const DEVICES_PATH = "/devices";
export const paths = {
  start: "/v1/device-auth/start",
  poll: "/v1/device-auth/poll",
  me: "/v1/device/me",
  logout: "/v1/device/logout",
  renew: "/v1/device/renew",
  events: "/v1/events",
  endRun: "/v1/runs/end",
  remote: "/v1/device/remote",
  socket: "/v1/device/socket",
  interventions: "/v1/interventions",
  report: "/v1/interventions/report",
  stream: "/v1/stream",
  live: "/v1/live",
  liveTicket: "/v1/live/ticket",
  messages: "/v1/messages/receive",
} as const;

const codePattern = new RegExp(
  `^[${USER_CODE_ALPHABET}]{${String(USER_CODE_LENGTH)}}$`,
);

/** Canonical form used for hashing, or undefined when it cannot be a code. */
export function normalizeUserCode(input: string): string | undefined {
  if (input.length > 64) return undefined;
  const code = input.toUpperCase().replace(/[\s-]/gu, "");
  return codePattern.test(code) ? code : undefined;
}
export function formatUserCode(code: string): string {
  return code.slice(0, 4) + "-" + code.slice(4);
}

// \p{C} excludes control, bidirectional override and unassigned characters, so
// a machine label cannot disguise itself on the approval page or in a terminal.
const label = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^\P{C}+$/u, "Unsupported characters");

export const deviceCodeSchema = z
  .string()
  .regex(/^matka_dc_[A-Za-z0-9_-]{43}$/u);
export const deviceTokenSchema = z
  .string()
  .regex(/^matka_dev_[A-Za-z0-9_-]{43}$/u);

export const startRequestSchema = z.strictObject({
  machineId: z.uuid(),
  machineName: label(100),
  os: label(32),
  cliVersion: label(32),
});
export type StartRequest = z.infer<typeof startRequestSchema>;

export const startResponseSchema = z.object({
  userCode: z
    .string()
    .refine((code) => normalizeUserCode(code) !== undefined)
    .transform((code) => formatUserCode(normalizeUserCode(code) ?? "")),
  deviceCode: deviceCodeSchema,
  verificationUri: z.url().max(512),
  expiresAt: z.iso.datetime(),
  expiresIn: z.int().min(1).max(3600),
  interval: z.int().min(1).max(60),
});
export type StartResponse = z.infer<typeof startResponseSchema>;

export const pollRequestSchema = z.strictObject({
  deviceCode: deviceCodeSchema,
});

export const deviceViewSchema = z.object({
  id: z.uuid(),
  machineId: z.uuid(),
  name: label(100),
  os: label(32),
  cliVersion: label(32),
  lastSeenAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  revokedAt: z.iso.datetime().nullable(),
});
export type DeviceView = z.infer<typeof deviceViewSchema>;

export const pollResponseSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("pending"), interval: z.int().min(1).max(60) }),
  z.object({
    status: z.literal("slow_down"),
    interval: z.int().min(1).max(60),
  }),
  z.object({ status: z.literal("denied") }),
  z.object({ status: z.literal("expired") }),
  z.object({ status: z.literal("cancelled") }),
  z.object({ status: z.literal("already_consumed") }),
  z.object({
    status: z.literal("success"),
    token: deviceTokenSchema,
    tokenExpiresAt: z.iso.datetime(),
    device: deviceViewSchema,
  }),
]);
export type PollResponse = z.infer<typeof pollResponseSchema>;

/** HTTP status that accompanies each poll outcome. */
export const pollHttpStatus = {
  success: 200,
  pending: 202,
  denied: 403,
  already_consumed: 409,
  cancelled: 410,
  expired: 410,
  slow_down: 429,
} as const satisfies Record<PollResponse["status"], number>;

export const deviceMeResponseSchema = z.object({
  device: deviceViewSchema,
  credentialExpiresAt: z.iso.datetime(),
});
export type DeviceMeResponse = z.infer<typeof deviceMeResponseSchema>;
export const logoutResponseSchema = z.object({ status: z.literal("revoked") });

/** The machine makes its next credential and shows only its digest. */
export const renewRequestSchema = z.strictObject({
  digest: z.string().regex(/^[\da-f]{64}$/u),
});
export type RenewRequest = z.infer<typeof renewRequestSchema>;
export const renewResponseSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("renewed"), expiresAt: z.iso.datetime() }),
  /** Most of the current one's time is still left. */
  z.object({ status: z.literal("early") }),
]);
export type RenewResponse = z.infer<typeof renewResponseSchema>;

export const apiErrorSchema = z.object({
  error: z.enum([
    "invalid_request",
    "unauthorized",
    "rate_limited",
    "payload_too_large",
    "auth_unavailable",
    "unavailable",
    "internal",
  ]),
});
export type ApiErrorCode = z.infer<typeof apiErrorSchema>["error"];

// Browser (tRPC) contracts. Expected outcomes are values, not exceptions.
export const lookupInputSchema = z.strictObject({
  userCode: z.string().max(64),
});
export const decisionInputSchema = z.strictObject({
  requestId: z.uuid(),
  userCode: z.string().max(64),
});
export const unavailableStatusSchema = z.enum([
  "invalid",
  "expired",
  "already_decided",
]);
export type UnavailableStatus = z.infer<typeof unavailableStatusSchema>;
export const pairingReviewSchema = z.object({
  requestId: z.uuid(),
  machineName: z.string(),
  os: z.string(),
  cliVersion: z.string(),
  machineIdSuffix: z.string(),
  expiresAt: z.iso.datetime(),
});
export type PairingReview = z.infer<typeof pairingReviewSchema>;
export const lookupOutputSchema = z.union([
  z.object({ status: z.literal("pending"), request: pairingReviewSchema }),
  z.object({ status: unavailableStatusSchema }),
]);
export type LookupOutput = z.infer<typeof lookupOutputSchema>;
export const decisionOutputSchema = z.union([
  z.object({
    status: z.enum(["approved", "denied"]),
    machineName: z.string(),
  }),
  z.object({ status: unavailableStatusSchema }),
]);
export type DecisionOutput = z.infer<typeof decisionOutputSchema>;
export const revokeInputSchema = z.strictObject({ deviceId: z.uuid() });
export const revokeOutputSchema = z.object({ status: z.literal("revoked") });
export const listedDeviceSchema = deviceViewSchema.extend({
  /** Its daemon has a connection now. Says nothing about its agents. */
  connected: z.boolean(),
});
export type ListedDevice = z.infer<typeof listedDeviceSchema>;
export const deviceListSchema = z.array(listedDeviceSchema);

export function isLoopbackHost(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "[::1]" ||
    /^127(?:\.\d{1,3}){3}$/u.test(hostname)
  );
}

/**
 * Normalizes a bare origin. HTTPS is required except for loopback development.
 * URLs with credentials, paths, queries or fragments are rejected.
 */
export function parseTrustedOrigin(
  value: string,
  { allowLoopbackHttp = true } = {},
): string | undefined {
  if (!URL.canParse(value)) return undefined;
  const url = new URL(value);
  const secure =
    url.protocol === "https:" ||
    (allowLoopbackHttp &&
      url.protocol === "http:" &&
      isLoopbackHost(url.hostname));
  const bare =
    !url.username &&
    !url.password &&
    url.pathname === "/" &&
    !value.includes("?") &&
    !value.includes("#");
  return secure && bare ? url.origin : undefined;
}
