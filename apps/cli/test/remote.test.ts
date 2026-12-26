import { join } from "node:path";
import { beforeEach, expect, it, onTestFinished, vi } from "vitest";
import { ApiError } from "../src/auth/api.ts";
import { Store } from "../src/auth/store.ts";
import { execute, type Context } from "../src/commands/registry.ts";
import { createDaemonClient, type DaemonClient } from "../src/local/client.ts";
import { startDaemon } from "../src/local/daemon.ts";
import { Journal } from "../src/remote/journal.ts";
import { temporaryHome } from "./helpers.ts";

const A = "00000000-0000-4000-8000-00000000000a";
const server = "https://matka.example";
let home: string;
let client: DaemonClient;
let context: Context;
let consent: boolean[];
let reachable: boolean;
/** While set, the server takes this long to answer. */
let slow: Promise<void> | undefined;
/** What the server was asked to store, and how it answers. */
let asked: string[];
let store: () => Promise<{ status: "registered"; expiresAt: string }>;

beforeEach(async () => {
  home = join(temporaryHome(), "m");
  const credentials = new Store(home);
  [consent, reachable, slow, asked] = [[], true, undefined, []];
  store = () => Promise.reject(new ApiError("unreachable"));
  await credentials.saveCredentials({
    ...{ version: 1, server, webOrigin: server, deviceId: A },
    token: "matka_dev_" + "x".repeat(43),
    expiresAt: "2099-01-01T00:00:00.000Z",
  });
  const daemon = await startDaemon({
    home,
    link: false,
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
      api: () => ({
        remote: async (_token, { enabled }) => {
          if (!reachable) throw new ApiError("unreachable");
          consent.push(enabled);
          await slow;
          return { status: "updated" as const };
        },
        register: (_token, { id }) => {
          asked.push(id);
          return store();
        },
        report: () => Promise.reject(new ApiError("unreachable")),
      }),
    },
  });
  onTestFinished(() => daemon.close());
  client = createDaemonClient(home);
  const unused = () => Promise.reject(new Error("unused"));
  context = {
    ...{ version: "1.2.3", machine: "workstation", os: "Linux" },
    ...{ mode: "direct", signal: new AbortController().signal },
    ...{ daemon: client, store: credentials, env: {} },
    auth: { login: unused, logout: unused, status: unused },
  };
  await client.request("observe", {
    observation: {
      ...{ agent: "codex", sessionId: A },
      occurredAt: new Date().toISOString(),
      event: { type: "session.started", source: "startup" },
    },
  });
});
const run = (line: string, extra: Partial<Context> = {}) =>
  execute(line.split(" "), { ...context, ...extra });
const remoteOf = async () =>
  (await client.request("sessions", {})).sessions[0]?.remote;

it("needs a shared session, and names what will be sent before a yes", async () => {
  await run(`track ${A}`);
  expect(await run(`remote ${A} --yes`)).toMatchObject({ code: 1 });
  expect(consent).toEqual([]);
  await run(`share ${A} --yes`);
  const asked = await run(`remote ${A}`);
  expect(asked.code).toBe(1);
  expect(asked.message).toContain("Remote answers are off");
  expect(asked.message).toContain(server);
  expect(asked.message).toContain("not every secret can be recognized");
  expect(asked.message).toContain("after 2 minutes without an answer");
  expect(await remoteOf()).toBeUndefined();

  expect(await run(`remote ${A} --yes`)).toMatchObject({ code: 0 });
  expect(await remoteOf()).toBe(true);
  expect(consent).toEqual([true]);

  expect(await run(`unremote ${A}`)).toMatchObject({ code: 0 });
  expect(await remoteOf()).toBeUndefined();
});
it("cannot be turned on by an agent", async () => {
  await run(`track ${A}`);
  await run(`share ${A} --yes`);
  const refused = await run(`remote ${A} --yes`, {
    env: { CLAUDECODE: "1" },
  });
  expect(refused.code).toBe(1);
  expect(await remoteOf()).toBeUndefined();
});
it("stays off when the server did not agree", async () => {
  await run(`track ${A}`);
  await run(`share ${A} --yes`);
  reachable = false;
  expect(await run(`remote ${A} --yes`)).toMatchObject({ code: 1 });
  expect(await remoteOf()).toBeUndefined();
});

it("ending one session never turns another one off that is just starting", async () => {
  const B = A.replace(/a$/u, "b");
  const share = async (id: string) => {
    await client.request("track", { selector: { agent: "codex", id } });
    await client.request("share", {
      selector: { agent: "codex", id },
      destination: { server, deviceId: A },
    });
  };
  await client.request("observe", {
    observation: {
      ...{ agent: "codex", sessionId: B },
      occurredAt: new Date().toISOString(),
      event: { type: "session.started", source: "startup" },
    },
  });
  await share(A);
  await share(B);
  const enable = (id: string) =>
    client.request("remote", {
      selector: { agent: "codex", id },
      destination: { server, deviceId: A },
    });
  const disable = (id: string) =>
    client.request("unremote", { selector: { agent: "codex", id } });
  await enable(A);
  let answer = () => undefined as void;
  slow = new Promise((resolve) => (answer = resolve));
  const second = enable(B);
  await vi.waitFor(() => {
    expect(consent).toEqual([true, true]);
  });
  await disable(A);
  await new Promise((resolve) => setTimeout(resolve, 50));
  answer();
  expect((await second).session.remote).toBe(true);
  await new Promise((resolve) => setTimeout(resolve, 100));
  // The last word that the server heard has to be yes.
  expect(consent.at(-1)).toBe(true);
  await disable(B);
  await vi.waitFor(() => {
    expect(consent.at(-1)).toBe(false);
  });
});

it("asks the server again when only its answer was lost", async () => {
  const selector = { agent: "codex", id: A } as const;
  const destination = { server, deviceId: A };
  await client.request("track", { selector });
  await client.request("share", { selector, destination });
  await client.request("remote", { selector, destination });
  const ask = () =>
    client.request("ask", {
      observation: {
        ...{ agent: "codex", sessionId: A },
        occurredAt: new Date().toISOString(),
        event: { type: "permission.requested", tool: "shell" },
      },
      request: {
        ...{ kind: "permission", category: "shell", detail: "ls" },
        allowed: ["approve", "deny"],
      },
    });
  const expiresAt = "2099-01-01T00:00:00.000Z";
  // The first request arrived, but the connection broke before the answer.
  store = () => {
    store = () => Promise.resolve({ status: "registered", expiresAt });
    return Promise.reject(new ApiError("unreachable"));
  };
  const { interventionId } = await ask();
  await vi.waitFor(() => {
    expect(asked).toEqual([interventionId, interventionId]);
  });
  const waiting = async () =>
    (await client.request("status", {})).remote.waiting;
  expect(await waiting()).toBe(1);
  // While the server is really gone, the agent is not held up for long.
  store = () => Promise.reject(new ApiError("unreachable"));
  const started = Date.now();
  const second = await ask();
  const { decision } = await client.request(
    "await",
    { interventionId: second.interventionId ?? "" },
    { timeoutMs: 5_000 },
  );
  expect(decision).toBeNull();
  expect(Date.now() - started).toBeLessThan(2_500);
  // The machine's own list says that it was asked, but never what.
  const news = async () =>
    (await client.request("activity", { after: 0 })).entries.flatMap(
      ({ what }) => (what.kind === "remote" ? [what] : []),
    );
  const permission = { kind: "remote", request: "permission" };
  await vi.waitFor(
    async () => {
      // No hook came to wait for the first one. The second was never there.
      expect(await news()).toEqual([
        { ...permission, step: "asked" },
        { ...permission, step: "closed", reason: "receiver_gone" },
      ]);
    },
    { timeout: 5_000 },
  );
}, 12_000);

it("never reports questions of one account with another", () => {
  const journal = new Journal(join(home, "journal.db"));
  onTestFinished(() => {
    journal.close();
  });
  const close = () => {
    journal.open(A, "one");
    journal.finish(A, { outcome: "closed", reason: "timed_out" });
  };
  close();
  expect(journal.nextReport("one")?.body).toMatchObject({ id: A });
  // After pairing with another account the old reports are gone for good.
  expect(journal.nextReport("two")).toBeUndefined();
  expect(journal.nextReport("one")).toBeUndefined();
  journal.clear();
  close();
  journal.clear();
  expect(journal.hasReports()).toBe(false);
});
