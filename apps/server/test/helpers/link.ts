import type {
  BatchReply,
  LinkFrame,
  LinkRequest,
  MachineFrame,
} from "@matka/protocol";
import { LINK_PROTOCOL, paths } from "@matka/protocol";
import { WebSocket, type ClientOptions } from "ws";
import { until } from "./device.ts";

export type Command = Extract<LinkFrame, { type: "command" }>;
/** A machine that speaks the current contract itself, also wrongly. */
export async function linkSocket(
  origin: string,
  token: string | undefined,
  options: ClientOptions & { path?: string; protocol?: string } = {},
) {
  const { path = paths.socket, protocol = LINK_PROTOCOL, ...rest } = options;
  const socket = new WebSocket(origin.replace("http", "ws") + path, protocol, {
    ...rest,
    headers: {
      ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
      ...rest.headers,
    },
    perMessageDeflate: false,
  });
  const frames: LinkFrame[] = [];
  let [closed, refused]: (number | undefined)[] = [];
  let failure: string | undefined;
  let upgraded = false;
  let n = 0;
  socket.on("upgrade", () => (upgraded = true));
  socket.on("message", (data: Buffer) =>
    frames.push(JSON.parse(data.toString("utf8")) as LinkFrame),
  );
  socket.on("close", (code) => (closed = code));
  socket.on("error", (error) => {
    failure ??= "code" in error ? String(error.code) : error.message;
  });
  socket.on("unexpected-response", (request, response) => {
    refused = response.statusCode;
    request.destroy();
  });
  await until(
    () =>
      frames.length || closed !== undefined || refused !== undefined || failure,
    "socket",
  );
  const say = (frame: MachineFrame | object) => {
    socket.send(JSON.stringify(frame));
  };
  return {
    ...{ socket, frames, say },
    upgraded: () => upgraded,
    closed: () => closed,
    refused: () => refused,
    failure: () => failure,
    async call(call: LinkRequest["call"], body: object) {
      const id = ++n;
      say({ v: 2, type: "request", n: id, call, body });
      const frame = await until(
        () =>
          frames.find(
            (one) =>
              (one.type === "result" || one.type === "error") && one.n === id,
          ),
        call,
      );
      return (frame.type === "result" ? frame.result : frame) as Record<
        string,
        unknown
      >;
    },
    sync: (open: string[] = []) => {
      say({ v: 2, type: "sync", open });
    },
    commands: () =>
      frames.filter((frame): frame is Command => frame.type === "command"),
    replies: () =>
      frames.filter((frame): frame is BatchReply =>
        frame.type.startsWith("batch_"),
      ),
    close: () => {
      socket.terminate();
    },
  };
}
