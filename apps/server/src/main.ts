import { createAdaptorServer } from "@hono/node-server";
import { log } from "@matka/logger";
import { createApp } from "./app.ts";
import { parseConfig } from "./config.ts";

function start() {
  const config = parseConfig(process.env);
  if (!config.success) {
    log("invalid configuration");
    process.exitCode = 1;
    return;
  }
  const server = createAdaptorServer({ fetch: createApp().fetch });
  let stopping = false;
  function stop() {
    if (stopping) return;
    stopping = true;
    log("stopping");
    const deadline = setTimeout(() => {
      log("shutdown failed");
      process.exit(1);
    }, 5000);
    deadline.unref();
    server.close((error) => {
      clearTimeout(deadline);
      if (error) {
        log("shutdown failed");
        process.exitCode = 1;
      }
    });
  }
  server.on("error", () => {
    log("listener failed");
    process.exitCode = 1;
    if (server.listening) stop();
  });
  server.listen(config.data.PORT, config.data.HOST, () => {
    const address = server.address();
    if (address && typeof address !== "string")
      log("listening", { port: address.port });
  });
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
start();
