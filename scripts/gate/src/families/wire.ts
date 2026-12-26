import { once } from "node:events";
import { connect, createServer, type AddressInfo, type Socket } from "node:net";
import type { ServerFrame } from "@matka/protocol";
import fc from "fast-check";
import {
  connectSocket,
  device,
  until,
} from "../../../../apps/server/test/helpers/device.ts";
import type { buildHarness } from "../../../../apps/server/test/helpers/harness.ts";
import { check, same } from "../family.ts";

export const wireScenarios = fc.record({
  kind: fc.constant("wire"),
  asks: fc.integer({ min: 1, max: 3 }),
  steps: fc.array(
    fc.record({
      do: fc.constantFrom(
        ...(["decide", "decide", "sync", "close", "reconnect", "bad"] as const),
      ),
      question: fc.nat({ max: 11 }),
      action: fc.constantFrom("approve" as const, "deny" as const),
    }),
    { minLength: 1, maxLength: 7 },
  ),
});
type Wire = typeof wireScenarios extends fc.Arbitrary<infer T> ? T : never;

const SOME = "6b0c4a52-7a5d-4b0e-9c62-0e8a6f0f5b11";
const malformed: (string | Buffer)[] = [
  ...["", "{", "null", "[]", '"sync"', "\u0000"],
  JSON.stringify({ v: 2, type: "sync", ids: [] }),
  JSON.stringify({ v: 1, type: "sync", ids: ["x"] }),
  JSON.stringify({ v: 1, type: "sync", ids: [SOME], token: "x" }),
  JSON.stringify({ v: 1, type: "decision", id: SOME }),
  JSON.stringify({ v: 1, type: "sync", ids: Array(33).fill(SOME) }),
  Buffer.from(JSON.stringify({ v: 1, type: "sync", ids: [SOME] })),
];

/**
 * An address of its own for each machine, as in real life. The server limits
 * connections by address. Linux answers for all of 127.0.0.0/8.
 */
let addresses = 0;
export const nextAddress = () => {
  const n = ++addresses;
  return `127.1.${String((n >> 8) & 255)}.${String(n & 255)}`;
};

/** The way between one machine and the server. It can be cut. */
export async function link(port: number, localAddress: string) {
  const open = new Set<Socket>();
  let up = true;
  const server = createServer((from) => {
    if (!up) {
      from.destroy();
      return;
    }
    const to = connect({ port, host: "127.0.0.1", localAddress });
    const end = () => {
      from.destroy();
      to.destroy();
      open.delete(from);
    };
    open.add(from);
    for (const side of [from, to]) side.on("error", end).on("close", end);
    from.pipe(to).pipe(from);
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const cut = () => {
    for (const socket of [...open]) socket.destroy();
  };
  return {
    origin: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`,
    /** Drops every connection, which may be made again at once. */
    drop: cut,
    set(value: boolean) {
      up = value;
      if (!up) cut();
    },
    close() {
      cut();
      server.close();
    },
  };
}

/** A machine that speaks the socket contract itself, also wrongly. */
export function wire(harness: ReturnType<typeof buildHarness>, origin: string) {
  const foreign = device(harness, "stranger").then(async (one) => {
    await one.remote(true);
    return one.ask({ ttlSeconds: 3_600 });
  });
  let address = "";
  let speaker!: Awaited<ReturnType<typeof device>>;
  let used = 0;
  return async ({ asks, steps }: Wire) => {
    // Machines may connect only so often each minute.
    if (used++ % 5 === 0) {
      speaker = await device(harness, `speaker${String(used)}`);
      await speaker.remote(true);
      address = nextAddress();
    }
    const person = harness.human(`speaker${String(used - ((used - 1) % 5))}`);
    const questions = await Promise.all(
      Array.from({ length: asks }, async () => ({
        ...(await speaker.ask()),
        state: "waiting" as "waiting" | "answered" | "closed" | "settled",
        action: undefined as string | undefined,
      })),
    );
    const other = await foreign;
    const open = () => connectSocket(origin, speaker.token, {}, address);
    let socket = await open();
    const heard: ServerFrame[] = [];
    const reconnect = async () => {
      heard.push(...socket.frames);
      socket.close();
      socket = await open();
    };
    for (const step of steps) {
      const question = questions[step.question % asks];
      if (!question) continue;
      const { id, runId } = question;
      if (step.do === "decide") {
        const { status } = await person.interventions.decide.mutate({
          ...{ id, sessionId: runId },
          decision: { kind: "permission", action: step.action },
        });
        const expected =
          question.state === "waiting"
            ? "recorded"
            : question.state === "closed"
              ? "cancelled"
              : question.action === step.action
                ? "repeated"
                : "already_answered";
        same(status, expected, "Decision");
        if (status !== "recorded") continue;
        question.state = "answered";
        question.action = step.action;
        // It comes without being asked for again.
        await until(
          () => socket.decisions().some((frame) => frame.id === id),
          "pushed answer",
        );
      } else if (step.do === "close") {
        await speaker.report({
          ...{ id, outcome: "closed", reason: "answered_locally" },
        });
        if (question.state === "waiting") question.state = "closed";
        else if (question.state === "answered") question.state = "settled";
      } else if (step.do === "reconnect") await reconnect();
      else if (step.do === "sync") socket.sync([id, id]);
      else {
        socket.socket.send(malformed[step.question % malformed.length] ?? "");
        same(await until(() => socket.closed(), "closing"), 4400, "Close code");
        await reconnect();
      }
    }
    await reconnect();
    socket.sync([...questions.map(({ id }) => id), other.id]);
    const told = (of: string) =>
      socket.frames.flatMap((frame) =>
        "id" in frame && frame.id === of
          ? [frame.type === "closed" ? frame.status : frame.type]
          : [],
      );
    // Frames keep the order of the request, so this one is the last.
    await until(() => told(other.id).length, "last frame");
    same(told(other.id), ["unknown"], "Another machine's question");
    const expected = {
      ...{ waiting: [], answered: ["decision"] },
      ...{ closed: ["cancelled"], settled: [] },
    };
    for (const { id, state } of questions)
      same(told(id), expected[state], `Frames of a question that is ${state}`);
    const deliveries = [...heard, ...socket.frames].filter(
      (frame) => frame.type === "decision",
    );
    for (const { id, runId, decision } of deliveries) {
      const question = questions.find((one) => one.id === id);
      check(question, "A foreign answer");
      same(
        [runId, decision],
        [question.runId, { kind: "permission", action: question.action }],
        "Answer",
      );
    }
    same(
      new Set(deliveries.map(({ deliveryId }) => deliveryId)).size,
      deliveries.length,
      "Delivery IDs",
    );
    socket.close();
    await Promise.all(questions.map(({ runId }) => speaker.end(runId)));
  };
}
