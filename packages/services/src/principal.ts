export type HumanPrincipal = {
  kind: "human";
  /** Internal users.id. Every ownership check uses this value. */
  userId: string;
};
export type DevicePrincipal = {
  kind: "device";
  deviceId: string;
  credentialId: string;
  userId: string;
};
export type Principal =
  { kind: "anonymous" } | HumanPrincipal | DevicePrincipal;

/** Resolves a bearer token to a verified Clerk user ID, or undefined. */
export interface HumanVerifier {
  verify(token: string): Promise<string | undefined>;
}
