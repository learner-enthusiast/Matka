import {
  pollHttpStatus,
  type pollRequestSchema,
  type StartRequest,
} from "@matka/protocol";
import type { DeviceAuthService } from "@matka/services/auth";
import type { Context } from "hono";
import type { z } from "zod";
import type { JsonInput } from "../middleware/validation.middleware.ts";
import type { AppEnv } from "../types.ts";

type PollRequest = z.output<typeof pollRequestSchema>;

export const createAuthController = (
  deviceAuth: Pick<DeviceAuthService, "start" | "poll">,
) => ({
  start: async (c: Context<AppEnv, string, JsonInput<StartRequest>>) => {
    return c.json(await deviceAuth.start(c.req.valid("json")), 201);
  },

  poll: async (c: Context<AppEnv, string, JsonInput<PollRequest>>) => {
    const result = await deviceAuth.poll(c.req.valid("json").deviceCode);
    if ("interval" in result) c.header("Retry-After", String(result.interval));
    return c.json(result, pollHttpStatus[result.status]);
  },
});
