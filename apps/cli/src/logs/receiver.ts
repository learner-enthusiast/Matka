import { randomUUID } from "node:crypto";
import type { Readable } from "node:stream";
import { TerminalSanitizer } from "@matka/adapters";
import type { TerminalGap } from "@matka/protocol";
import { z } from "zod";
import { createDaemonClient } from "../local/client.ts";
import { Runs } from "../runtime/runs.ts";
import { LogStore } from "./store.ts";

const FLUSH_MS = 250;
const FLUSH_CHARACTERS = 32 * 1024;
/** No program prints this much for someone to read. */
const MAX_BYTES_PER_SECOND = 4 * 1024 * 1024;

type Gap = { reason: TerminalGap; bytes: number | null };

/**
 * Reads what the program prints, cleans it and stores it. It always keeps
 * reading, whatever happens, because the program must never wait for it.
 */
export class Receiver {
  private sanitizer: TerminalSanitizer;
  private readonly token = randomUUID();
  private text = "";
  private received = 0;
  private failures = 0;
  private gap: Gap | undefined;
  private second = { at: 0, bytes: 0 };
  private timer: NodeJS.Timeout | undefined;
  private wanted: boolean;
  private readonly deps: {
    store: LogStore;
    run: string;
    /** Which session of the run is open now. Starts at 1. */
    generation: () => number;
    /** Tells the daemon that something waits to be sent. */
    announce?: () => void;
    sanitizer?: (columns: number) => TerminalSanitizer;
    bytesPerSecond?: number;
  };

  constructor(deps: Receiver["deps"]) {
    this.deps = deps;
    const { store, run } = deps;
    const before = store.capture(run);
    this.sanitizer = this.fresh(before?.columns ?? 120);
    const claimed = store.claim(run, this.token, process.pid);
    this.wanted = claimed !== undefined;
    if (claimed?.missing) this.gap = { reason: claimed.missing, bytes: null };
  }
  private fresh = (columns: number) =>
    this.deps.sanitizer?.(columns) ?? new TerminalSanitizer(columns);

  receive(chunk: Uint8Array) {
    this.received += chunk.length;
    if (!this.wanted) return;
    const now = Date.now();
    if (now - this.second.at >= 1_000) this.second = { at: now, bytes: 0 };
    this.second.bytes += chunk.length;
    const limit = this.deps.bytesPerSecond ?? MAX_BYTES_PER_SECOND;
    if (this.second.bytes > limit) this.lose("too_fast", chunk.length);
    else
      try {
        this.text += this.sanitizer.push(chunk);
      } catch {
        // Never falls back to what was not cleaned.
        this.failures += 1;
        this.lose("sanitizer_failed", chunk.length);
      }
    if (this.text.length >= FLUSH_CHARACTERS) this.flush();
    this.timer ??= setTimeout(() => {
      this.timer = undefined;
      this.pause();
    }, FLUSH_MS);
  }
  /** Text before the gap goes first. Then cleaning starts anew. */
  private lose(reason: TerminalGap, bytes: number | null) {
    if (this.text) this.flush();
    const known = this.gap?.bytes;
    this.gap = {
      reason: this.gap?.reason ?? reason,
      bytes: bytes === null || known === null ? null : (known ?? 0) + bytes,
    };
    this.sanitizer = this.fresh(this.sanitizer.columns);
  }
  private pause() {
    try {
      this.text += this.sanitizer.flush();
    } catch {
      this.failures += 1;
      this.lose("sanitizer_failed", null);
    }
    this.flush();
  }

  private flush() {
    const { store, run, generation, announce } = this.deps;
    const { text, received, failures, gap } = this;
    if (!this.wanted || (!text && !gap && !failures)) return;
    this.text = "";
    try {
      const piece = { text, received, failures, gap };
      const result = store.append(run, this.token, {
        ...piece,
        generation: Math.max(1, generation()),
      });
      this.gap = undefined;
      this.received = 0;
      this.failures = 0;
      // Paused, deleted, or another receiver took over.
      if (!result) this.wanted = false;
      else if (result.uploading) announce?.();
      this.sanitizer.columns =
        store.capture(run)?.columns ?? this.sanitizer.columns;
    } catch {
      // A full disk or a locked file. Counted, and told once it works again.
      const lost = Buffer.byteLength(text) + (gap?.bytes ?? 0);
      this.gap = { reason: "storage_failed", bytes: lost };
    }
  }

  /** The program ended, or tmux closed this connection. */
  end(finished: () => boolean) {
    clearTimeout(this.timer);
    if (!this.wanted) return;
    try {
      this.text += this.sanitizer.end();
    } catch {
      this.lose("sanitizer_failed", null);
    }
    this.flush();
    const { store, run, announce } = this.deps;
    if (store.capture(run)?.receiver !== this.token || !finished()) return;
    store.finish(run);
    announce?.();
  }
}

/** `matka capture HOME RUN`, which only Matka's own tmux starts. */
export async function runCapture(
  args: readonly string[],
  input: Readable = process.stdin,
): Promise<number> {
  const [home, run] = args;
  if (!home || !z.uuid().safeParse(run).success || !run) return 2;
  // The end of the output is what ends it, so that the last lines are kept.
  for (const signal of ["SIGHUP", "SIGINT", "SIGTERM"] as const)
    process.on(signal, () => undefined);
  const store = new LogStore(home);
  const runs = new Runs(home);
  const client = createDaemonClient(home);
  let announcing = false;
  const receiver = new Receiver({
    ...{ store, run },
    generation: () => runs.get(run)?.generation ?? 1,
    announce: () => {
      if (announcing) return;
      announcing = true;
      // Without a daemon it stays stored until there is one.
      void client
        .request("logged", {})
        .catch(() => undefined)
        .finally(() => {
          announcing = false;
        });
    },
  });
  for await (const chunk of input)
    if (chunk instanceof Uint8Array) receiver.receive(chunk);
  // The launcher records the end at about the same time.
  const deadline = Date.now() + 1_000;
  while (runs.get(run)?.state === "running" && Date.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, 25));
  receiver.end(() => runs.get(run)?.state !== "running");
  runs.close();
  store.close();
  return 0;
}
