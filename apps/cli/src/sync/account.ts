import { createHash } from "node:crypto";
import type { Credentials } from "../auth/store.ts";

/** Changes with every pairing, but not with a renewal. Reveals nothing about the token. */
export const accountKey = ({ server, deviceId, token, pairing }: Credentials) =>
  pairing ??
  createHash("sha256")
    .update(JSON.stringify(["matka-outbox", server, deviceId, token]))
    .digest("hex");
