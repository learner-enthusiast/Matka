import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { TerminalSanitizer } from "@matka/adapters";
import {
  afterRecord,
  batchRequestSchema,
  MAX_BODY_BYTES,
  terminalBodySchema,
  type Batch,
  type BatchReply,
  type BatchRequest,
} from "@matka/protocol";
import { beforeEach, describe, expect, onTestFinished, test, vi } from "vitest";
import {
  LogDelivery,
  type BatchLink,
  type DeliveryOptions,
} from "../src/logs/delivery.ts";
import { Receiver } from "../src/logs/receiver.ts";
import { Screen } from "../src/logs/screen.ts";
import { LogStore, type LogLimits } from "../src/logs/store.ts";
import { main, temporaryHome } from "./helpers.ts";

const RUN = "00000000-0000-4000-8000-0000000000a1";
const OTHER = "00000000-0000-4000-8000-0000000000a2";
const SHARED = "00000000-0000-4000-8000-0000000000b1";
const size = { columns: 80, rows: 24 };
const bytes = (text: string) => new TextEncoder().encode(text);

let home: string;
let clock: number;
beforeEach(() => {
  home = temporaryHome();
  clock = Date.UTC(2026, 0, 1);
});
function open(limits: Partial<LogLimits> = {}) {
  const store = new LogStore(home, () => clock, limits);
  onTestFinished(() => {
    try {
      store.close();
    } catch {
      // Closed by the test.
    }
  });
  return store;
}
const piece = (text: string, generation = 1) => ({
  ...{ text, generation, received: text.length },
});
/** A run whose output is kept and, if wanted, sent. */
function started(store: LogStore, run = RUN, shared: string | null = SHARED) {
  store.keep(run, size);
  store.claim(run, "r", process.pid);
  if (shared) store.agree({ run, generation: 1, shared, account: "a" });
  return (text: string, generation = 1) =>
    store.append(run, "r", piece(text, generation));
}
const texts = (store: LogStore, run = RUN) =>
  store
    .read(run)
    .map(({ body }) => (body.kind === "output" ? body.text : body.kind));
const files = () =>
  readdirSync(home)
    .filter((name) => name.startsWith("logs.db"))
    .map((name) => readFileSync(join(home, name), "latin1"))
    .join("");
const bodyOf = (batch: Pick<Batch, "body">) =>
  terminalBodySchema.parse(JSON.parse(batch.body));

describe("what is kept", () => {
  test("nothing without consent, and only from the one receiver", () => {
    const store = open();
    expect(store.claim(RUN, "r", 1)).toBeUndefined();
    expect(store.append(RUN, "r", piece("x"))).toBeUndefined();
    const print = started(store, RUN, null);
    expect(print("one")).toEqual({ uploading: false });
    expect(store.append(RUN, "late", piece("x"))).toBeUndefined();
    expect(store.claim(RUN, "second", 2)).toEqual({ missing: "receiver_lost" });
    expect(print("from the first")).toBeUndefined();
    expect(texts(store)).toEqual(["resize", "one"]);
    expect(store.totals()).toMatchObject({ streams: 0, records: 0 });
    for (const name of readdirSync(home))
      expect(statSync(join(home, name)).mode & 0o777).toBe(0o600);
  });

  test("a pause and a new size are noted, and deleting leaves no trace", () => {
    const store = open();
    const print = started(store);
    print("MARK-before");
    store.resize(RUN, { columns: 100, rows: 30 });
    print("wider");
    expect(store.pause(RUN)).toBe(true);
    expect(store.claim(RUN, "x", 1)).toBeUndefined();
    store.keep(RUN, size);
    expect(store.claim(RUN, "r", 1)).toEqual({ missing: "paused" });
    expect(texts(store)).toEqual(["resize", "MARK-before", "resize", "wider"]);
    expect(files()).toContain("MARK-before");
    expect(store.remove(RUN)).toBe(true);
    expect(files()).not.toContain("MARK-before");
    expect(store.totals()).toMatchObject({ records: 0, bytes: 0, streams: 0 });
  });

  test("keeps the newest output of each run within its limit", () => {
    const store = open({ outputBytes: 20_000 });
    const print = started(store, RUN, null);
    const other = started(store, OTHER, null);
    other("untouched");
    for (let count = 0; count < 300; count++)
      print(`${String(count)} ${"x".repeat(200)}`);
    const capture = store.capture(RUN);
    expect(capture?.kept).toBeLessThanOrEqual(20_000);
    expect(capture?.written).toBeGreaterThan(60_000);
    expect(texts(store).at(-1)).toMatch(/^299 /u);
    expect(texts(store, OTHER)).toEqual(["resize", "untouched"]);
    const rows = store.read(RUN).map(({ body }) => body);
    rows.slice(1).forEach((row, index) => {
      const before = rows[index];
      expect(before && afterRecord(before)).toMatchObject({
        offset: row.offset,
      });
    });
  });

  test("forgets its own copy and refused output after a week, never what waits", () => {
    let store = open();
    started(store)("waits");
    started(store, OTHER, randomUUID())("refused");
    clock += 500;
    store.form(4);
    const refused = store.open().find(({ body }) => body.includes("refused"));
    if (!refused) throw new Error("no batch");
    clock += 30 * 24 * 3_600_000;
    store.sent(refused.id);
    store.quarantine(refused.id, refused.digest, "conflict");
    store.finish(RUN);
    store.finish(OTHER);
    clock += 7 * 24 * 3_600_000;
    store.expire();
    expect(store.totals()).toMatchObject({ streams: 1, blocked: 1 });
    clock += 60_001;
    store.expire();
    expect(store.captures()).toEqual([]);
    expect(store.totals()).toMatchObject({ streams: 1, blocked: 0 });
    clock += 400 * 24 * 3_600_000;
    store.close();
    store = open();
    store.expire();
    expect(store.open()).toMatchObject([
      { body: expect.stringContaining("waits") as string },
    ]);
  });
});

test("says exactly how much is missing when there is no space", () => {
  const store = open({ outgoingBytes: 100 });
  store.keep(RUN, size);
  store.claim(RUN, "r", process.pid);
  store.agree({ run: RUN, generation: 1, shared: SHARED, account: "a" });
  const gap = { reason: "paused", bytes: 1_000 } as const;
  store.append(RUN, "r", { ...piece("x".repeat(500)), gap });
  expect(store.totals().lost).toBe(1_500);
});

describe("batches", () => {
  test("keep their identity across retries, restarts and late answers", () => {
    let store = open();
    const print = started(store);
    print("first");
    expect(store.form(4)).toBe(clock + 500);
    clock += 500;
    expect(store.form(4)).toBeUndefined();
    const [batch] = store.open();
    if (!batch) throw new Error("no batch");
    store.sent(batch.id);
    print("second");
    clock += 1_000;
    // Only one is under way for a stream, so the server gets them in order.
    store.form(4);
    expect(store.open()).toHaveLength(1);
    store.close();
    store = open();
    const again = store.batch(batch.id);
    expect(again && store.message(again)).toEqual(store.message(batch));
    expect(again?.state).toBe("sent");

    expect(store.accepted(batch.id, batch.digest)).toBe(true);
    expect(store.accepted(batch.id, batch.digest)).toBe(false);
    expect(store.persisted(batch.id, "0".repeat(64))).toBe(false);
    expect(store.persisted(randomUUID(), batch.digest)).toBe(false);
    expect(store.batch(batch.id)).toBeDefined();
    expect(store.persisted(batch.id, batch.digest)).toBe(true);
    expect(store.persisted(batch.id, batch.digest)).toBe(false);
    store.form(4);
    const [next] = store.open();
    expect(next && bodyOf(next).records).toMatchObject([
      { kind: "output", text: "second", seq: 3, offset: 5 },
    ]);
  });

  // Over a thousand durable writes, which take long on a busy disk.
  test("fit into a message, whatever was printed", () => {
    const store = open();
    const print = started(store);
    // Every character needs several bytes once it is written as JSON.
    for (let count = 0; count < 40; count++) print("\u001b[m\n".repeat(1_600));
    print("日本語".repeat(20_000));
    for (let count = 0; count < 1_100; count++) print("x");
    store.finish(RUN);
    const all = [];
    for (let count = 0; ; count++) {
      store.form(4);
      const [batch] = store.open();
      if (!batch) break;
      expect(Buffer.byteLength(batch.body)).toBeLessThanOrEqual(MAX_BODY_BYTES);
      expect(batchRequestSchema.safeParse(store.message(batch)).success).toBe(
        true,
      );
      all.push(...bodyOf(batch).records);
      store.persisted(batch.id, batch.digest);
      expect(count).toBeLessThan(50);
    }
    expect(all.at(-1)?.kind).toBe("end");
    expect(all.map(({ seq }) => seq)).toEqual(all.map((_, index) => index + 1));
    // The finished stream needs no more room, and nothing was miscounted.
    expect(store.totals()).toMatchObject({ streams: 0, records: 0, bytes: 0 });
  }, 30_000);

  test("a full queue marks what is missing and keeps what it has", () => {
    const store = open({ outgoingBytes: 1_000 });
    const print = started(store);
    print("kept");
    for (let count = 0; count < 20; count++) print("y".repeat(100));
    const { lost, records } = store.totals();
    expect(lost).toBeGreaterThan(0);
    clock += 500;
    store.form(1);
    const [batch] = store.open();
    if (!batch) throw new Error("no batch");
    expect(bodyOf(batch).records[1]).toMatchObject({ text: "kept" });
    expect(bodyOf(batch).records).toHaveLength(records);
    store.persisted(batch.id, batch.digest);
    print("room again");
    clock += 500;
    store.form(1);
    const [next] = store.open();
    expect(next && bodyOf(next).records).toMatchObject([
      { kind: "gap", reason: "storage_full", bytes: lost },
      { kind: "resize" },
      { text: "room again" },
    ]);
    // Keeping it on this computer has a limit of its own.
    expect(texts(store)).toHaveLength(23);
  });

  test("withdrawn, foreign and refused output is never sent", () => {
    const store = open();
    started(store)("SECRET-ONE");
    started(store, OTHER, "00000000-0000-4000-8000-0000000000b2")("two");
    clock += 500;
    store.form(1);
    const [batch] = store.open();
    if (!batch) throw new Error("no batch");
    store.sent(batch.id);
    expect(store.withdraw(batch.shared)).toBe(true);
    expect(store.batch(batch.id)).toBeUndefined();
    expect(store.keepOnly("a")).toBe(0);
    store.form(1);
    const [second] = store.open();
    if (!second) throw new Error("no batch");
    expect(store.quarantine(second.id, second.digest, "conflict")).toBe(true);
    expect(store.open()).toEqual([]);
    expect(store.totals()).toMatchObject({ blocked: 1, streams: 0 });
    // A mistaken refusal is corrected by proof of storage only.
    expect(store.accepted(second.id, second.digest)).toBe(false);
    expect(store.batch(second.id)?.state).toBe("quarantined");
    expect(store.keepOnly("another account")).toBe(1);
    expect(store.totals()).toMatchObject({ blocked: 0, records: 0, bytes: 0 });
  });

  test("the next session of a run needs a new agreement", () => {
    const store = open();
    const print = started(store);
    expect(print("mine")).toEqual({ uploading: true });
    expect(print("after /clear", 2)).toEqual({ uploading: false });
    store.complete(SHARED);
    expect(print("late")).toEqual({ uploading: false });
    expect(store.totals().records).toBe(3);
  });
});

describe("the receiver", () => {
  const receiver = (
    store: LogStore,
    extra: Partial<ConstructorParameters<typeof Receiver>[0]> = {},
  ) => new Receiver({ store, run: RUN, generation: () => 1, ...extra });

  test("cleans before it stores, also when a part fails", () => {
    const store = open();
    store.keep(RUN, size);
    let fail = false;
    const target = receiver(store, {
      sanitizer: (columns) => {
        const real = new TerminalSanitizer(columns);
        const push = real.push.bind(real);
        real.push = (chunk) => {
          if (fail) throw new Error("broken");
          return push(chunk);
        };
        return real;
      },
    });
    target.receive(bytes("good token=abcdef123\n"));
    fail = true;
    target.receive(bytes("RAW token=abcdef123\n"));
    fail = false;
    target.receive(bytes("good again\n"));
    target.end(() => true);
    expect(texts(store)).toEqual([
      ...["resize", "good token=[hidden]\n", "gap", "good again\n"],
    ]);
    expect(files()).not.toMatch(/RAW|abcdef123/u);
    expect(store.capture(RUN)).toMatchObject({
      ...{ state: "ended", failures: 1, gaps: 1 },
    });
  });

  test("a full disk is survived, counted and marked", () => {
    const store = open({ fileBytes: 200_000 });
    store.keep(RUN, size);
    const target = receiver(store);
    for (let count = 0; count < 40; count++)
      target.receive(bytes(`${"z".repeat(40_000)}\n`));
    const before = texts(store).length;
    expect(before).toBeGreaterThan(1);
    store.close();
    // More room, as after somebody deleted other files.
    const larger = open();
    (target as unknown as { deps: { store: LogStore } }).deps.store = larger;
    target.receive(bytes("room again\n"));
    target.end(() => false);
    const rows = larger.read(RUN).map(({ body }) => body);
    expect(rows.slice(before)).toMatchObject([
      { kind: "gap", reason: "storage_failed" },
      { kind: "output", text: "room again\n" },
    ]);
  });

  test("a flood is cut instead of slowing the program down", () => {
    const store = open();
    store.keep(RUN, size);
    const target = receiver(store, { bytesPerSecond: 100_000 });
    const block = bytes("flood\n".repeat(10_000));
    for (let count = 0; count < 50; count++) target.receive(block);
    target.end(() => true);
    expect(store.capture(RUN)?.written).toBeLessThan(100_000);
    expect(store.read(RUN).at(-1)?.body).toMatchObject({
      ...{ kind: "gap", reason: "too_fast", bytes: 49 * 60_000 },
    });
  });

  test("a killed receiver loses nothing that it has stored", async () => {
    const store = open();
    store.keep(RUN, size);
    const { Runs } = await import("../src/runtime/runs.ts");
    new Runs(home).close();
    const child = spawn(process.execPath, [main, "capture", home, RUN], {
      env: { HOME: home, PATH: "/usr/bin:/bin" },
      stdio: ["pipe", "ignore", "ignore"],
    });
    child.stdin.on("error", () => undefined);
    child.stdin.write("line-1\nline-2\n");
    await vi.waitFor(() => {
      expect(texts(store).join("")).toContain("line-2");
    }, 10_000);
    // It reads until the end, whatever the terminal tells it.
    child.kill("SIGTERM");
    child.stdin.write("line-3\n");
    await vi.waitFor(() => {
      expect(texts(store).join("")).toContain("line-3");
    }, 10_000);
    child.kill("SIGKILL");
    await new Promise((resolve) => child.on("close", resolve));
    expect(store.claim(RUN, "next", 1)).toEqual({ missing: "receiver_lost" });
    expect(texts(store).join("")).toContain("line-1\nline-2\n");
  });
});

test("drawing shows the screen as the program left it", async () => {
  const store = open();
  const print = started(store, RUN, null);
  print(
    "progress 10%\rprogress 100%\r\nhello\u001b[3Cworld\u001b[31m!\u001b[0m",
  );
  store.append(RUN, "r", {
    ...piece("\r\ntok\u001b[1Ben=\u001b[1A\u001b[1Gpassword=hunter22"),
    gap: { reason: "paused", bytes: null },
  });
  const screen = new Screen();
  await screen.write(store.read(RUN).map(({ body }) => body));
  expect(screen.lines()).toEqual([
    ...["progress 100%", "hello   world!"],
    "[Output is missing here: keeping output was paused]",
    ...["", "password=[hidden]", "   en="],
  ]);
  expect(screen.gaps).toBe(1);
  screen.dispose();
});

/** Stands in for the connection that phase 3 adds. Checks what it carries. */
class TestLink implements BatchLink {
  readonly account = "a";
  open = true;
  sent: BatchRequest[] = [];
  private listener: Parameters<BatchLink["listen"]>[0] | undefined;
  /** What the server says to each message. */
  answer: (message: BatchRequest) => BatchReply["type"][] = () => [
    ...(["batch_accepted", "batch_persisted"] as const),
  ];
  send(message: BatchRequest) {
    if (!this.open) return Promise.resolve(false);
    batchRequestSchema.parse(message);
    if (message.type === "batch")
      expect(message.digest).toBe(
        createHash("sha256")
          .update(`${message.kind}\n${message.body}`)
          .digest("hex"),
      );
    this.sent.push(message);
    for (const type of this.answer(message)) this.reply(message, type);
    return Promise.resolve(true);
  }
  reply(
    { id, digest }: Pick<BatchRequest, "id" | "digest">,
    type: BatchReply["type"],
    extra: { retryAfterMs?: number; reason?: string } = {},
  ) {
    const more =
      type === "batch_retry"
        ? { reason: "unavailable", retryAfterMs: 0 }
        : type === "batch_rejected"
          ? { reason: "conflict" }
          : {};
    const message = { v: 1, type, id, digest, ...more, ...extra };
    setImmediate(() => this.listener?.reply(message as BatchReply));
  }
  listen(listener: Parameters<BatchLink["listen"]>[0]) {
    this.listener = listener;
    return () => {
      this.listener = undefined;
    };
  }
  connection(open: boolean) {
    this.open = open;
    this.listener?.change();
  }
}

describe("delivery", () => {
  const fast = {
    ...{ acceptMs: 40, persistMs: 60, baseMs: 5, maxMs: 40 },
  } satisfies DeliveryOptions;
  function deliver(link: TestLink, options: DeliveryOptions = fast) {
    // The real clock, because these tests are about time.
    const store = new LogStore(home, Date.now, { gatherMs: 5 });
    const print = started(store);
    const delivery = new LogDelivery({ store, link, options });
    onTestFinished(() => {
      delivery.stop();
      store.close();
    });
    return {
      ...{ store, delivery },
      print: (text: string) => {
        print(text);
        delivery.wake();
      },
    };
  }
  const empty = (store: LogStore) =>
    vi.waitFor(
      () => {
        expect(store.totals().records).toBe(0);
      },
      { timeout: 5_000, interval: 5 },
    );
  const batches = (link: TestLink) =>
    link.sent.filter((message) => message.type === "batch");
  const questions = (link: TestLink) =>
    link.sent.filter((message) => message.type === "batch_status");
  const quiet = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms));

  test("deletes after proof of storage only", async () => {
    const link = new TestLink();
    link.answer = () => ["batch_accepted"];
    const { store, print } = deliver(link, { ...fast, persistMs: 5_000 });
    print("one");
    await quiet();
    expect(store.open()).toMatchObject([{ state: "accepted", failures: 0 }]);
    expect(link.sent).toHaveLength(1);
    const [message] = link.sent;
    if (!message) throw new Error("nothing sent");
    link.reply({ ...message, digest: "0".repeat(64) }, "batch_persisted");
    link.reply({ ...message, id: randomUUID() }, "batch_persisted");
    await quiet(30);
    expect(store.totals().batches).toBe(1);
    link.reply(message, "batch_persisted");
    await empty(store);
    expect(store.totals().persistedAt).toBeGreaterThan(0);
    // Neither answer can bring it back or touch the next one.
    print("two");
    link.reply(message, "batch_persisted");
    link.reply(message, "batch_unknown");
    await quiet(50);
    expect(store.open()).toMatchObject([{ state: "accepted" }]);
  });

  test("without acceptance it repeats the same bytes, later and later", async () => {
    const link = new TestLink();
    link.answer = () => [];
    const { store, print } = deliver(link);
    print("one");
    await vi.waitFor(() => {
      expect(store.totals().failures).toBeGreaterThanOrEqual(5);
    }, 5_000);
    const [first, ...rest] = batches(link);
    expect(rest.length).toBeGreaterThanOrEqual(4);
    for (const again of rest) expect(again).toEqual(first);
    // Told to the person, but neither given up nor deleted.
    expect(store.totals()).toMatchObject({ batches: 1, blocked: 0 });
    link.answer = () => ["batch_persisted"];
    await empty(store);
  });

  test("without proof of storage it asks, and only resends if told", async () => {
    const link = new TestLink();
    link.answer = () => ["batch_accepted"];
    const { store, print } = deliver(link);
    print("one");
    await vi.waitFor(() => {
      expect(questions(link).length).toBeGreaterThanOrEqual(3);
    }, 5_000);
    // A slow server is not given the same work again.
    expect(batches(link)).toHaveLength(1);
    link.answer = ({ type }) =>
      type === "batch_status" ? ["batch_unknown"] : ["batch_persisted"];
    await empty(store);
    const [first, second] = batches(link);
    expect(second).toEqual(first);
  });

  test("a lost confirmation is found by asking", async () => {
    const link = new TestLink();
    link.answer = ({ type }) =>
      type === "batch_status" ? ["batch_persisted"] : ["batch_accepted"];
    const { store, print } = deliver(link);
    print("one");
    await empty(store);
    expect(batches(link)).toHaveLength(1);
    expect(questions(link)).toHaveLength(1);
  });

  test("rests while offline, then asks first and never sends twice", async () => {
    const link = new TestLink();
    link.answer = () => ["batch_accepted"];
    const { store, print } = deliver(link, { ...fast, persistMs: 5_000 });
    print("one");
    await vi.waitFor(() => {
      expect(store.open()).toMatchObject([{ state: "accepted" }]);
    });
    link.connection(false);
    print("two");
    await quiet();
    expect(link.sent).toHaveLength(1);
    link.answer = () => ["batch_persisted"];
    link.connection(true);
    await empty(store);
    expect(link.sent.map(({ type }) => type)).toEqual([
      ...["batch", "batch_status", "batch"],
    ]);
  });

  test("waits as long as the server asks", async () => {
    const link = new TestLink();
    link.answer = () => [];
    const { store, print } = deliver(link, { ...fast, acceptMs: 5_000 });
    print("one");
    await vi.waitFor(() => {
      expect(link.sent).toHaveLength(1);
    });
    const [message] = link.sent;
    if (!message) throw new Error("nothing sent");
    link.answer = () => ["batch_persisted"];
    const asked = Date.now();
    link.reply(message, "batch_retry", { retryAfterMs: 300 });
    await empty(store);
    expect(Date.now() - asked).toBeGreaterThanOrEqual(295);
    expect(link.sent).toHaveLength(2);
  });

  test("a refused batch stops its stream alone and is not repeated", async () => {
    const link = new TestLink();
    link.answer = (message) =>
      message.type === "batch" && message.body.includes(SHARED)
        ? ["batch_rejected"]
        : ["batch_persisted"];
    const { store, delivery, print } = deliver(link);
    const other = started(store, OTHER, "00000000-0000-4000-8000-0000000000b2");
    print("refused");
    other("fine");
    delivery.wake();
    await vi.waitFor(() => {
      expect(store.totals()).toMatchObject({ blocked: 1, batches: 0 });
      expect(link.sent).toHaveLength(2);
    });
    print("more");
    await quiet(80);
    expect(link.sent).toHaveLength(2);
    // Still here for the person to see, not silently gone.
    expect(store.totals().records).toBe(2);
  });

  test("after a restart it asks about what was under way", async () => {
    const link = new TestLink();
    link.answer = () => ["batch_accepted"];
    const first = deliver(link, { ...fast, persistMs: 5_000 });
    first.print("one");
    await vi.waitFor(() => {
      expect(first.store.open()).toMatchObject([{ state: "accepted" }]);
    });
    first.delivery.stop();
    const next = new TestLink();
    next.answer = () => ["batch_persisted"];
    const second = new LogDelivery({
      ...{ store: first.store, link: next, options: fast },
    });
    await empty(first.store);
    second.stop();
    expect(next.sent.map(({ type }) => type)).toEqual(["batch_status"]);
  });

  test("many streams share a small number of batches under way", async () => {
    const link = new TestLink();
    link.answer = () => ["batch_accepted"];
    const { store, delivery } = deliver(link, { ...fast, persistMs: 5_000 });
    const ids = Array.from({ length: 9 }, () => randomUUID());
    for (const id of ids) started(store, id, randomUUID())("x");
    await quiet(30);
    delivery.wake();
    await quiet();
    expect(store.open()).toHaveLength(4);
    link.answer = () => ["batch_persisted"];
    for (const message of [...link.sent])
      link.reply(message, "batch_persisted");
    await empty(store);
    expect(new Set(batches(link).map(({ body }) => body)).size).toBe(9);
  });
});

test("folders and arguments of the receiver are checked", async () => {
  const { runCapture } = await import("../src/logs/receiver.ts");
  mkdirSync(join(home, "x"));
  expect(await runCapture([])).toBe(2);
  expect(await runCapture([home, "not-a-run"])).toBe(2);
});
