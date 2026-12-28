import { randomUUID } from "node:crypto";
import { connect } from "node:net";
import {
  LOCAL_PROTOCOL_VERSION,
  localRequestSchema,
  localResponseSchema,
  localResults,
  MAX_RESPONSE_BYTES,
  type LocalErrorCode,
  type LocalRequest,
  type LocalRequestType,
  type LocalResult,
} from "@matka/protocol";
import { defaultDirectory } from "./files.ts";
import { encodeFrame, FrameDecoder } from "./frames.ts";
import { endpoint } from "./transport.ts";

export type ClientFailure =
  | LocalErrorCode
  /** Nothing is listening. */
  | "not_running"
  /** Something is listening but did not answer properly in time. */
  | "no_answer";
export class DaemonError extends Error {
  readonly code: ClientFailure;
  constructor(code: ClientFailure) {
    super(code);
    this.code = code;
  }
}

type Body<T extends LocalRequestType> = Omit<
  Extract<LocalRequest, { type: T }>,
  "v" | "id" | "type"
>;
/**
 * For commands of a person. A busy disk can hold up the daemon for a second
 * or two. Hooks have a much shorter limit of their own.
 */
const ANSWER_MS = 5_000;
type Options = { timeoutMs?: number; signal?: AbortSignal };
export type DaemonClient = {
  request: <T extends LocalRequestType>(
    type: T,
    body: Body<T>,
    options?: Options,
  ) => Promise<LocalResult<T>>;
};

function exchange(path: string, frame: string, options: Options) {
  return new Promise<string>((resolve, reject) => {
    const socket = connect(path);
    const decoder = new FrameDecoder(MAX_RESPONSE_BYTES);
    const signal = AbortSignal.any([
      AbortSignal.timeout(options.timeoutMs ?? ANSWER_MS),
      ...(options.signal ? [options.signal] : []),
    ]);
    const settle = (action: () => void) => {
      signal.removeEventListener("abort", stop);
      socket.destroy();
      action();
    };
    const fail = (code: ClientFailure) => {
      settle(() => {
        reject(new DaemonError(code));
      });
    };
    const stop = () => {
      fail("no_answer");
    };
    signal.addEventListener("abort", stop);
    if (signal.aborted) stop();
    let connected = false;
    socket.on("connect", () => {
      connected = true;
      socket.write(frame);
    });
    socket.on("data", (chunk: Buffer) => {
      try {
        const [first] = decoder.push(chunk);
        if (first !== undefined)
          settle(() => {
            resolve(first);
          });
      } catch {
        fail("no_answer");
      }
    });
    socket.on("error", () => {
      fail(connected ? "no_answer" : "not_running");
    });
    socket.on("close", () => {
      fail("no_answer");
    });
  });
}

export function createDaemonClient(home = defaultDirectory()): DaemonClient {
  return {
    async request(type, body, options = {}) {
      const { socket } = endpoint(home);
      const id = randomUUID();
      const request = localRequestSchema.safeParse({
        ...body,
        v: LOCAL_PROTOCOL_VERSION,
        id,
        type,
      });
      if (!request.success) throw new DaemonError("invalid_request");
      const text = await exchange(socket, encodeFrame(request.data), options);
      let response;
      try {
        response = localResponseSchema.parse(JSON.parse(text));
      } catch {
        throw new DaemonError("no_answer");
      }
      if (!response.ok) throw new DaemonError(response.error.code);
      const schema: (typeof localResults)[typeof type] = localResults[type];
      const result = schema.safeParse(response.result);
      if (response.id !== id || !result.success)
        throw new DaemonError("no_answer");
      // The schema was looked up by the same type.
      // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
      return result.data as LocalResult<typeof type>;
    },
  };
}
