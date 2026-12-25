import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Logger } from "@matka/logger";
import {
  paths,
  serverFrameSchema,
  socketCloseCodes,
  type ServerFrame,
} from "@matka/protocol";
import { Signals, type DevicePrincipal } from "@matka/services/auth";
import { afterEach, expect, it, vi } from "vitest";
import { WebSocket, type ClientOptions } from "ws";
import {
  attachDeviceSocket,
  socketLimits,
} from "../src/realtime/device-socket.ts";

// Limits of the connection itself. Its services are stubs.
const principal = { deviceId: "machine" } as DevicePrincipal;
const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const close of cleanups.splice(0)) close();
});

async function start(
  deliver: (id: string) => ServerFrame | undefined = () => undefined,
  options: Parameters<typeof attachDeviceSocket>[3] = {},
) {
  const authenticate = vi.fn(() => Promise.resolve(principal));
  const signals = new Signals();
  const server = createServer();
  const sockets = attachDeviceSocket(
    server,
    {
      devices: { authenticate },
      interventions: { deliver: (_, id) => Promise.resolve(deliver(id)) },
      signals,
    },
    { info: vi.fn(), error: vi.fn() } as unknown as Logger,
    options,
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  cleanups.push(() => {
    sockets.close();
    server.closeAllConnections();
    server.close();
  });
  const { port } = server.address() as AddressInfo;
  const connect = async (client: ClientOptions = {}) => {
    const socket = new WebSocket(
      `ws://127.0.0.1:${String(port)}${paths.socket}`,
      { headers: { authorization: "Bearer x" }, ...client },
    );
    cleanups.push(() => {
      socket.terminate();
    });
    socket.on("error", () => undefined);
    const closed = new Promise<number>((resolve) => {
      socket.on("close", resolve);
    });
    const status = await new Promise<number>((resolve) => {
      socket.on("message", () => {
        resolve(101);
      });
      socket.on("unexpected-response", (_, response) => {
        resolve(response.statusCode ?? 0);
      });
    });
    return { socket, closed, status };
  };
  return { sockets, signals, authenticate, connect };
}
const sync = (ids: string[]) => JSON.stringify({ v: 1, type: "sync", ids });

it("ends a connection that sends too much", async () => {
  const { connect } = await start();
  const { socket, closed } = await connect();
  for (let n = 0; n <= socketLimits.messagesPerMinute; n++)
    socket.send(sync([]));
  expect(await closed).toBe(socketCloseCodes.invalid);
});

it("limits how often one machine connects", async () => {
  const { connect } = await start();
  for (let n = 0; n < socketLimits.connectionsPerMinute; n++)
    expect((await connect()).status).toBe(101);
  expect((await connect()).status).toBe(429);
});

it("drops a machine that went silent, and keeps one that answers", async () => {
  const { connect, sockets } = await start(undefined, { pingMs: 40 });
  const alive = await connect();
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(alive.socket.readyState).toBe(WebSocket.OPEN);
  const silent = await connect({ autoPong: false });
  expect(await silent.closed).toBe(1006);
  await vi.waitFor(() => {
    expect(sockets.size()).toBe(0);
  });
});

it("does not collect answers without end for a machine that stopped reading", async () => {
  let delivered = 0;
  const frame = {
    ...{ v: 1, type: "decision", id: randomUUID(), runId: randomUUID() },
    ...{ deliveryId: randomUUID() },
    decision: { kind: "reply", text: "x".repeat(8_000) },
  };
  const parsed = serverFrameSchema.parse(frame);
  const { connect, signals } = await start(() => {
    delivered++;
    return parsed;
  });
  const { socket, closed } = await connect();
  socket.pause();
  let sent = 0;
  await vi.waitFor(
    () => {
      for (let n = 0; n < 200; n++)
        signals.devices.emit("machine", {
          ...{ type: "intervention", id: String(++sent) },
        });
      const before = delivered;
      expect(before).toBeGreaterThan(0);
      // Once it is given up, nothing more is read from the database.
      expect(sent - before).toBeGreaterThan(1_000);
    },
    { timeout: 10_000, interval: 20 },
  );
  socket.resume();
  expect(await closed).toBe(socketCloseCodes.tooSlow);
}, 15_000);

it("checks access again while it is open", async () => {
  const { connect, authenticate } = await start(undefined, { recheckMs: 30 });
  const { closed } = await connect();
  const { AppError } = await import("@matka/core");
  authenticate.mockRejectedValue(new AppError("UNAUTHENTICATED"));
  expect(await closed).toBe(socketCloseCodes.unauthorized);
});
