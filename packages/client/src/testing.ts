import type { LiveMessage, LiveRequest } from "@matka/protocol";

/** One connection as the page sees it. For tests of the web and phone app. */
export class FakeSocket {
  readonly url: string;
  readonly protocols: readonly string[];
  readonly sent: LiveRequest[] = [];
  closed = false;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  constructor(url: string, protocols: readonly string[]) {
    this.url = url;
    this.protocols = protocols;
  }
  send(text: string) {
    this.sent.push(JSON.parse(text) as LiveRequest);
  }
  close() {
    this.closed = true;
  }
  /** From the server. */
  say(message: LiveMessage | Record<string, unknown>) {
    if (!this.closed) this.onmessage?.({ data: JSON.stringify(message) });
  }
  /** The network, or the server, ends it. */
  end() {
    this.closed = true;
    this.onclose?.();
  }
}

/** Stands in for `fetch` and `WebSocket` of a page that listens. */
export function fakeLive({ ready = true } = {}) {
  const sockets: FakeSocket[] = [];
  /** Tokens with which a ticket was asked for. */
  const tokens: (string | null)[] = [];
  const answers: (() => Promise<Response>)[] = [];
  let made = 0;
  const live = {
    ...{ sockets, tokens },
    /** Answers to the next requests for a ticket. Then they succeed. */
    answers,
    open: () => sockets.filter(({ closed }) => !closed),
    last: () => {
      const socket = sockets.at(-1);
      if (!socket) throw new Error("Nothing is connected");
      return socket;
    },
    fetch: ((_url: unknown, init?: RequestInit) => {
      tokens.push(new Headers(init?.headers).get("authorization"));
      const answer = answers.shift();
      if (answer) return answer();
      const ticket = String(++made).padStart(43, "t");
      const body = JSON.stringify({ ticket, renewAfterMs: 60_000 });
      return Promise.resolve({
        ...{ ok: true, status: 200 },
        json: () => Promise.resolve(JSON.parse(body) as unknown),
      } as Response);
    }) as typeof fetch,
    Socket: class extends FakeSocket {
      constructor(url: string, protocols: readonly string[]) {
        super(url, protocols);
        sockets.push(this);
        if (ready)
          queueMicrotask(() => {
            this.say({ type: "ready" });
          });
      }
    } as unknown as typeof WebSocket,
  };
  return live;
}
export type FakeLive = ReturnType<typeof fakeLive>;
