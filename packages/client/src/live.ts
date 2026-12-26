import { signalSchema, type Signal } from "@matka/protocol";

/** `ended`: signed out, or not allowed. It does not try again. */
export type LiveState = "connecting" | "live" | "offline" | "ended";
export type LiveOptions = {
  url: string;
  getToken: () => Promise<string | null>;
  onSignal: (signal: Signal) => void;
  onState: (state: LiveState) => void;
  signal: AbortSignal;
  request?: typeof fetch;
  /** Injected by tests. */
  random?: () => number;
};

const MAX_LINE = 4_096;
/** The server writes at least every 15 seconds. */
const SILENCE_MS = 40_000;
const BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 30_000;

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done);
    if (signal.aborted) done();
  });

/** Yields the data of each server-sent event. Bounded, whatever is sent. */
export async function* eventData(
  body: ReadableStream<Uint8Array>,
  onChunk: () => void = () => undefined,
): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let rest = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      onChunk();
      rest += decoder.decode(value, { stream: true });
      const lines = rest.split(/\r\n|\n|\r/u);
      rest = lines.pop() ?? "";
      if (rest.length > MAX_LINE) throw new Error("line too long");
      for (const line of lines)
        if (line.startsWith("data:")) yield line.slice(5).trimStart();
    }
  } finally {
    reader.cancel().catch(() => undefined);
  }
}

/**
 * Listens for changes until aborted. The token is sent in a header, which is
 * why this is not an EventSource. The server ends every stream after a minute,
 * and each new one starts with `ready`, so everything is read again regularly.
 */
export async function listen(options: LiveOptions): Promise<void> {
  const { url, getToken, onSignal, onState, signal } = options;
  const request = options.request ?? fetch;
  let failures = 0;
  let refusals = 0;
  onState("connecting");
  while (!signal.aborted) {
    const attempt = new AbortController();
    const stop = () => {
      attempt.abort();
    };
    signal.addEventListener("abort", stop);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const heard = () => {
      clearTimeout(timer);
      timer = setTimeout(stop, SILENCE_MS);
    };
    let worked = false;
    try {
      const token = await getToken();
      // Signing out may have happened while waiting for the token.
      if (signal.aborted) return;
      if (!token) {
        onState("ended");
        return;
      }
      heard();
      const response = await request(url, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        signal: attempt.signal,
      });
      if (response.status === 401 || response.status === 403) {
        await response.body?.cancel();
        // A token can expire on the way. A second refusal is meant.
        if (++refusals > 1) {
          onState("ended");
          return;
        }
      } else if (response.ok && response.body) {
        for await (const data of eventData(response.body, heard)) {
          if (attempt.signal.aborted) break;
          const parsed = signalSchema.safeParse(JSON.parse(data));
          // A newer server may say things this page does not know.
          if (!parsed.success) continue;
          if (parsed.data.type === "ready") {
            [worked, failures, refusals] = [true, 0, 0];
            onState("live");
          }
          onSignal(parsed.data);
        }
      }
    } catch {
      // Offline, or the stream broke. The next attempt reads everything again.
    } finally {
      clearTimeout(timer);
      attempt.abort();
      signal.removeEventListener("abort", stop);
    }
    // Callbacks may abort, which the compiler cannot see.
    if ((signal as { aborted: boolean }).aborted) return;
    if (worked) {
      await pause(250 * (options.random ?? Math.random)(), signal);
      continue;
    }
    onState("offline");
    const limit = Math.min(MAX_BACKOFF_MS, BACKOFF_MS * 2 ** failures++);
    await pause(
      limit / 2 + (options.random ?? Math.random)() * (limit / 2),
      signal,
    );
  }
}
