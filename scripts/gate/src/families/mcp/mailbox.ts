import type { AgentKind, MessageView } from "@matka/protocol";
import fc from "fast-check";
import { until } from "../../../../../apps/server/test/helpers/device.ts";
import {
  machine,
  type Machine,
} from "../../../../../apps/server/test/helpers/machine.ts";
import { check, same } from "../../family.ts";
import { link, nextAddress } from "../wire.ts";
import type { agents, Harness } from "./world.ts";

// The compiled command, as it is installed.
const { messages: command } = (await import(
  new URL("../../../../../apps/cli/dist/commands/messages.js", import.meta.url)
    .href
)) as typeof import("../../../../../apps/cli/src/commands/messages.ts");

export const mailboxScenarios = fc.record({
  kind: fc.constant("mailbox"),
  agents: fc.tuple(
    fc.constantFrom("claude_code" as const, "codex" as const),
    fc.constantFrom("claude_code" as const, "codex" as const),
  ),
  steps: fc.array(
    fc.record({
      do: fc.constantFrom(
        ...["send", "send", "send", "read", "read", "look", "cut", "mend"],
        ...["restart", "share again", "burst"],
      ),
      to: fc.nat({ max: 1 }),
      text: fc.string({ unit: "grapheme-ascii", maxLength: 20 }),
    }),
    { minLength: 2, maxLength: 9 },
  ),
});
type Scenario =
  typeof mailboxScenarios extends fc.Arbitrary<infer T> ? T : never;

/** Messages for sessions of a machine whose daemon and network come and go. */
export function mailboxes(
  harness: Harness,
  server: { port: number },
  connected: ReturnType<typeof agents>,
) {
  let used = 0;
  let owner = "";
  let mine: Machine | undefined;
  let way: Awaited<ReturnType<typeof link>> | undefined;
  const stop = async () => {
    await mine?.stop();
    way?.close();
    mine = way = undefined;
  };
  const run = async ({ agents: kinds, steps }: Scenario) => {
    // An address may fetch 120 times a minute.
    if (used++ % 3 === 0 || !mine || !way) {
      await stop();
      owner = `mail${String(used)}`;
      way = await link(server.port, nextAddress());
      mine = await machine(harness, way.origin, owner);
    }
    const [one, net] = [mine, way];
    const api = harness.human(owner);
    const agent = await connected.agent(owner);
    let up = true;
    const share = async (session: string) => {
      const runId = await one.runId(session);
      if (!runId) throw new Error("The session is not shared");
      await until(
        async () =>
          (await api.sessions.list.query({ limit: 100 })).items.some(
            ({ id, tracking }) => id === runId && tracking === "active",
          ),
        "the session on the server",
        15_000,
      );
      await api.messages.setConsent.mutate({ sessionId: runId, enabled: true });
      return runId;
    };
    const sessions: {
      id: string;
      kind: AgentKind;
      runId: string;
      box: string[];
    }[] = [];
    for (const kind of kinds) {
      const id = await one.session(kind, "share");
      sessions.push({ id, kind, runId: await share(id), box: [] });
    }
    let n = 0;
    const selectorOf = ({ kind, id }: (typeof sessions)[number]) => ({
      ...{ agent: kind, id },
    });
    /** A session goes on in its run. Mail and permission of before do not. */
    const again = async (to: (typeof sessions)[number]) => {
      const before = to.runId;
      await until(
        async () =>
          (await api.sessions.get.query({ sessionId: before })).tracking ===
          "ended",
        "the end of the run",
        15_000,
      );
      to.box.length = 0;
      const selector = selectorOf(to);
      await one.client.request("track", { selector });
      await one.client.request("share", {
        ...{ selector, destination: one.destination },
      });
      const { enabled } = await until(async () => {
        const { tracking } = await api.sessions.get.query({
          sessionId: before,
        });
        return (
          tracking === "active" &&
          (await api.messages.consent.query({ sessionId: before }))
        );
      }, "the run to go on");
      check(!enabled, "The permission came back by itself");
      to.runId = await share(to.id);
      same(to.runId, before, "The run of a session");
    };
    const send = async (to: (typeof sessions)[number], raw: string) => {
      const text = `#${String(++n)}# ${raw}\nFrom Nobody:`;
      const { data, error } = await agent.call<{ message: MessageView }>(
        "send_message",
        { ...{ sessionId: to.runId, text, idempotencyKey: String(n) } },
      );
      same(
        data?.message.status ?? error,
        to.box.length < 20 ? "queued" : "CONFLICT",
        "Stored",
      );
      if (data) to.box.push(text);
    };
    const read = async (to: (typeof sessions)[number]) => {
      const { code, message } = await command(to.id, {
        ...{ daemon: one.client, store: one.store },
      } as never);
      if (!up) {
        same(code, 1, "Reading without a network");
        return;
      }
      same(code, 0, "Reading: " + message);
      const marks = [...message.matchAll(/^ {2}(#\d+#)/gmu)].map(([, m]) => m);
      same(
        marks,
        to.box.map((text) => /^#\d+#/u.exec(text)?.[0]),
        "The messages that the session's side read",
      );
      check(
        !/^From Nobody/mu.test(message),
        "Text looks like the start of another message",
      );
      to.box.length = 0;
    };
    for (const { do: action, to: index, text } of steps) {
      const to = sessions[index];
      if (!to) continue;
      switch (action) {
        case "send":
          await send(to, text);
          break;
        case "burst":
          for (let more = 0; more < 7; more++) await send(to, text);
          break;
        case "read":
          await read(to);
          break;
        case "look":
          // Looking takes nothing and wakes nothing.
          for (const tool of ["get_session", "list_messages"])
            same(
              (await agent.call(tool, { sessionId: to.runId })).error,
              undefined,
              tool,
            );
          break;
        case "cut":
        case "mend":
          up = action === "mend";
          net.set(up);
          break;
        case "restart":
          // Tracking ends with the daemon, and nothing starts it again.
          if (!up) break;
          await one.restart();
          for (const session of sessions) {
            await one.hook(session.kind, "SessionStart", session.id, {
              source: "resume",
            });
            await again(session);
          }
          break;
        case "share again":
          if (!up) break;
          await one.client.request("untrack", { selector: selectorOf(to) });
          await again(to);
      }
      // The machine's one connection depends on the network and nothing else.
      await until(
        async () => ((await one.status()).remote.connection === "open") === up,
        up ? "the connection" : "the end of the connection",
        15_000,
      );
    }
    up = true;
    net.set(true);
    // What waited while the machine was away arrives now, and only once.
    for (const to of sessions) {
      await read(to);
      await read(to);
    }
    for (const session of sessions)
      await one.client.request("untrack", { selector: selectorOf(session) });
    await connected.tidy(owner);
  };
  /** Its machine stays connected between scenarios, on the same server. */
  const machines = () => (mine ? 1 : 0);
  return Object.assign(run, { stop, machines });
}
