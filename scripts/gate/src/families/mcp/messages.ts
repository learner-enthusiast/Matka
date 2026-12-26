import { eq, schema } from "@matka/db/testing";
import {
  paths,
  type InterventionDecision,
  type InterventionRequest,
  type McpAuditEntry,
  type MessageView,
  type ReceivedMessages,
} from "@matka/protocol";
import fc from "fast-check";
import { check, same, type Family } from "../../family.ts";
import { allScopes, failure, permission, scope, world } from "./world.ts";

const step = fc.record({
  do: fc.constantFrom(
    ...["send", "send", "send", "send", "repeat", "conflict", "receive"],
    ...["receive", "fetch", "stop", "allow", "allow", "expire", "end"],
    ...["revoke", "narrow", "flood", "flood", "flood"],
  ),
  /** Which connection, and which of the two sessions. */
  by: fc.nat({ max: 1 }),
  to: fc.constantFrom(0, 0, 0, 1),
  text: fc.string({ unit: "grapheme-ascii", minLength: 1, maxLength: 12 }),
});
const mailbox = fc.record({
  kind: fc.constant("mailbox"),
  /** Which sessions take messages from the start. */
  open: fc.constantFrom(
    [true, true],
    [true, false],
    [true, true],
    [false, false],
  ),
  steps: fc.array(step, { minLength: 2, maxLength: 12 }),
});
const together = fc.record({
  kind: fc.constant("together"),
  /** All at the same moment. */
  calls: fc.array(
    fc.constantFrom(
      ...["send", "same key", "same key", "receive", "fetch", "stop"],
      ...["revoke", "end"],
    ),
    { minLength: 2, maxLength: 7 },
  ),
  waiting: fc.integer({ min: 0, max: 7 }),
});
const requests: Record<string, InterventionRequest> = {
  permission: {
    ...{ kind: "permission", category: "shell", detail: "touch a" },
    allowed: ["approve", "deny"],
  },
  "deny only": {
    ...{ kind: "permission", category: "shell", detail: "touch a" },
    allowed: ["deny"],
  },
  hidden: {
    ...{ kind: "permission", category: "shell", detail: "x ***", hidden: true },
    allowed: ["approve", "deny"],
  },
  question: {
    kind: "question",
    questions: ["One?", "Two?"].map((text) => ({
      ...{ text, options: [], multiple: false },
    })),
  },
  reply: { kind: "reply" },
};
const decide = fc.record({
  kind: fc.constant("decide"),
  request: fc.constantFrom(...Object.keys(requests)),
  before: fc.constantFrom(
    ...["nothing", "nothing", "nothing", "nothing", "expired", "closed"],
    ...["remote off", "run ended"],
  ),
  attempts: fc.array(
    fc.record({
      by: fc.constantFrom("agent", "agent", "limited", "person", "revoked"),
      what: fc.constantFrom(
        ...["approve", "deny", "approve", "deny", "text", "answers"],
        ...["one answer", "escalate"],
      ),
    }),
    { minLength: 1, maxLength: 5 },
  ),
  /** What the limited connection may do. */
  may: fc.subarray(["inputs:approve", "inputs:deny", "inputs:reply"]),
  together: fc.boolean(),
});

type Message = {
  id: string;
  by: number;
  to: number;
  text: string;
  key: string;
  status: MessageView["status"];
};

export const mcpMessages: Family = {
  id: "mcp-messages",
  title: "Mailboxes and answers, one after another and at the same moment",
  minimum: 2_500,
  environment:
    "The official MCP client, the dashboard's client and the machine's API over real HTTP, with the production services and PostgreSQL. The identity provider is a stand-in.",
  database: true,
  async open() {
    const the = await world();
    const { harness, database } = the;
    const auditOf = async (owner: string, connectionId: string) => {
      const api = harness.human(owner);
      const { items } = await api.connections.audit.query({ limit: 100 });
      return items.filter(({ connection }) => connection.id === connectionId);
    };
    const count = (entries: McpAuditEntry[], action: string, outcome: string) =>
      entries.filter((one) => one.action === action && one.outcome === outcome)
        .length;

    const oracles: Record<string, (input: never) => Promise<void>> = {
      async mailbox({
        open,
        steps,
      }: {
        open: readonly boolean[];
        steps: { do: string; by: number; to: number; text: string }[];
      }) {
        const { owner, machines } = the.person();
        const [machine] = machines;
        if (!machine) return;
        const api = harness.human(owner);
        const agents = [await the.agent(owner), await the.agent(owner)];
        const runs = [await machine.run(), await machine.run("codex")].map(
          (id) => ({ id, allowed: false, ended: false }),
        );
        for (const [index, run] of runs.entries())
          if (open[index]) {
            run.allowed = true;
            await api.messages.setConsent.mutate({
              ...{ sessionId: run.id, enabled: true },
            });
          }
        const alive = [true, true];
        const mayWrite = [true, true];
        const changes = [0, 0];
        /** Each connection may change something 30 times a minute. */
        const tooMany = (by: number) =>
          (changes[by] = (changes[by] ?? 0) + 1) > 30;
        const box: Message[] = [];
        let n = 0;
        let stored = 0;
        /** What a reader may take now, oldest first. */
        const waiting = (to: number, notFrom?: number) =>
          runs[to]?.allowed && !runs[to].ended
            ? box.filter(
                (one) =>
                  one.to === to &&
                  one.status === "queued" &&
                  one.by !== notFrom,
              )
            : [];
        const taken = (list: ReceivedMessages | undefined, own: Message[]) => {
          const expected = own.slice(0, 5);
          same(
            list?.messages.map(({ text, id }) => [id, text]),
            expected.map(({ text, id }) => [id, text]),
            "Messages, oldest first",
          );
          for (const one of expected) one.status = "retrieved";
        };
        for (const { do: action, by, to, text: raw } of steps) {
          const agent = agents[by];
          const run = runs[to];
          if (!agent || !run) continue;
          const sessionId = run.id;
          const send = async (text: string, key: string) => {
            const result = await agent
              .call<{ status: string; message: MessageView }>("send_message", {
                ...{ sessionId, text, idempotencyKey: key },
              })
              .catch(() => ({ error: "OUT", data: undefined }));
            if (alive[by] && mayWrite[by] && tooMany(by)) {
              same(result.error, "RATE_LIMITED", "The 31st change");
              return;
            }
            const known = box.find((one) => one.key === key && one.by === by);
            const full =
              box.filter((one) => one.to === to && one.status === "queued")
                .length >= 20;
            const expected = !alive[by]
              ? "OUT"
              : !mayWrite[by]
                ? "INVALID_ARGUMENTS"
                : known
                  ? known.text === text && known.to === to
                    ? undefined
                    : "CONFLICT"
                  : !run.allowed || run.ended || full
                    ? "CONFLICT"
                    : undefined;
            // A tool that is not offered is an error of the protocol.
            if (alive[by] && !mayWrite[by])
              check(result.error, "It sent without the permission");
            else same(result.error, expected, "Sending");
            if (!result.data) return;
            same(
              result.data.status,
              known ? "repeated" : "stored",
              "The result",
            );
            same(
              result.data.message.status,
              known?.status ?? "queued",
              "Stored is not read",
            );
            if (known) {
              same(result.data.message.id, known.id, "The same message");
              return;
            }
            stored++;
            box.push({
              ...{ id: result.data.message.id, by, to, text, key },
              status: "queued",
            });
          };
          const text = "m" + raw;
          const earlier = box.findLast((one) => one.by === by);
          switch (action) {
            case "send":
              await send(text, `k${String(++n)}`);
              break;
            case "flood":
              for (let more = 0; more < 6; more++)
                await send(text, `k${String(++n)}`);
              break;
            case "repeat":
              if (earlier?.to === to) await send(earlier.text, earlier.key);
              break;
            case "conflict":
              if (earlier) await send(earlier.text + "!", earlier.key);
              break;
            case "receive": {
              const { data, error } = await agent
                .call<ReceivedMessages>("receive_messages", { sessionId })
                .catch(() => ({ error: "OUT", data: undefined }));
              if (alive[by] && tooMany(by)) {
                same(error, "RATE_LIMITED", "The 31st change");
                break;
              }
              same(error, alive[by] ? undefined : "OUT", "Receiving");
              if (alive[by]) taken(data, waiting(to, by));
              break;
            }
            case "fetch": {
              const { http, body } = await machine.call(paths.messages, {
                ...{ v: 1, runId: sessionId },
              });
              same(http, 200, "The machine's request");
              taken(body as unknown as ReceivedMessages, waiting(to));
              break;
            }
            case "stop":
            case "allow": {
              const enabled = action === "allow";
              const code = await failure(
                api.messages.setConsent.mutate({ sessionId, enabled }),
              );
              same(
                code,
                enabled && run.ended ? "CONFLICT" : undefined,
                "Consent",
              );
              if (code) break;
              run.allowed = enabled;
              if (!enabled)
                for (const one of box)
                  if (one.to === to && one.status === "queued")
                    one.status = "cancelled";
              break;
            }
            case "expire": {
              const one = box.find(
                ({ status, to: target }) =>
                  status === "queued" && target === to,
              );
              if (!one) break;
              await database.db
                .update(schema.sessionMessages)
                .set({
                  createdAt: new Date(Date.now() - 3_600_000),
                  expiresAt: new Date(Date.now() - 1_000),
                })
                .where(eq(schema.sessionMessages.id, one.id));
              one.status = "expired";
              if (by) await harness.auth.messages.expireDue();
              break;
            }
            case "end":
              await machine.end(sessionId);
              run.ended = true;
              for (const one of box)
                if (one.to === to && one.status === "queued")
                  one.status = "cancelled";
              break;
            case "revoke":
              if (!alive[by]) break;
              await api.connections.revoke.mutate({
                connectionId: agent.connection.id,
              });
              alive[by] = false;
              for (const one of box)
                if (one.by === by && one.status === "queued")
                  one.status = "cancelled";
              break;
            case "narrow":
              if (!alive[by]) break;
              await api.connections.update.mutate({
                connectionId: agent.connection.id,
                scopes: allScopes.filter((s) => s !== scope("messages:write")),
                access: agent.connection.access,
              });
              mayWrite[by] = false;
          }
        }
        for (const [to, run] of runs.entries()) {
          const { items } = await api.messages.list.query({
            ...{ sessionId: run.id, limit: 100 },
          });
          same(
            items.map(({ id, status }) => [id, status]).sort(),
            box
              .filter((one) => one.to === to)
              .map(({ id, status }) => [id, status])
              .sort(),
            "What the owner sees",
          );
          for (const { status, retrievedAt } of items)
            same(retrievedAt !== null, status === "retrieved", "The time");
        }
        let recorded = 0;
        for (const { connection } of agents)
          recorded += count(
            await auditOf(owner, connection.id),
            "send",
            "stored",
          );
        same(recorded, stored, "Sent messages in the record");
        for (const run of runs) if (!run.ended) await machine.end(run.id);
      },

      async together({ calls, waiting }: { calls: string[]; waiting: number }) {
        const { owner, machines } = the.person();
        const [machine] = machines;
        if (!machine) return;
        const api = harness.human(owner);
        const sender = await the.agent(owner);
        const reader = await the.agent(owner);
        const sessionId = await machine.run();
        await api.messages.setConsent.mutate({ sessionId, enabled: true });
        const send = (idempotencyKey: string) =>
          sender.call<{ status: string; message: MessageView }>(
            "send_message",
            { ...{ sessionId, text: "t", idempotencyKey } },
          );
        for (let n = 0; n < waiting; n++) await send(`before${String(n)}`);
        const given: string[] = [];
        const ids = new Set<string>();
        let fresh = 0;
        const out = () => undefined;
        await Promise.all(
          calls.map(async (call, index) => {
            switch (call) {
              case "send":
              case "same key": {
                const result = await send(
                  call === "send" ? `now${String(index)}` : "same",
                ).catch(out);
                if (!result?.data) break;
                if (result.data.status === "stored") fresh++;
                if (call === "same key") ids.add(result.data.message.id);
                break;
              }
              case "receive": {
                const { data } =
                  (await reader
                    .call<ReceivedMessages>("receive_messages", { sessionId })
                    .catch(out)) ?? {};
                given.push(...(data?.messages.map(({ id }) => id) ?? []));
                break;
              }
              case "fetch": {
                const { http, body } = await machine.call(paths.messages, {
                  ...{ v: 1, runId: sessionId },
                });
                same(http, 200, "The machine's request");
                given.push(
                  ...(body as unknown as ReceivedMessages).messages.map(
                    ({ id }) => id,
                  ),
                );
                break;
              }
              case "stop":
                await api.messages.setConsent.mutate({
                  ...{ sessionId, enabled: false },
                });
                break;
              case "revoke":
                await api.connections.revoke
                  .mutate({ connectionId: sender.connection.id })
                  .catch(out);
                break;
              case "end":
                await machine.end(sessionId);
            }
          }),
        );
        same(
          new Set(given).size,
          given.length,
          "A message was given out twice",
        );
        check(ids.size <= 1, "One key made two messages");
        const { items } = await api.messages.list.query({
          ...{ sessionId, limit: 100 },
        });
        same(items.length, waiting + fresh, "Stored messages");
        same(
          items
            .filter(({ status }) => status === "retrieved")
            .map(({ id }) => id)
            .sort(),
          [...given].sort(),
          "Given out and recorded so",
        );
        if (calls.some((one) => ["stop", "revoke", "end"].includes(one)))
          same(
            items.filter(({ status }) => status === "queued").length,
            0,
            "Messages that still wait",
          );
        await machine.end(sessionId);
      },

      async decide({
        request,
        before,
        attempts,
        may,
        together: atOnce,
      }: {
        request: string;
        before: string;
        attempts: { by: string; what: string }[];
        may: string[];
        together: boolean;
      }) {
        const { owner, machines } = the.person();
        const [machine] = machines;
        if (!machine) return;
        const api = harness.human(owner);
        const agent = await the.agent(owner);
        const limited = await the.agent(owner, {
          scopes: allScopes.filter(
            (one) =>
              !/inputs:(approve|deny|reply)$/u.test(one) ||
              may.includes(one.slice("matka:".length)),
          ),
        });
        const revoked = await the.agent(owner);
        await api.connections.revoke.mutate({
          connectionId: revoked.connection.id,
        });
        const runId = await machine.run(
          request === "reply" ? "codex" : "claude_code",
        );
        const { id } = await machine.ask({
          ...{
            runId,
            ttlSeconds: 600,
            request: requests[request] ?? permission,
          },
        });
        if (before === "expired")
          await database.db
            .update(schema.pendingInputs)
            .set({
              createdAt: new Date(Date.now() - 60_000),
              expiresAt: new Date(Date.now() - 1_000),
            })
            .where(eq(schema.pendingInputs.id, id));
        else if (before === "closed")
          await machine.report({
            ...{ id, outcome: "closed", reason: "answered_locally" },
          });
        else if (before === "remote off") await machine.remote(false);
        else if (before === "run ended") await machine.end(runId);
        const isPermission = !["question", "reply"].includes(request);
        const fitting = (what: string) =>
          isPermission
            ? what === "deny" || (what === "approve" && request !== "deny only")
            : what === (request === "question" ? "answers" : "text");
        const decisions: Record<string, InterventionDecision> = {
          approve: { kind: "permission", action: "approve" },
          deny: { kind: "permission", action: "deny" },
          text: { kind: "reply", text: "go on" },
          answers: { kind: "question", answers: ["a", "b"] },
          "one answer": { kind: "question", answers: ["a"] },
        };
        const needs = (what: string) =>
          what === "approve"
            ? "inputs:approve"
            : what === "deny"
              ? "inputs:deny"
              : "inputs:reply";
        const perform = async ({ by, what }: { by: string; what: string }) => {
          if (by === "person") {
            const decision = decisions[what];
            if (!decision) return "nothing";
            return api.interventions.decide
              .mutate({ ...{ id, sessionId: runId, decision } })
              .then(
                ({ status }) => status as string,
                (error: unknown) =>
                  String((error as { data?: { code: string } }).data?.code),
              );
          }
          const client =
            by === "agent" ? agent : by === "limited" ? limited : revoked;
          const [tool, more] =
            what === "approve"
              ? ["approve_input", {}]
              : what === "deny"
                ? ["deny_input", {}]
                : what === "escalate"
                  ? ["escalate_to_human", {}]
                  : [
                      "reply_to_input",
                      what === "text"
                        ? { text: "go on" }
                        : { answers: what === "answers" ? ["a", "b"] : ["a"] },
                    ];
          const { data, error } = await client
            .call<{ status: string }>(tool, {
              ...{ inputId: id, sessionId: runId, ...more },
            })
            .catch(() => ({ data: undefined, error: "OUT" }));
          return data?.status ?? error ?? "?";
        };
        /** The first answer that was stored, and what it was. */
        let winner: { by: string; what: string } | undefined;
        const escalated = new Set<string>();
        /** The first fitting answer after the deadline writes it down. */
        let noted = false;
        const expect = ({ by, what }: { by: string; what: string }) => {
          if (by === "person" && what === "escalate") return ["nothing"];
          if (by === "revoked") return ["OUT"];
          if (what === "escalate") {
            const open =
              !winner &&
              !["expired", "closed", "run ended", "remote off"].includes(
                before,
              );
            // Turning answers off or ending the session withdraws requests.
            if (!open) return ["CONFLICT"];
            const first = !escalated.has(by);
            escalated.add(by);
            return [first ? "recorded" : "repeated"];
          }
          // A tool that is not offered fails in the client's protocol.
          if (by === "limited" && !may.includes(needs(what))) return ["OUT"];
          if (winner)
            return [winner.what === what ? "repeated" : "already_answered"];
          if (
            before === "closed" ||
            before === "run ended" ||
            before === "remote off"
          )
            return ["cancelled"];
          if (noted) return ["expired"];
          if (!fitting(what))
            return [by === "person" ? "BAD_REQUEST" : "VALIDATION_ERROR"];
          if (by !== "person" && request === "hidden" && what === "approve")
            return ["FORBIDDEN"];
          if (before === "expired") {
            noted = true;
            return ["expired"];
          }
          winner = { by, what };
          return ["recorded"];
        };
        if (!atOnce)
          for (const attempt of attempts) {
            const allowed = expect(attempt);
            const result = await perform(attempt);
            check(
              allowed.includes(result),
              `${attempt.by} ${attempt.what}: ${result} instead of ${allowed.join(" or ")}`,
            );
          }
        else {
          const results = await Promise.all(attempts.map(perform));
          const recorded = attempts.filter(
            ({ what }, index) =>
              what !== "escalate" && results[index] === "recorded",
          );
          check(recorded.length <= 1, "Two answers were recorded");
          [winner] = recorded;
          const possible = attempts.some(
            ({ by, what }) =>
              what !== "escalate" &&
              by !== "revoked" &&
              fitting(what) &&
              (by !== "limited" || may.includes(needs(what))) &&
              !(by !== "person" && request === "hidden" && what === "approve"),
          );
          same(
            Boolean(winner),
            possible && before === "nothing",
            "Whether somebody answered: " + results.join(),
          );
          for (const [index, attempt] of attempts.entries())
            if (attempt.by === "revoked")
              same(results[index], "OUT", "A revoked connection");
        }
        const [row] = await database.db
          .select()
          .from(schema.pendingInputs)
          .where(eq(schema.pendingInputs.id, id));
        same(
          row?.answer?.metadata?.["decision"] ?? null,
          winner ? decisions[winner.what] : null,
          "The stored answer",
        );
        const audit = await database.db
          .select()
          .from(schema.approvalAudit)
          .where(eq(schema.approvalAudit.pendingInputId, id));
        const answers = audit.filter(({ action }) => action === "answered");
        same(
          answers.map(({ actorType }) => actorType),
          winner ? [winner.by === "person" ? "human" : "supervisor"] : [],
          "Who answered, in the record",
        );
        for (const one of [agent, limited]) {
          const by = one === agent ? "agent" : "limited";
          const entries = await auditOf(owner, one.connection.id);
          check(
            count(entries, "escalate", "recorded") <= 1,
            "Escalated twice by one connection",
          );
          const own =
            count(entries, "approve", "recorded") +
            count(entries, "deny", "recorded") +
            count(entries, "reply", "recorded");
          same(own, winner?.by === by ? 1 : 0, "Answers in its own record");
        }
        if (before === "remote off") await machine.remote(true);
        await machine.end(runId);
      },
    };
    return {
      scenarios: fc.oneof(
        { weight: 4, arbitrary: mailbox },
        { weight: 2, arbitrary: together },
        { weight: 4, arbitrary: decide },
      ),
      async run(scenario) {
        const { owner } = await the.advance(1, 12);
        await oracles[scenario.kind]?.(scenario as never);
        await the.tidy(owner);
      },
      close: () => the.close(),
    };
  },
};
