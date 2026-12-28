import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TerminalSanitizer } from "@matka/adapters";
import {
  terminalBodySchema,
  type Batch,
  type BatchReply,
  type BatchRequest,
} from "@matka/protocol";
import fc from "fast-check";
import type { LogLimits } from "../../../../../apps/cli/src/logs/store.ts";
import { check, same, type Family } from "../../family.ts";

// The compiled CLI, exactly as it is installed.
const dist = (path: string) =>
  new URL(`../../../../../apps/cli/dist/${path}`, import.meta.url).href;
const { LogDelivery } = (await import(
  dist("logs/delivery.js")
)) as typeof import("../../../../../apps/cli/src/logs/delivery.ts");
const { digestOf, LogStore } = (await import(
  dist("logs/store.js")
)) as typeof import("../../../../../apps/cli/src/logs/store.ts");

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const start = Date.parse("2026-01-01T00:00:00.000Z");
/** Lets the delivery take the step that a wake-up or an answer caused. */
const settle = async () => {
  for (let turn = 0; turn < 4; turn++)
    await new Promise((resolve) => setImmediate(resolve));
};

// Cleaning

const E = "\u001b";
/** Built here, so that no scanner takes them for real ones. */
const secrets = [
  "sk-ant-api03-" + "Ab1".repeat(12),
  "gh" + "p_" + "a1B2".repeat(9),
  "AK" + "IA" + "ABCDEFGH23456789",
] as const;
const words = [
  ...["plain", "größe", "日本語", "👩‍💻", "a\tb", "x".repeat(300), "50%"],
  ...["<b>&amp;</b>", "'; DROP TABLE x; --", "$(id)", "\\", "🇮🇳 é"],
];
const drawing = [
  ...[`${E}[31m`, `${E}[0m`, `${E}[1;38;5;208m`, `${E}[2K`, `${E}[3C`],
  ...[`${E}[1A`, `${E}[10;4H`, `${E}[?1049h`, `${E}[?25l`, `${E}7`, "\b"],
];
/** Each contains a word that must not be seen afterwards. */
const dangerous = [
  ...[`${E}]0;HIDDEN\u0007`, `${E}]52;c;HIDDEN${E}\\`, `${E}PHIDDEN${E}\\`],
  ...[
    `${E}]8;;https://HIDDEN/${E}\\`,
    `${E}_HIDDEN${E}\\`,
    `${E}^HIDDEN${E}\\`,
  ],
  ...[`${E}[6n`, `${E}[c`, `${E}[>4;1m`, `${E}[?2004h`, `${E}Z`, "\u0007"],
  ...["\u202e", "\u200f", "\u0000", "\u009b", `${E}[21t`, `${E}[5i`],
];
const pick = <T>(list: readonly T[]) => fc.nat({ max: list.length - 1 });
const cleaning = fc.record({
  kind: fc.constant("clean"),
  parts: fc.array(
    fc.oneof(
      { weight: 5, arbitrary: fc.tuple(fc.constant("word"), pick(words)) },
      { weight: 3, arbitrary: fc.tuple(fc.constant("draw"), pick(drawing)) },
      { weight: 3, arbitrary: fc.tuple(fc.constant("bad"), pick(dangerous)) },
      { weight: 1, arbitrary: fc.tuple(fc.constant("key"), pick(secrets)) },
      { weight: 3, arbitrary: fc.tuple(fc.constant("line"), fc.nat(1)) },
    ),
    { minLength: 1, maxLength: 16 },
  ),
  /** Where the bytes are divided, also inside of characters and escapes. */
  cuts: fc.array(fc.integer({ min: 1, max: 40 }), {
    minLength: 1,
    maxLength: 8,
  }),
  columns: fc.constantFrom(40, 80, 200),
});
type Cleaning = typeof cleaning extends fc.Arbitrary<infer T> ? T : never;

/** Written from the documents: what may still be there, one by one. */
const allowed =
  /\u001b(?:\[[\d;:]*m|\[[\d;]*[@A-HJKLMPSTXdfr]|\[[su]|\[\?(?:7|25|47|1047|1048|1049|2026)[hl]|[78DEMc]|\([0B])/gu;
function clean({ parts, cuts, columns }: Cleaning) {
  const source = { word: words, draw: drawing, bad: dangerous, key: secrets };
  const text = parts
    .map(([kind, n]) =>
      kind === "line"
        ? n
          ? "\r\n"
          : " "
        : // A key stands alone, as it would in real output.
          kind === "key"
          ? ` ${source.key[n] ?? ""} `
          : (source[kind as "word"][n] ?? ""),
    )
    .join("");
  const input = new TextEncoder().encode(text);
  const whole = new TerminalSanitizer(columns);
  const expected = whole.push(input) + whole.end();
  const divided = new TerminalSanitizer(columns);
  let result = "";
  for (let at = 0, n = 0; at < input.length; n++) {
    const size = cuts[n % cuts.length] ?? 1;
    result += divided.push(input.subarray(at, at + size));
    at += size;
  }
  result += divided.end();
  same(result, expected, "Dividing the bytes changed the text");
  const rest = result.replace(allowed, "");
  check(!rest.includes(E), "An escape is left: " + JSON.stringify(rest));
  check(
    !/[\u0000-\u0007\u000b\u000c\u000e-\u001f\u007f-\u009f\u200f\u202e]/u.test(
      rest,
    ),
    "A control character is left",
  );
  check(!result.includes("HIDDEN/"), "A link is left");
  for (const secret of secrets)
    check(!rest.includes(secret), "A secret is left");
  // Ordinary text stays when nothing next to it can change its meaning.
  if (parts.every(([kind]) => kind === "word" || kind === "line"))
    same(rest, text, "Ordinary text changed");
}

// One deadline, just before, at and just after it

const deadline = fc.record({
  kind: fc.constant("deadline"),
  after: fc.constantFrom("sent", "accepted", "asked", "told to wait"),
  ms: fc.oneof(
    fc.constantFrom(0, 1, 4_999, 5_000, 5_001, 29_999, 30_000, 30_001, 60_000),
    fc.integer({ min: 0, max: 70_000 }),
  ),
  failures: fc.nat({ max: 9 }),
  jitter: fc.constantFrom(0, 0.001, 0.25, 0.5, 0.999),
  /** What the server asked for, if it did. */
  serverMs: fc.constantFrom(0, 1, 500, 45_000, 60_000, 90_000),
  restart: fc.boolean(),
});
type Deadline = typeof deadline extends fc.Arbitrary<infer T> ? T : never;

/** The connection to a server that the scenario plays itself. */
class Wire {
  readonly account = "account";
  open = true;
  readonly messages: BatchRequest[] = [];
  private readonly listeners = new Set<{
    reply: (message: BatchReply) => void;
    change: () => void;
  }>();
  send(message: BatchRequest) {
    if (this.open) this.messages.push(message);
    return Promise.resolve(this.open);
  }
  listen(listener: {
    reply: (message: BatchReply) => void;
    change: () => void;
  }) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  reply(message: BatchReply) {
    for (const { reply } of this.listeners) reply(message);
  }
  set(open: boolean) {
    this.open = open;
    this.messages.length = 0;
    for (const { change } of this.listeners) change();
  }
}
const answerTo = ({ id, digest }: { id: string; digest: string }) => ({
  ...{ v: 1 as const, id, digest },
});

async function deadlineScenario(scenario: Deadline, home: string) {
  const { after, ms, failures, jitter, serverMs, restart } = scenario;
  let now = start;
  let store = new LogStore(home, () => now);
  const wire = new Wire();
  const begin = () =>
    new LogDelivery({
      ...{ store, link: wire, now: () => now, monotonic: () => now },
      random: () => jitter,
    });
  let delivery = begin();
  const pass = async (more: number) => {
    now += more;
    delivery.wake();
    await settle();
  };
  /** Its own words of the documented rule: full jitter, 60 seconds at most. */
  const pause = (times: number) =>
    Math.ceil(jitter * Math.min(60_000, 1_000 * 2 ** times));
  try {
    store.keep(uuid(1), { columns: 80, rows: 24 });
    store.claim(uuid(1), "receiver", 1);
    store.agree({
      ...{ run: uuid(1), generation: 1, shared: uuid(2) },
      account: wire.account,
    });
    store.append(uuid(1), "receiver", {
      ...{ text: "one line\r\n", received: 10, generation: 1 },
    });
    await pass(500);
    const [batch] = wire.messages.splice(0);
    if (batch?.type !== "batch") throw new Error("Nothing was sent");
    for (let n = 0; n < failures; n++) store.delayed(batch.id);
    const row = () => store.batch(batch.id);
    const who = answerTo(batch);
    let until = 5_000;
    if (after === "told to wait") {
      wire.reply({
        ...{ ...who, type: "batch_retry", reason: "unavailable" },
        retryAfterMs: serverMs,
      });
      until = Math.max(serverMs, pause(failures));
    } else if (after !== "sent") {
      wire.reply({ ...who, type: "batch_accepted", retryAfterMs: serverMs });
      until = Math.max(30_000, serverMs);
    }
    await settle();
    let failed = failures + (after === "told to wait" ? 1 : 0);
    if (after === "asked") {
      await pass(until);
      same(
        wire.messages.splice(0).map(({ type }) => type),
        ["batch_status"],
        "After 30 seconds it asks and does not send again",
      );
      failed += 1;
      until = 5_000;
    }
    same(row()?.failures, failed, "Failures before");
    if (restart) {
      // A new process knows only what was stored, and asks at once.
      delivery.stop();
      store.close();
      store = new LogStore(home, () => now);
      delivery = begin();
      await pass(0);
      const [first] = wire.messages.splice(0);
      if (after === "told to wait")
        same(first?.type, until ? undefined : "batch", "After a restart");
      else {
        same(first?.type, "batch_status", "After a restart");
        until = 5_000;
      }
      if (first?.type === "batch") return;
    }
    await pass(ms);
    const said = wire.messages.splice(0);
    same(row()?.digest, batch.digest, "The batch left without a receipt");
    if (ms < until) {
      same(said, [], "Too early");
      same(row()?.failures, failed, "Counted too early");
      return;
    }
    if (after === "told to wait") {
      same(said, [batch], "The same batch again");
      return;
    }
    if (after === "accepted" && !restart) {
      same(
        said.map(({ type }) => type),
        ["batch_status"],
        "The server has it, so it is not sent again",
      );
      same(row()?.failures, failed + 1, "Failures");
      return;
    }
    // Nobody answered. It waits a random while and then sends the same again.
    same(row()?.failures, failed + 1, "Failures");
    const wait = pause(failed);
    if (wait) {
      same(said, [], "No pause");
      await pass(wait - 1);
      same(wire.messages.splice(0), [], "Too early after the pause");
      await pass(1);
      said.push(...wire.messages.splice(0));
    } else if (!said.length) {
      await pass(1);
      said.push(...wire.messages.splice(0));
    }
    same(said, [batch], "The same batch again");
  } finally {
    delivery.stop();
    store.close();
  }
}

// Two runs, a careless network and a server that is right

const answers = [
  ...["store", "store", "store", "accept", "store without a word"],
  ...["lose", "busy", "wrong digest", "again"],
] as const;
const delivery = fc.record({
  kind: fc.constant("delivery"),
  small: fc.boolean(),
  jitter: fc.constantFrom(0, 0.3, 0.999),
  steps: fc.array(
    fc.oneof(
      {
        weight: 5,
        arbitrary: fc.record({
          do: fc.constant("print"),
          run: fc.nat({ max: 1 }),
          size: fc.constantFrom(1, 12, 300, 5_000),
        }),
      },
      {
        weight: 6,
        arbitrary: fc.record({
          do: fc.constant("answer"),
          how: fc.constantFrom(...answers),
        }),
      },
      {
        weight: 4,
        arbitrary: fc.record({
          do: fc.constant("wait"),
          ms: fc.constantFrom(
            500,
            4_999,
            5_001,
            30_001,
            61_000,
            9 * 86_400_000,
          ),
        }),
      },
      {
        weight: 2,
        arbitrary: fc.record({
          do: fc.constantFrom("crash", "cut", "connect", "work", "redis lost"),
        }),
      },
      {
        weight: 1,
        arbitrary: fc.record({
          do: fc.constantFrom("end", "withdraw", "refuse"),
          run: fc.nat({ max: 1 }),
        }),
      },
    ),
    { minLength: 5, maxLength: 30 },
  ),
});
type Delivery = typeof delivery extends fc.Arbitrary<infer T> ? T : never;

/** What the documents promise about the server, in a few lines. */
class Server {
  readonly stored = new Map<string, string>();
  readonly queued = new Map<string, Batch>();
  private readonly next = new Map<string, number>();
  readonly output = new Map<string, { text: string; lost: number }>();
  store(batch: Batch) {
    this.queued.delete(batch.id);
    const known = this.stored.get(batch.id);
    if (known !== undefined) {
      same(known, batch.digest, "The same ID with other content");
      return;
    }
    same(digestOf(batch), batch.digest, "Digest");
    const { runId, records } = terminalBodySchema.parse(JSON.parse(batch.body));
    const run = this.output.get(runId) ?? { text: "", lost: 0 };
    for (const record of records) {
      same(record.seq, this.next.get(runId) ?? 1, "A record out of order");
      this.next.set(runId, record.seq + 1);
      if (record.kind === "output") run.text += record.text;
      if (record.kind === "gap") run.lost += record.bytes ?? 0;
    }
    this.output.set(runId, run);
    this.stored.set(batch.id, batch.digest);
  }
}

async function deliveryScenario(scenario: Delivery, home: string) {
  const { small, jitter, steps } = scenario;
  const limits: Partial<LogLimits> = small ? { outgoingBytes: 12_000 } : {};
  let now = start;
  let serial = 0;
  let store = new LogStore(home, () => now, limits);
  const wire = new Wire();
  const server = new Server();
  const begin = () =>
    new LogDelivery({
      ...{ store, link: wire, now: () => now, monotonic: () => now },
      random: () => jitter,
    });
  let sender = begin();
  const runs = [0, 1].map((n) => ({
    ...{ id: uuid(10 + n), shared: uuid(20 + n), receiver: `r${String(n)}` },
    ...{ printed: "", state: "open" },
  }));
  for (const { id, shared, receiver } of runs) {
    store.keep(id, { columns: 80, rows: 24 });
    store.claim(id, receiver, 1);
    store.agree({ run: id, generation: 1, shared, account: wire.account });
  }
  const sharedBy = (body: string) =>
    runs.find(({ shared }) => body.includes(shared));
  const wake = async () => {
    sender.wake();
    await settle();
  };
  const replies: BatchReply[] = [];
  const reply = (message: BatchReply) => {
    replies.push(message);
    wire.reply(message);
  };
  function answer(how: (typeof answers)[number], message: BatchRequest) {
    const who = answerTo(message);
    if (how === "lose") return;
    if (how === "wrong digest") {
      wire.reply({ ...who, type: "batch_persisted", digest: "0".repeat(64) });
      return;
    }
    if (how === "again") {
      // An old answer comes late, out of order and twice.
      for (const old of replies.slice(-3).reverse()) wire.reply(old);
      return;
    }
    if (message.type === "batch_status") {
      if (server.stored.has(message.id))
        reply({ ...who, type: "batch_persisted" });
      else if (server.queued.has(message.id))
        reply({ ...who, type: "batch_accepted" });
      else reply({ ...who, type: "batch_unknown" });
      return;
    }
    if (how === "busy") {
      reply({
        ...who,
        type: "batch_retry",
        reason: "unavailable",
        retryAfterMs: 700,
      });
      return;
    }
    if (how === "accept") {
      server.queued.set(message.id, message);
      reply({ ...who, type: "batch_accepted" });
      return;
    }
    server.store(message);
    if (how === "store") reply({ ...who, type: "batch_persisted" });
  }
  /** Nothing is ever only in the air: it is here, or the server has it. */
  function nothingIsLost() {
    for (const run of runs) {
      if (run.state === "gone") continue;
      const there = server.output.get(run.shared) ?? { text: "", lost: 0 };
      if (!there.lost)
        check(run.printed.startsWith(there.text), "Other text than printed");
      if (there.text.length + there.lost < run.printed.length)
        check(
          (store.upload(run.id)?.lost ?? 0) > 0 || store.totals().records > 0,
          "Output is neither here nor there",
        );
    }
  }
  try {
    for (const step of steps) {
      const run = runs["run" in step ? step.run : 0];
      if (!run) throw new Error("No run");
      if (step.do === "print") {
        // Eight characters name each piece, so a repetition would be seen.
        const text = String(++serial)
          .padStart(7, "0")
          .concat(".")
          .repeat(Math.ceil(step.size / 8));
        const added = store.append(run.id, run.receiver, {
          ...{ text, received: text.length, generation: 1 },
        });
        same(added?.uploading, run.state === "open", "Taking output");
        if (run.state === "open") run.printed += text;
      } else if (step.do === "answer") {
        const message = wire.messages.shift();
        if (message) answer(step.how, message);
      } else if (step.do === "wait") now += step.ms;
      else if (step.do === "crash") {
        // Nothing is written first. What was stored must still be there.
        sender.stop();
        store.close();
        wire.messages.length = 0;
        store = new LogStore(home, () => now, limits);
        sender = begin();
      } else if (step.do === "cut" || step.do === "connect")
        wire.set(step.do === "connect");
      else if (step.do === "work")
        for (const batch of [...server.queued.values()]) {
          server.store(batch);
          reply({ ...answerTo(batch), type: "batch_persisted" });
        }
      else if (step.do === "redis lost") server.queued.clear();
      else if (step.do === "end") {
        store.complete(run.shared);
        if (run.state === "open") run.state = "ended";
      } else if (step.do === "withdraw") {
        store.withdraw(run.shared);
        run.state = "gone";
      } else {
        const index = wire.messages.findIndex(
          (one) => one.type === "batch" && sharedBy(one.body) === run,
        );
        const [message] = index < 0 ? [] : wire.messages.splice(index, 1);
        if (message) {
          reply({
            ...{ ...answerTo(message), type: "batch_rejected" },
            reason: "conflict",
          });
          run.state = "gone";
          check(store.batch(message.id), "What was refused is not kept");
        }
      }
      await wake();
      nothingIsLost();
    }
    // From now on everything works. All of it has to arrive, once.
    for (const { id } of runs) store.finish(id);
    for (const batch of [...server.queued.values()]) server.store(batch);
    wire.set(true);
    for (let turn = 0; turn < 400 && store.totals().streams; turn++) {
      now += 61_000;
      await wake();
      for (const message of wire.messages.splice(0)) answer("store", message);
      await settle();
    }
    for (const run of runs) {
      if (run.state === "gone") continue;
      const there = server.output.get(run.shared) ?? { text: "", lost: 0 };
      if (!small) same(there.lost, 0, "Lost without need");
      same(
        there.text.length + there.lost,
        run.printed.length,
        "What arrived and what is missing",
      );
      if (!there.lost) same(there.text, run.printed, "Text");
    }
    const left = store.totals();
    same([left.streams, left.batches], [0, 0], "Left behind");
  } finally {
    sender.stop();
    store.close();
  }
}

export const output: Family = {
  id: "output",
  title: "Terminal output: cleaning, the local store, deadlines and delivery",
  minimum: 1_200,
  environment:
    "Real: the shipped cleaner, SQLite files, delivery and its deadlines, reopening without shutdown. Simulated: the clock, tmux, the network and the server",
  database: false,
  open() {
    const root = mkdtempSync(join(tmpdir(), "matka-gate-output-"));
    let serial = 0;
    return {
      scenarios: fc.oneof(
        { weight: 5, arbitrary: delivery },
        { weight: 4, arbitrary: deadline },
        { weight: 3, arbitrary: cleaning },
      ),
      async run(scenario) {
        if (scenario.kind === "clean") {
          clean(scenario as unknown as Cleaning);
          return;
        }
        const home = mkdtempSync(join(root, `${String(++serial)}-`));
        try {
          if (scenario.kind === "deadline")
            await deadlineScenario(scenario as unknown as Deadline, home);
          else await deliveryScenario(scenario as unknown as Delivery, home);
        } finally {
          rmSync(home, { recursive: true, force: true });
        }
      },
      close: () => {
        rmSync(root, { recursive: true, force: true });
      },
    };
  },
};
