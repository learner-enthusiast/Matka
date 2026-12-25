import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context, Env, Input } from "hono";

/** Generic, so any route's context can be passed without losing its types. */
export type ClientIp = <E extends Env, P extends string, I extends Input>(
  c: Context<E, P, I>,
) => string;

/** The socket peer. Forwarded headers are client-controlled, so are ignored. */
export const socketIp: ClientIp = (c) =>
  getConnInfo(c).remote.address ?? "unknown";
