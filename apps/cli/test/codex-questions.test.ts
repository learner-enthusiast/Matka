import { join } from "node:path";
import type { InterventionDecision } from "@matka/protocol";
import { expect, onTestFinished, test, vi } from "vitest";
import { Store } from "../src/auth/store.ts";
import type { LinkListener } from "../src/link/connection.ts";
import { createDaemonClient } from "../src/local/client.ts";
import { startDaemon } from "../src/local/daemon.ts";
import type {
  CodexQuestion,
  CodexThreads,
} from "../src/remote/codex-thread.ts";
import type { RemoteOptions } from "../src/remote/answers.ts";
import { temporaryHome } from "./helpers.ts";

const server = "https://matka.example";
const A = "00000000-0000-4000-8000-00000000000a";
const question: CodexQuestion = {
  ...{ text: "Which colour?", multiple: false },
  options: [{ label: "Red" }, { label: "Blue" }],
};

/** The daemon between a stand-in for Codex and one for the server. */
async function world() {
  const home = join(temporaryHome(), "m");
  const credentials = new Store(home);
  await credentials.saveCredentials({
    ...{ version: 1, server, webOrigin: server, deviceId: A },
    token: "matka_dev_" + "x".repeat(43),
    expiresAt: "2099-01-01T00:00:00.000Z",
  });
  const follows: {
    ask: Parameters<CodexThreads["questions"]>[1];
    signal: AbortSignal;
  }[] = [];
  const asked: { id: string; runId: string; request: object }[] = [];
  const reports: object[] = [];
  let listener: LinkListener = {};
  const no = () => Promise.resolve("unavailable" as const);
  const codex: CodexThreads = {
    ...{ send: no, prompt: no, command: no },
    isIdle: () => Promise.resolve(false),
    fate: () => Promise.resolve("unknown"),
    questions: (_id, ask, signal) => {
      follows.push({ ask, signal });
      return new Promise((resolve) => {
        signal.addEventListener("abort", () => {
          resolve();
        });
      });
    },
  };
  const link = {
    ...{ open: true, refused: false, takesCommands: false },
    listen: (one: LinkListener) => {
      listener = one;
      return () => undefined;
    },
    opened: () => Promise.resolve(),
    sync: () => undefined,
    status: () => ({ state: "connected" }),
  } as unknown as NonNullable<RemoteOptions["link"]>;
  const daemon = await startDaemon({
    ...{ home, link: false },
    sharing: {
      minIntervalMs: 1,
      api: () => ({
        ingest: (_token, { events }) =>
          Promise.resolve({
            status: "committed" as const,
            committedSeq: events.at(-1)?.seq ?? "",
            ...{ accepted: events.length, duplicates: 0 },
          }),
        endRun: () => Promise.resolve({ status: "ended" as const }),
      }),
    },
    remote: {
      ...{ codex, link },
      api: () => ({
        remote: () => Promise.resolve({ status: "updated" as const }),
        register: (_token, { id, runId, request }) => {
          if (request.kind === "question") asked.push({ id, runId, request });
          return Promise.resolve({
            status: "registered" as const,
            expiresAt: "2099-01-01T00:00:00.000Z",
          });
        },
        report: (_token, { id, ...outcome }) => {
          reports.push({ id, ...outcome });
          return Promise.resolve({ status: "recorded" as const });
        },
      }),
    },
  });
  onTestFinished(() => daemon.close());
  const client = createDaemonClient(home);
  const see = (event: { type: string; [key: string]: unknown }) =>
    client.request("observe", {
      observation: {
        ...{ agent: "codex", sessionId: A },
        ...{ occurredAt: new Date().toISOString(), event: event as never },
      },
    });
  const selector = { agent: "codex", id: A } as const;
  const destination = { server, deviceId: A };
  await see({ type: "session.started", source: "startup" });
  await client.request("track", { selector });
  await client.request("share", { selector, destination });
  const allow = () => client.request("remote", { selector, destination });
  const answer = (decision: InterventionDecision) => {
    const last = asked.at(-1);
    if (!last) throw new Error("Nothing was asked");
    listener.command?.({
      ...{ commandId: last.id, deliveryId: last.id, deviceId: A },
      ...{ runId: last.runId, issuedAt: new Date().toISOString() },
      expiresAt: "2099-01-01T00:00:00.000Z",
      payload: { type: "answer", decision },
    });
  };
  const count = (n: number) =>
    vi.waitFor(() => {
      expect(asked).toHaveLength(n);
    });
  return {
    ...{ see, allow, answer, count, follows, asked, reports },
    off: () => client.request("unremote", { selector }),
  };
}

test("is followed only with consent, and only while a turn runs", async () => {
  const { see, allow, off, follows } = await world();
  await see({ type: "prompt.submitted" });
  expect(follows).toEqual([]);
  // Allowed in the middle of a turn.
  await allow();
  expect(follows).toHaveLength(1);
  await see({ type: "turn.completed" });
  expect(follows[0]?.signal.aborted).toBe(true);
  // The next turn begins at once.
  await see({ type: "prompt.submitted" });
  expect(follows).toHaveLength(2);
  await see({ type: "tool.started", tool: "shell" });
  expect(follows).toHaveLength(2);
  await off();
  expect(follows[1]?.signal.aborted).toBe(true);
  await see({ type: "tool.started", tool: "shell" });
  expect(follows).toHaveLength(2);
});

test("its question is answered from elsewhere, or at the terminal", async () => {
  const { see, allow, answer, count, follows, asked, reports } = await world();
  await allow();
  await see({ type: "prompt.submitted" });
  const ask = follows[0]?.ask;
  const first = ask?.([question], new AbortController().signal);
  await count(1);
  expect(asked[0]?.request).toEqual({
    kind: "question",
    questions: [question],
  });
  answer({ kind: "question", answers: ["Blue"] });
  expect(await first).toEqual(["Blue"]);
  const gone = new AbortController();
  const second = ask?.([question], gone.signal);
  await count(2);
  gone.abort();
  expect(await second).toBeUndefined();
  // And one that ends with its turn.
  const third = ask?.([question], new AbortController().signal);
  await count(3);
  await see({ type: "turn.interrupted" });
  expect(await third).toBeUndefined();
  await vi.waitFor(() => {
    expect(reports).toEqual([
      expect.objectContaining({ id: asked[0]?.id, outcome: "received" }),
      expect.objectContaining({ id: asked[0]?.id, outcome: "handed_off" }),
      expect.objectContaining({
        ...{ id: asked[1]?.id, outcome: "closed" },
        reason: "answered_locally",
      }),
      expect.objectContaining({
        ...{ id: asked[2]?.id, outcome: "closed" },
        reason: "session_moved_on",
      }),
    ]);
  });
});
