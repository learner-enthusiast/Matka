import { createInterface } from "node:readline";
import type { Readable, Writable } from "node:stream";
import { z } from "zod";

/** The Agent Client Protocol, as far as a host needs it. */
export const ACP_VERSION = 1;

const messageSchema = z.looseObject({
  id: z.union([z.string(), z.number()]).nullish(),
  method: z.string().optional(),
  params: z.unknown().optional(),
  result: z.unknown().optional(),
  error: z.looseObject({ message: z.string() }).optional(),
});
export class AcpError extends Error {}

export type AcpHandlers = {
  /** What it returns is the answer. Undefined when it is not supported. */
  request: (method: string, params: unknown) => Promise<unknown>;
  notification: (method: string, params: unknown) => void;
};

/** JSON-RPC in lines, in both directions. */
export class Acp {
  private readonly out: Writable;
  private readonly waiting = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (error: Error) => void }
  >();
  private last = 0;
  private closed = false;

  constructor(input: Readable, out: Writable, handlers: AcpHandlers) {
    this.out = out;
    out.on("error", () => {
      this.close();
    });
    const lines = createInterface({ input, crlfDelay: Infinity });
    lines.on("line", (line) => {
      this.receive(line, handlers);
    });
    lines.on("close", () => {
      this.close();
    });
  }

  private receive(line: string, handlers: AcpHandlers) {
    let json: unknown;
    try {
      json = JSON.parse(line);
    } catch {
      // Some agents also print what is meant for people.
      return;
    }
    const parsed = messageSchema.safeParse(json);
    if (!parsed.success) return;
    const { id, method, params, result, error } = parsed.data;
    if (method === undefined) {
      const call = typeof id === "number" ? this.waiting.get(id) : undefined;
      if (!call || typeof id !== "number") return;
      this.waiting.delete(id);
      if (error) call.reject(new AcpError(error.message));
      else call.resolve(result);
      return;
    }
    if (id === undefined || id === null) {
      handlers.notification(method, params);
      return;
    }
    handlers.request(method, params).then(
      (answer) => {
        this.send(
          answer === undefined
            ? { id, error: { code: -32601, message: "Method not found" } }
            : { id, result: answer },
        );
      },
      () => {
        this.send({ id, error: { code: -32603, message: "Internal error" } });
      },
    );
  }
  private send(message: object) {
    if (!this.closed)
      this.out.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");
  }
  /** Ends every call that still waits. */
  private close() {
    this.closed = true;
    for (const { reject } of this.waiting.values())
      reject(new AcpError("The agent ended."));
    this.waiting.clear();
  }

  call(method: string, params: object): Promise<unknown> {
    return new Promise((resolve, reject) => {
      if (this.closed) {
        reject(new AcpError("The agent ended."));
        return;
      }
      const id = ++this.last;
      this.waiting.set(id, { resolve, reject });
      this.send({ id, method, params });
    });
  }
  notify(method: string, params: object) {
    this.send({ method, params });
  }
}
