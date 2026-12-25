import { AppError } from "@matka/core";
import type { AuthService } from "@matka/services/auth";
import type { MiddlewareHandler } from "hono";
import type { HumanEnv } from "../types.ts";
import { bearerToken } from "../utils/bearer-token.ts";

/** Requires a signed-in person. Device credentials are not accepted. */
export function humanAuth(
  auth: Pick<AuthService, "authenticateHuman">,
): MiddlewareHandler<HumanEnv> {
  return async (c, next) => {
    const principal = await auth.authenticateHuman(
      bearerToken(c.req.header("authorization")),
    );
    if (principal.kind !== "human") throw new AppError("UNAUTHENTICATED");
    c.set("human", principal);
    await next();
  };
}
