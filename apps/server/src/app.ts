import { Hono } from "hono";
import { cors } from "hono/cors";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { router } from "@matka/trpc/server";
import { health } from "@matka/services";
import { log } from "@matka/logger";

export function createApp() {
  const app = new Hono();
  app.onError((_error, c) => {
    log("request failed");
    return c.json({ error: "Internal server error" }, 500);
  });
  app.get("/health", (c) => c.json(health()));
  app.use(
    "/trpc/*",
    cors({ origin: "http://127.0.0.1:3000", allowMethods: ["GET", "OPTIONS"] }),
  );
  app.get("/trpc/*", (c) =>
    fetchRequestHandler({
      endpoint: "/trpc",
      req: c.req.raw,
      router,
      createContext: () => ({}),
    }),
  );
  return app;
}
