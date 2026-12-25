import { health } from "@matka/services";
import type { Context } from "hono";
import type { AppEnv } from "../types.ts";

export const healthController = {
  show: (c: Context<AppEnv>) => c.json(health()),
};
