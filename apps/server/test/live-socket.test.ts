import { EventEmitter, once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createLogger } from "@matka/logger";
import { liveProtocols, paths, type Signal } from "@matka/protocol";
import { expect, it } from "vitest";
import { WebSocket } from "ws";
import { attachLiveSocket } from "../src/realtime/live-socket.ts";

/**
 * Without the repair this never ends and never yields, so not even the time
 * limit of the test stops it: a page that closed while it was too slow kept
 * the server busy for good.
 */
it("a slow page that closes with much unread does not stop the server", async () => {
  const session = "11111111-1111-4111-8111-111111111111";
  const events = new EventEmitter();
  const server = createServer();
  const pages = attachLiveSocket(
    server,
    {
      tickets: { redeem: () => "alice" },
      signals: {
        users: {
          on: (_: string, tell: (signal: Signal) => void) => {
            events.on("signal", tell);
            return () => events.off("signal", tell);
          },
        },
        terminals: { on: () => () => undefined },
      },
      // More than the system keeps for a connection, so it stays unread here.
      terminal: {
        isThere: () => Promise.resolve(true),
        read: () =>
          Promise.resolve({ items: [], more: false, x: "x".repeat(2 ** 25) }),
      },
      webOrigins: [],
    } as unknown as Parameters<typeof attachLiveSocket>[1],
    createLogger({ service: "test", level: "error" }),
  );
  await once(server.listen(0, "127.0.0.1"), "listening");
  const { port } = server.address() as AddressInfo;
  try {
    for (const leave of ["terminate", "close"] as const) {
      const page = new WebSocket(
        `ws://127.0.0.1:${String(port)}${paths.live}`,
        liveProtocols("t".repeat(43)),
      );
      await once(page, "message");
      page.send(JSON.stringify({ type: "watch", sessionId: session }));
      page.pause();
      await expect.poll(() => events.listenerCount("signal")).toBe(1);
      await new Promise((resolve) => setTimeout(resolve, 200));
      events.emit("signal", { type: "devices" } satisfies Signal);
      page[leave]();
      if (leave === "close") page.terminate();
      await expect.poll(() => pages.size(), { timeout: 5_000 }).toBe(0);
    }
  } finally {
    pages.close();
    server.close();
  }
});
