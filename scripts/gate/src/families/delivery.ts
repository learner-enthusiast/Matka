import { randomBytes } from "node:crypto";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { once } from "node:events";
import { connect, createServer, type AddressInfo, type Socket } from "node:net";
import { eq, schema } from "@matka/db/testing";
import type { AgentKind, InterventionDecision } from "@matka/protocol";
import { setTimeout as sleep } from "node:timers/promises";
import fc from "fast-check";
import { until } from "../../../../apps/server/test/helpers/device.ts";
import {
  buildHarness,
  disposableDatabase,
} from "../../../../apps/server/test/helpers/harness.ts";
import {
  askInput,
  bash,
  machine,
  spoken,
  type Machine,
} from "../../../../apps/server/test/helpers/machine.ts";
import { check, same, type Family } from "../family.ts";
import { nextAddress, wire, wireScenarios } from "./wire.ts";

/** The way between one machine and the server. It can be cut. */
async function link(port: number, localAddress: string) {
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

const ask = fc.record({
  machine: fc.nat({ max: 1 }),
  agent: fc.constantFrom<AgentKind>("claude_code", "codex"),
  what: fc.constantFrom("permission", "permission", "question", "reply"),
  /** What happens to this question. */
  fate: fc.constantFrom(
    "answer",
    "answer",
    "answer",
    "answer",
    "answer-twice",
    "answer-both",
    "terminal",
    "unremote",
    "untrack",
    "interrupt",
    "end",
  ),
  action: fc.constantFrom("approve", "deny"),
  text: fc.string({ unit: "grapheme", minLength: 1, maxLength: 30 }),
});
const scenarios = fc.record({
  kind: fc.constantFrom(
    "calm",
    "calm",
    "calm",
    "dropped",
    "cut-during-answer",
    "reordered",
    "restart",
  ),
  asks: fc.array(ask, { minLength: 1, maxLength: 3 }),
  order: fc.array(fc.nat({ max: 9 }), { minLength: 3, maxLength: 3 }),
});
type Ask = {
  machine: number;
  agent: AgentKind;
  what: string;
  fate: string;
  action: "approve" | "deny";
  text: string;
};

export const delivery: Family = {
  id: "delivery",
  title: "Answers on their way to the exact session, with races and outages",
  minimum: 2_000,
  environment:
    "Real PostgreSQL, HTTP, device WebSocket, daemons, local sockets and SQLite journals in memory-backed files. Hooks run the shipped code with payloads from the real agents. Codex's own server and Clerk are stand-ins.",
  database: true,
  async open() {
    const { database, cleanup } = await disposableDatabase();
    const harness = buildHarness(database);
    const server = await harness.listen();
    type Linked = { machine: Machine; link: Awaited<ReturnType<typeof link>> };
    const stalls = monitorEventLoopDelay({ resolution: 10 });
    stalls.enable();
    let machines: Linked[] = [];
    let used = 0;
    let owner = "";
    let api = harness.human(owner);
    const stop = async () => {
      const old = machines;
      machines = [];
      await Promise.all(
        old.map(async (one) => {
          await one.machine.stop();
          one.link.close();
        }),
      );
    };
    /** Machines and people have rate limits, so both are changed regularly. */
    const fleet = async () => {
      if (used++ % 25 === 0 || !machines.length) {
        await stop();
        owner = `owner${String(used)}`;
        api = harness.human(owner);
        machines = await Promise.all(
          [0, 1].map(async () => {
            const way = await link(server.port, nextAddress());
            return {
              link: way,
              machine: await machine(harness, way.origin, owner, {
                remote: { cooldownMs: 300 },
              }),
            };
          }),
        );
      }
      return machines;
    };
    async function run({
      kind,
      asks,
      order,
    }: {
      kind: string;
      asks: Ask[];
      order: number[];
    }) {
      const [first, second] = await fleet();
      if (!first || !second) throw new Error("No machines");
      const all = await Promise.all(
        asks.map(async (one, index) => {
          // Claude Code takes no messages, and Codex no answers to questions.
          const agent: AgentKind =
            one.what === "question"
              ? "claude_code"
              : one.what === "reply"
                ? "codex"
                : one.agent;
          const { machine: mine, link: way } = one.machine ? second : first;
          const session = await mine.session(agent);
          return {
            ...one,
            agent,
            mine,
            way,
            session,
            index,
            tag: randomBytes(4).toString("hex"),
          };
        }),
      );
      type One = (typeof all)[number];
      const command = (one: One) => bash(`run ${one.tag}`);
      const asked = await Promise.all(
        all.map(async (one) => {
          if (one.what === "reply") {
            one.mine.codex.idle.add(one.session);
            await one.mine.hook("codex", "Stop", one.session);
            return { one, output: undefined };
          }
          const output = one.mine.ask(
            one.agent,
            one.session,
            one.what === "question"
              ? askInput(`Which ${one.tag}?`)
              : command(one),
          );
          output.catch(() => undefined);
          return { one, output };
        }),
      );
      const viewOf = async ({ session }: One) =>
        (
          await api.interventions.list.query({ scope: "all", limit: 50 })
        ).items.find(({ agentSessionId }) => agentSessionId === session);
      const views = new Map<
        One,
        NonNullable<Awaited<ReturnType<typeof viewOf>>>
      >();
      for (const one of all)
        views.set(one, await until(() => viewOf(one), "question"));
      const answerOf = (one: One, action = one.action): InterventionDecision =>
        one.what === "permission"
          ? { kind: "permission", action }
          : one.what === "question"
            ? { kind: "question", answers: [`${one.tag} ${one.text}`] }
            : { kind: "reply", text: `${one.tag} ${one.text}` };
      const opposite = (one: One) =>
        one.action === "approve" ? "deny" : "approve";

      const queue =
        kind === "reordered"
          ? [...asked].sort(
              (a, b) => (order[a.one.index] ?? 0) - (order[b.one.index] ?? 0),
            )
          : asked;
      const accepted = new Map<One, InterventionDecision>();
      const act = async ({ one }: (typeof asked)[number]) => {
        const view = views.get(one);
        if (!view) throw new Error("No question");
        const decide = async (decision: InterventionDecision) => {
          const result = await api.interventions.decide.mutate({
            id: view.id,
            sessionId: view.sessionId,
            decision,
          });
          if (result.status === "recorded") {
            check(!accepted.has(one), "Two answers were recorded");
            accepted.set(one, decision);
          }
          return result.status;
        };
        const locally = () =>
          one.mine.hook(
            one.agent,
            one.what === "reply" ? "UserPromptSubmit" : "PostToolUse",
            one.session,
            one.what === "reply"
              ? { prompt: "local" }
              : {
                  ...(one.what === "question"
                    ? askInput(`Which ${one.tag}?`)
                    : command(one)),
                  tool_use_id: one.tag,
                },
          );
        const selector = { selector: { agent: one.agent, id: one.session } };
        switch (one.fate) {
          case "answer":
            same(await decide(answerOf(one)), "recorded", "The answer");
            break;
          case "answer-twice": {
            await decide(answerOf(one));
            const again = await decide(
              one.what === "permission"
                ? answerOf(one, opposite(one))
                : answerOf(one),
            );
            check(
              ["already_answered", "repeated"].includes(again),
              `The second answer: ${again}`,
            );
            break;
          }
          case "answer-both":
            // The terminal and the dashboard at the same time.
            await Promise.all([decide(answerOf(one)), locally()]);
            break;
          case "terminal":
            await locally();
            break;
          case "interrupt":
            await one.mine.hook(
              one.agent,
              one.agent === "codex" ? "Interrupt" : "Interrupt",
              one.session,
            );
            if (one.what === "reply")
              await one.mine.client.request("unremote", selector);
            break;
          case "end":
            await one.mine.hook(one.agent, "SessionEnd", one.session);
            break;
          default:
            await one.mine.client.request(
              one.fate as "unremote" | "untrack",
              selector,
            );
        }
      };
      if (kind === "cut-during-answer") {
        for (const { link: way } of machines) way.set(false);
        await Promise.all(queue.map(act));
        for (const { link: way } of machines) way.set(true);
      } else if (kind === "dropped") {
        const acting = Promise.all(queue.map(act));
        for (const { link: way } of machines) way.drop();
        await acting;
        for (const { link: way } of machines) way.drop();
      } else if (kind === "restart") {
        // The daemon may stop before, while or after an answer arrives.
        const acting = Promise.allSettled(queue.map(act));
        await sleep((order[0] ?? 0) * 3);
        for (const { machine: one } of machines) await one.restart();
        await acting;
      } else if (kind === "reordered") for (const one of queue) await act(one);
      else await Promise.all(queue.map(act));

      for (const { one, output } of asked) {
        const decision = accepted.get(one);
        const certain =
          kind !== "restart" &&
          (one.fate === "answer" || one.fate === "answer-twice");
        let reached: boolean;
        if (one.what === "reply") {
          const sent = () =>
            one.mine.codex.sent.filter(
              ({ threadId }) => threadId === one.session,
            );
          if (certain)
            await until(() => sent().length > 0, "message", 12_000).catch(
              async (error: unknown) => {
                const view = await api.interventions.get.query({
                  id: views.get(one)?.id ?? "",
                });
                const { remote } = await one.mine.client.request("status", {});
                const { devices } = schema;
                const [row] = await database.db
                  .select()
                  .from(devices)
                  .where(eq(devices.id, one.mine.deviceId));
                throw new Error(
                  `${String(error)}: ${view.state} ${view.reason ?? ""}, ${String(Date.now() - Date.parse(view.createdAt))} ms after it was offered, machine ${JSON.stringify(remote)}, idle ${String(one.mine.codex.idle.has(one.session))}, accepts ${String(row?.remoteAnswersEnabled)}, server has ${String(server.sockets.size())} connections`,
                );
              },
            );
          const texts = sent().map(({ text }) => text);
          check(texts.length <= 1, "A message was repeated");
          for (const text of texts)
            same({ kind: "reply", text }, decision, "Message");
          reached = texts.length === 1;
        } else {
          const given = spoken(await output);
          if (certain && !given) {
            // What the machine reports says why it gave up.
            await sleep(2_000);
            const view = await api.interventions.get.query({
              id: views.get(one)?.id ?? "",
            });
            throw new Error(
              `The answer did not arrive: ${one.agent} ${one.what} ${one.fate}, ${view.state} ${view.reason ?? ""}, hook: ${JSON.stringify(one.mine.gaveUp.get(one.session))}, longest stall ${String(Math.round(stalls.max / 1e6))} ms, ${String(Date.now() - Date.parse(view.createdAt))} ms after it was asked`,
            );
          }
          if (given) {
            check(decision, "An answer that nobody gave");
            same(
              given.behavior,
              decision.kind === "permission" && decision.action === "deny"
                ? "deny"
                : "allow",
              "Behavior",
            );
            if (decision.kind === "question")
              same(
                given.updatedInput?.answers,
                { [`Which ${one.tag}?`]: decision.answers[0] },
                "Text",
              );
          }
          reached = given !== undefined;
        }
        // The page ends up saying what really happened.
        const id = views.get(one)?.id ?? "";
        // A daemon that stops before the hook confirmed cannot know, and has to
        // say so. It must never claim that the answer did not arrive.
        const allowed = reached
          ? ["handed_off", ...(kind === "restart" ? ["uncertain"] : [])]
          : decision
            ? [
                "not_delivered",
                "uncertain",
                ...(one.what === "reply" ? ["handed_off"] : []),
              ]
            : ["cancelled"];
        const state = await until(
          async () => {
            const { state: now } = await api.interventions.get.query({ id });
            return (
              !["waiting", "submitted", "sent", "received"].includes(now) && now
            );
          },
          "final state",
          15_000,
        );
        check(
          allowed.includes(state),
          `${state} instead of ${allowed.join(" or ")}`,
        );
        const audit = await database.db
          .select()
          .from(schema.approvalAudit)
          .where(eq(schema.approvalAudit.pendingInputId, id));
        const count = (action: string) =>
          audit.filter((entry) => entry.action === action).length;
        same(
          [count("requested"), count("answered"), count("handed_off")],
          [1, decision ? 1 : 0, state === "handed_off" ? 1 : 0],
          "Audit",
        );
      }
      // Nobody else heard any of it.
      for (const { machine: one } of machines)
        for (const { threadId, text } of one.codex.sent) {
          const target = all.find(({ tag }) => text.startsWith(tag));
          if (target)
            same(threadId, target.session, "A message reached another session");
        }
      check(
        server.sockets.size() <= 2,
        "More than one connection for a machine",
      );
      await Promise.all(
        all.map((one) =>
          one.mine.client
            .request("untrack", {
              selector: { agent: one.agent, id: one.session },
            })
            .catch(() => undefined),
        ),
      );
    }
    const speak = wire(harness, server.origin);
    return {
      scenarios: fc.oneof(
        { weight: 4, arbitrary: scenarios },
        { weight: 1, arbitrary: wireScenarios },
      ),
      run: (scenario) =>
        scenario.kind === "wire"
          ? speak(scenario as never)
          : run(scenario as never),
      async close() {
        await stop();
        await server.close();
        await cleanup();
      },
    };
  },
};
