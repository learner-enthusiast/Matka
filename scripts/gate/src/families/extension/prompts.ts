import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { DecideInput, InterventionRequest } from "@matka/protocol";
import fc from "fast-check";
import {
  buildHarness,
  disposableDatabase,
} from "../../../../../apps/server/test/helpers/harness.ts";
import {
  linkSocket,
  type Command,
} from "../../../../../apps/server/test/helpers/link.ts";
import {
  question,
  until,
} from "../../../../../apps/server/test/helpers/device.ts";
import { check, same, type Family } from "../../family.ts";
import {
  agents,
  allScopes,
  device,
  everything,
  failure,
  nothing,
  permission,
  type Agent,
  type Device,
} from "../mcp/world.ts";

const some = <T extends string>(...values: T[]) => fc.constantFrom(...values);
const index = (max: number) => fc.nat({ max });

/** Text that must arrive as it is, whatever a shell or SQL would make of it. */
const texts = [
  ...["run the tests", "stop, and explain first", "größer 日本語 👩‍💻"],
  ...["'; DROP TABLE sessions; --", "$(touch made) `id` && ls", "a\nb\n\nc"],
  ...["<script>alert(1)</script>", '{"decision":"approve"}', "x".repeat(8_000)],
  ...["approve", "%s %d \\n \\u001b[A", "/tmp/../etc/passwd"],
] as const;

const whos = [
  ...["owner", "owner", "agent", "agent"],
  ...["stranger", "agent without the right", "agent of another machine"],
  ...["revoked agent"],
] as const;
type Who = (typeof whos)[number];
const decide = {
  who: fc.constantFrom(...whos),
  /** Which of the two possible answers. */
  answer: index(1),
  /** What it is sent as: mostly what was asked for. */
  as: fc.oneof(
    { weight: 6, arbitrary: some("the right kind") },
    { weight: 1, arbitrary: some("another kind", "another session") },
  ),
};
const scenarios = fc.record({
  kind: some("route"),
  places: fc.array(
    fc.record({
      machine: index(1),
      /** Claude Code or Codex, each a session of its own. */
      run: index(1),
      wants: some("prompt", "prompt", "prompt", "permission", "text"),
    }),
    { minLength: 1, maxLength: 5 },
  ),
  text: index(texts.length - 1),
  connected: fc.tuple(fc.boolean(), fc.boolean()),
  steps: fc.array(
    fc.oneof(
      {
        weight: 6,
        arbitrary: fc.record({
          ...{ do: some("decide"), place: index(4), ...decide },
        }),
      },
      {
        weight: 1,
        arbitrary: fc.record({
          ...{ do: some("race"), place: index(4) },
          by: fc.array(fc.tuple(some("owner", "agent"), index(1)), {
            minLength: 2,
            maxLength: 5,
          }),
        }),
      },
      {
        weight: 4,
        arbitrary: fc.record({
          ...{ do: some("report"), place: index(4) },
          own: fc.oneof(
            { weight: 5, arbitrary: fc.constant(true) },
            { weight: 1, arbitrary: fc.constant(false) },
          ),
          outcome: some(
            ...["received", "received", "handed_off"],
            ...["uncertain", "closed"],
          ),
        }),
      },
      {
        weight: 4,
        arbitrary: fc.record({
          ...{ do: some("cut", "connect", "connect"), machine: index(1) },
          /** Whether the machine still knows what it asked. */
          asks: fc.boolean(),
        }),
      },
      {
        weight: 1,
        arbitrary: fc.record({
          do: some("off", "on", "end"),
          machine: index(1),
          run: index(1),
        }),
      },
    ),
    { minLength: 3, maxLength: 14 },
  ),
});
type Scenario = typeof scenarios extends fc.Arbitrary<infer T> ? T : never;
type Decision = DecideInput["decision"];
type Outcome = "received" | "handed_off" | "uncertain" | "closed";

const requests: Record<string, InterventionRequest> = {
  permission,
  ...{ question, reply: { kind: "reply" }, prompt: { kind: "prompt" } },
};
const kinds = Object.keys(requests);
/** The two answers to a question of this kind. */
function answersTo(kind: string, text: string): [Decision, Decision] {
  if (kind === "permission")
    return [
      { kind, action: "approve" },
      { kind, action: "deny" },
    ];
  if (kind === "question")
    return [
      { kind, answers: ["Red"] },
      { kind, answers: ["Something else"] },
    ];
  const spoken = kind === "reply" ? "reply" : "prompt";
  return [
    { kind: spoken, text },
    { kind: spoken, text: "another message" },
  ];
}
/** Agents may send less at once than people. */
const isTooLong = (decision: Decision) =>
  "text" in decision && decision.text.length > 4_000;
const toolOf = (decision: Decision) => {
  if (decision.kind === "permission")
    return { tool: decision.action + "_input", args: {} };
  if (decision.kind === "question")
    return { tool: "reply_to_input", args: { answers: decision.answers } };
  if (decision.kind === "command")
    return { tool: "run_command", args: { command: decision.command } };
  return {
    tool: decision.kind === "reply" ? "reply_to_input" : "send_prompt",
    args: { text: decision.text },
  };
};

type Place = {
  id: string;
  kind: string;
  machine: number;
  run: number;
  runId: string;
  answers: [Decision, Decision];
  state: "waiting" | "answered" | "closed";
  answer?: Decision;
  received: boolean;
  handedOff: boolean;
  fate?: "uncertain" | "not_delivered";
  attempts: number;
};

async function open() {
  const { database, cleanup } = await disposableDatabase();
  const harness = buildHarness(database);
  // The limits have scenarios of their own elsewhere.
  const server = await harness.listen({
    ...{ refusalsPerAddress: 1e9, connectionsPerMinute: 1e9 },
  });
  const clients = agents(harness, server.origin);
  let used = 0;
  let people = 0;
  type Cast = {
    owner: string;
    machines: Device[];
    agents: Record<
      Exclude<Who, "owner" | "stranger" | "agent without the right">,
      Agent
    > & {
      /** Each has all rights but two, and is asked to use one of those. */
      "agent without the right": { message: Agent; answer: Agent };
    };
  };
  let cast!: Cast;
  /** People and connections have limits, so they change regularly. */
  async function next() {
    if (used++ % 6) return cast;
    await clients.hangUp();
    const owner = `steered${String(++people)}`;
    const machines = [
      await device(harness, owner),
      await device(harness, owner),
    ];
    const revoked = await clients.agent(owner);
    await harness
      .human(owner)
      .connections.revoke.mutate({ connectionId: revoked.connection.id });
    const without = (missing: RegExp) =>
      clients.agent(owner, {
        access: everything,
        scopes: allScopes.filter((scope) => !missing.test(scope)),
      });
    cast = {
      ...{ owner, machines },
      agents: {
        agent: await clients.agent(owner, { access: everything }),
        "agent without the right": {
          message: await without(/prompts:send|:approve/u),
          answer: await without(/:reply|:deny/u),
        },
        "agent of another machine": await clients.agent(owner, {
          access: {
            ...nothing,
            devices: [
              { deviceId: machines[0]?.deviceId ?? "", futureRuns: true },
            ],
          },
        }),
        "revoked agent": revoked,
      },
    };
    return cast;
  }

  async function run(scenario: Scenario) {
    const { owner, machines, agents: helpers } = await next();
    const text = texts[scenario.text] ?? "";
    const api = harness.human(owner);
    const remote = [true, true];
    const ended = new Set<string>();
    const runs = new Map<string, string>();
    const places: Place[] = [];
    await Promise.all(machines.map((one) => one.remote(true)));
    for (const { machine, run: which, wants } of scenario.places) {
      const one = machines[machine];
      if (!one) continue;
      const key = `${String(machine)}-${String(which)}`;
      const runId =
        runs.get(key) ?? (await one.run(which ? "codex" : "claude_code"));
      runs.set(key, runId);
      const kind = wants === "text" ? (which ? "reply" : "question") : wants;
      const { id } = await one.ask({
        ...{ runId, request: requests[kind] ?? permission, ttlSeconds: 600 },
      });
      places.push({
        ...{ id, kind, machine, run: which, runId },
        ...{ answers: answersTo(kind, text), state: "waiting" },
        ...{ received: false, handedOff: false, attempts: 0 },
      });
    }

    const lines: (Line | undefined)[] = [undefined, undefined];
    const all: Line[] = [];
    /** Given to a machine again until it confirms, or until it is no use. */
    const waits = (place: Place) =>
      place.state === "answered" &&
      !place.received &&
      !place.fate &&
      !ended.has(place.runId);
    /** What the machine hears of it when it asks, or when it has to know. */
    function told(place: Place): "command" | "closed" | undefined {
      if (place.state === "waiting") return undefined;
      if (place.state === "closed") return "closed";
      if (ended.has(place.runId) || !remote[place.machine]) return "closed";
      return place.handedOff || place.fate ? undefined : "command";
    }
    async function expect(line: Line, place: Place) {
      const count = (line.expected.get(place.id) ?? 0) + 1;
      line.expected.set(place.id, count);
      place.attempts++;
      await until(
        () =>
          line.link
            .commands()
            .filter(({ command }) => command.commandId === place.id).length >=
          count,
        "a command for the machine",
      );
    }
    async function connect(machine: number, asks: boolean) {
      const one = machines[machine];
      if (!one) return;
      const link = await linkSocket(server.origin, one.token);
      same(link.refused(), undefined, "Connecting");
      // The older connection of this machine ends, so it hears nothing more.
      const line: Line = { link, expected: new Map(), machine };
      lines[machine] = line;
      all.push(line);
      const mine = places.filter((place) => place.machine === machine);
      const foreign = places.find((place) => place.machine !== machine);
      // Nobody knows the last one, so its answer shows that the list is done.
      // A later answer could otherwise be sent twice, which is allowed.
      const unknown = randomUUID();
      link.sync([
        ...(asks ? mine.map(({ id }) => id) : []),
        ...(asks && foreign ? [foreign.id] : []),
        unknown,
      ]);
      const closed = (id: string) =>
        link.frames.flatMap((frame) =>
          frame.type === "closed" && frame.id === id ? [frame.status] : [],
        );
      for (const place of mine) {
        const says = asks || waits(place) ? told(place) : undefined;
        if (says === "command") await expect(line, place);
        if (says === "closed") {
          await until(() => closed(place.id).length, "a closed question");
          same(closed(place.id)[0], "cancelled", "Why it is closed");
        }
      }
      await until(() => closed(unknown).length, "the end of the list");
      if (asks && foreign)
        same(closed(foreign.id), ["unknown"], "Another machine's question");
    }

    /** What the document says about one attempt to answer. */
    function verdict(place: Place, who: Who, as: string, decision: Decision) {
      if (who === "stranger") return "NOT_FOUND";
      if (who === "revoked agent") return "refused";
      if (who === "agent without the right") return "refused";
      if (who.includes("agent") && isTooLong(decision)) return "refused";
      if (who === "agent of another machine" && place.machine !== 0)
        return "NOT_FOUND";
      if (as === "another session") return "NOT_FOUND";
      if (place.state === "answered")
        return isDeepStrictEqual(place.answer, decision)
          ? "repeated"
          : "already_answered";
      if (place.state === "closed") return "cancelled";
      return as === "another kind" ? "wrong" : "recorded";
    }
    async function attempt(
      { id }: Place,
      who: Who,
      sessionId: string,
      decision: Decision,
    ): Promise<string> {
      if (who === "owner" || who === "stranger") {
        const person = who === "owner" ? api : harness.human("stranger");
        let status = "";
        const code = await failure(
          person.interventions.decide
            .mutate({ id, sessionId, decision })
            .then((result) => (status = result.status)),
        );
        return code === "BAD_REQUEST" ? "wrong" : (code ?? status);
      }
      const { tool, args } = toolOf(decision);
      const lacking = helpers["agent without the right"];
      const caller =
        who !== "agent without the right"
          ? helpers[who]
          : ["send_prompt", "approve_input"].includes(tool)
            ? lacking.message
            : lacking.answer;
      try {
        const { data, error } = await caller.call<{ status: string }>(
          ...([tool, { inputId: id, sessionId, ...args }] as const),
        );
        if (data) return data.status;
        if (error === "VALIDATION_ERROR") return "wrong";
        return error === "NOT_FOUND" ? error : "refused";
      } catch {
        // The protocol itself refused: no such tool, or no access at all.
        return "refused";
      }
    }
    async function recorded(place: Place, decision: Decision) {
      place.state = "answered";
      place.answer = decision;
      const line = lines[place.machine];
      if (line) await expect(line, place);
    }

    async function step(one: Scenario["steps"][number]) {
      if (one.do === "decide" || one.do === "race" || one.do === "report") {
        const place = places[one.place % places.length];
        if (!place) return;
        if (one.do === "decide") {
          const other = kinds[(kinds.indexOf(place.kind) + 1) % kinds.length];
          const decision =
            one.as === "another kind"
              ? answersTo(other ?? "", text)[0]
              : place.answers[one.answer === 0 ? 0 : 1];
          const sessionId =
            one.as === "another session"
              ? (places.find(({ runId }) => runId !== place.runId)?.runId ??
                randomUUID())
              : place.runId;
          const wanted = verdict(place, one.who, one.as, decision);
          const got = await attempt(place, one.who, sessionId, decision);
          same(got, wanted, `${one.who} answers with ${one.as}`);
          if (wanted === "recorded") await recorded(place, decision);
        } else if (one.do === "race") {
          const before = place.state;
          const results = await Promise.all(
            one.by.map(async ([who, answer]) => {
              const decision = place.answers[answer === 0 ? 0 : 1];
              return {
                ...{ who, decision },
                status: await attempt(place, who, place.runId, decision),
              };
            }),
          );
          const winners = results.filter(({ status }) => status === "recorded");
          const valid = results.some(
            ({ who, decision }) => who === "owner" || !isTooLong(decision),
          );
          same(
            winners.length,
            before === "waiting" && valid ? 1 : 0,
            "First answers",
          );
          const [first] = winners;
          const final = first?.decision ?? place.answer;
          for (const result of results) {
            if (result === first) continue;
            if (result.who === "agent" && isTooLong(result.decision)) {
              same(result.status, "refused", "Too long for an agent");
              continue;
            }
            same(
              result.status,
              before === "closed"
                ? "cancelled"
                : isDeepStrictEqual(result.decision, final)
                  ? "repeated"
                  : "already_answered",
              "An answer that came later",
            );
          }
          if (first) await recorded(place, first.decision);
        } else {
          const from = machines[one.own ? place.machine : 1 - place.machine];
          const outcome = one.outcome as Outcome;
          const { http, body } = (await from?.report(
            outcome === "closed"
              ? { id: place.id, outcome, reason: "session_moved_on" }
              : { id: place.id, outcome },
          )) ?? { http: 0, body: {} };
          same(
            [http, body["status"]],
            [200, one.own ? "recorded" : "unknown"],
            "A report",
          );
          if (!one.own) return;
          if (outcome === "closed" && place.state === "waiting")
            place.state = "closed";
          if (place.state !== "answered") return;
          if (outcome === "received") place.received = true;
          else if (outcome === "handed_off")
            place.received = place.handedOff = true;
          else if (!place.handedOff)
            place.fate ??= outcome === "closed" ? "not_delivered" : outcome;
        }
        return;
      }
      if (one.do === "connect") {
        await connect(one.machine, one.asks);
        return;
      }
      if (one.do === "cut") {
        lines[one.machine]?.link.close();
        lines[one.machine] = undefined;
        return;
      }
      if (one.do === "end") {
        const runId = runs.get(`${String(one.machine)}-${String(one.run)}`);
        if (!runId) return;
        await machines[one.machine]?.end(runId);
        ended.add(runId);
        for (const place of places)
          if (place.runId === runId && place.state === "waiting")
            place.state = "closed";
        return;
      }
      remote[one.machine] = one.do === "on";
      await machines[one.machine]?.remote(one.do === "on");
      if (one.do === "off")
        for (const place of places)
          if (place.machine === one.machine && place.state === "waiting")
            place.state = "closed";
    }

    /** What its owner sees, which is never more than what is known. */
    const seen = (place: Place) => {
      if (place.state === "waiting") return "waiting";
      if (place.state === "closed") return "cancelled";
      if (place.handedOff) return "handed_off";
      if (place.fate) return place.fate;
      if (ended.has(place.runId))
        return place.received ? "uncertain" : "not_delivered";
      if (place.received) return "received";
      return place.attempts ? "sent" : "submitted";
    };

    try {
      for (const [machine, on] of scenario.connected.entries())
        if (on) await connect(machine, false);
      for (const one of scenario.steps) await step(one);
      // Whatever still waits arrives with the next connection.
      for (const machine of [0, 1]) await connect(machine, false);
      await new Promise((resolve) => setTimeout(resolve, 15));
      for (const place of places) {
        const view = await api.interventions.get.query({ id: place.id });
        same(
          [view.state, view.decision],
          [seen(place), place.answer ?? null],
          "What the owner sees",
        );
      }
      const deliveries = new Set<string>();
      let commands = 0;
      for (const { link, expected, machine } of all) {
        const counts = new Map<string, number>();
        for (const { command, generation } of link.commands()) {
          judge(command, machine);
          same(generation, generationOf(link), "Connection");
          deliveries.add(command.deliveryId);
          commands++;
          const { commandId } = command;
          counts.set(commandId, (counts.get(commandId) ?? 0) + 1);
        }
        same([...counts].sort(), [...expected].sort(), "Deliveries");
      }
      same(deliveries.size, commands, "Two deliveries with one ID");
    } finally {
      for (const { link } of all) link.close();
      await Promise.all(
        [...runs]
          .filter(([, runId]) => !ended.has(runId))
          .map(async ([key, runId]) => machines[Number(key[0])]?.end(runId)),
      );
    }

    /** The right machine, the right session and exactly what was said. */
    function judge(command: Command["command"], machine: number) {
      const place = places.find(({ id }) => id === command.commandId);
      check(place, "A command that nobody gave");
      same(
        [command.deviceId, command.runId, command.payload],
        [
          ...[machines[machine]?.deviceId, place.runId],
          { type: "answer", decision: place.answer },
        ],
        "A command",
      );
      same(place.machine, machine, "Machine");
    }
  }
  return {
    run,
    async close() {
      await clients.hangUp();
      await server.close();
      await cleanup();
    },
  };
}
type Link = Awaited<ReturnType<typeof linkSocket>>;
const generationOf = ({ frames }: Link) =>
  frames.flatMap((frame) =>
    frame.type === "ready" ? [frame.generation] : [],
  )[0];
type Line = { link: Link; expected: Map<string, number>; machine: number };

export const prompts: Family = {
  id: "prompts",
  title: "Messages and answers: who may send them, and who gets them",
  minimum: 1_500,
  environment:
    "Real: HTTP, tRPC, MCP with the official client, machine connections, PostgreSQL. Simulated: people's identity, the agents' side of the machine",
  database: true,
  async open() {
    const world = await open();
    return {
      scenarios,
      run: (scenario) => world.run(scenario as unknown as Scenario),
      close: () => world.close(),
    };
  },
};
