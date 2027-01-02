import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Logger } from "@matka/logger";
import { paths, socketCloseCodes, VERSION_HEADER } from "@matka/protocol";
import {
  Signals,
  type Delivery,
  type DevicePrincipal,
} from "@matka/services/auth";
import { afterEach, expect, it, vi } from "vitest";
import { WebSocket, type ClientOptions } from "ws";
import {
  attachDeviceSocket,
  socketLimits,
} from "../src/realtime/device-socket.ts";

// Limits of the connection itself. Its services are stubs.
const principal = {
  ...{ deviceId: "machine", credentialId: "credential" },
} as DevicePrincipal;
const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const close of cleanups.splice(0)) close();
});

async function start(
  deliver: (id: string) => Delivery | undefined = () => undefined,
  options: Parameters<typeof attachDeviceSocket>[3] = {},
) {
  const authenticate = vi.fn(() => Promise.resolve(principal));
  const stillActive = vi.fn((ids: readonly string[]) =>
    Promise.resolve(new Set(ids)),
  );
  const signals = new Signals();
  const me = vi.fn();
  const unused = () => Promise.reject(new Error("unused"));
  const server = createServer();
  const sockets = attachDeviceSocket(
    server,
    {
      devices: { authenticate, stillActive, me, retireOlder: vi.fn() },
      interventions: {
        deliver: (_, id) => Promise.resolve(deliver(id)),
        undelivered: () => Promise.resolve([]),
        ...{ register: unused, report: unused, setRemote: unused },
      },
      launches: {
        deliver: () => Promise.resolve(undefined),
        undelivered: () => Promise.resolve([]),
        ...{ offer: () => undefined, report: unused },
      },
      ingestion: { endRun: unused, continueRun: unused },
      batches: {
        connect: () => ({
          ...{ receive: () => Promise.resolve(true), close: () => undefined },
        }),
      },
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
  return { sockets, signals, authenticate, stillActive, connect, me };
}
const sync = (ids: string[]) => JSON.stringify({ v: 1, type: "sync", ids });

it("passes on which version connects, or nothing", async () => {
  const { connect, me } = await start();
  const version = { [VERSION_HEADER]: "0.2.0" };
  await connect({ headers: { authorization: "Bearer x", ...version } });
  expect(me).toHaveBeenLastCalledWith(principal, "0.2.0");
  await connect();
  expect(me).toHaveBeenLastCalledWith(principal, undefined);
});
it("ends a connection that sends too much", async () => {
  const { connect } = await start();
  const { socket, closed } = await connect();
  for (let n = 0; n <= socketLimits.legacyMessagesPerMinute; n++)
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
  const at = new Date().toISOString();
  const parsed: Delivery = {
    type: "command",
    command: {
      ...{ commandId: randomUUID(), deliveryId: randomUUID() },
      ...{ deviceId: randomUUID(), runId: randomUUID() },
      ...{ issuedAt: at, expiresAt: at },
      payload: {
        type: "answer",
        decision: { kind: "reply", text: "x".repeat(8_000) },
      },
    },
  };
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
  const { connect, stillActive } = await start(undefined, { recheckMs: 30 });
  const { closed } = await connect();
  stillActive.mockResolvedValue(new Set());
  expect(await closed).toBe(socketCloseCodes.unauthorized);
});
