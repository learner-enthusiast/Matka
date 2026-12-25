import type { DevicePrincipal, HumanPrincipal } from "@matka/services/auth";

/** Set for every request by the request ID middleware. */
export type AppEnv = { Variables: { requestId: string } };
/** Set only after the device credential was verified. */
export type DeviceEnv = {
  Variables: AppEnv["Variables"] & { device: DevicePrincipal };
};
/** Set only after a person's session token was verified. */
export type HumanEnv = {
  Variables: AppEnv["Variables"] & { human: HumanPrincipal };
};
