import type { ReactNode } from "react";
import { act, render } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { Api } from "@matka/client";
import type {
  InterventionView,
  SessionSummary,
  Signal,
  TimelineEvent,
} from "@matka/protocol";
import { AccountProvider } from "../src/lib/account";
import type { Config } from "../src/lib/config";

export const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const at = (seconds = 0) =>
  new Date(Date.now() + seconds * 1_000).toISOString();

export const session = (
  n: number,
  more: Partial<SessionSummary> = {},
): SessionSummary => ({
  id: uuid(n),
  agent: "claude_code",
  agentSessionId: `agent-session-0000000${String(n)}`,
  machine: { id: uuid(900), name: "workstation", revoked: false },
  ...{ status: "working", tracking: "active", stale: false },
  ...{ startedAt: at(-600), lastEventAt: at(-30) },
  ...{ endedAt: null, endReason: null, waiting: 0, lastEvent: null },
  ...more,
});
export const question = (
  n: number,
  more: Partial<InterventionView> = {},
): InterventionView => ({
  ...{ id: uuid(100 + n), sessionId: uuid(n), agent: "claude_code" },
  agentSessionId: `agent-session-0000000${String(n)}`,
  machine: { id: uuid(900), name: "workstation", revoked: false },
  request: {
    ...{
      kind: "permission",
      category: "shell",
      detail: `rm -r build${String(n)}`,
    },
    allowed: ["approve", "deny"],
  },
  ...{ state: "waiting", reason: null, decision: null, answeredAt: null },
  ...{ createdAt: at(-10), expiresAt: at(300), now: at() },
  ...more,
});
export const event = (seq: number): TimelineEvent => ({
  ...{ id: uuid(5_000 + seq), seq: String(seq) },
  ...{ occurredAt: at(seq - 1_000), receivedAt: at(seq - 1_000) },
  ...{ status: "working", source: "UserPromptSubmit" },
  event: { type: "prompt.submitted" },
});

export type Fake = {
  sessions: SessionSummary[];
  questions: InterventionView[];
  events: TimelineEvent[];
  devices: unknown[];
  decide: jest.Mock;
  revoke: jest.Mock;
  list: jest.Mock;
  failing?: Error | undefined;
};
/** A server that answers from memory. */
export function fakeApi(start: Partial<Fake> = {}) {
  const fake: Fake = {
    ...{ sessions: [], questions: [], events: [], devices: [] },
    ...{ decide: jest.fn(), revoke: jest.fn(), list: jest.fn() },
    ...start,
  };
  const query = <I, O>(read: (input: I) => O) => ({
    query: (input: I) =>
      fake.failing
        ? Promise.reject(fake.failing)
        : Promise.resolve().then(() => read(input)),
  });
  const api = {
    sessions: {
      list: query((input: { status?: string[] }) => {
        fake.list(input);
        return {
          items: fake.sessions.filter(
            ({ status }) => !input.status || input.status.includes(status),
          ),
          nextCursor: null,
        };
      }),
      get: query(({ sessionId }: { sessionId: string }) =>
        fake.sessions.find(({ id }) => id === sessionId),
      ),
      events: query(() => ({ items: fake.events, nextCursor: null })),
    },
    interventions: {
      list: query(() => ({ items: fake.questions, nextCursor: null })),
      get: query(({ id }: { id: string }) =>
        fake.questions.find((one) => one.id === id),
      ),
      decide: { mutate: fake.decide },
    },
    devices: {
      list: query(() => fake.devices),
      revoke: { mutate: fake.revoke },
    },
  } as unknown as Api;
  return { api, fake };
}

export const testConfig: Config = {
  clerkKey: "pk_test_x",
  origin: "https://matka.example",
  trpcUrl: "https://matka.example/trpc",
  streamUrl: "https://matka.example/v1/stream",
};

/** The page stream, written to by hand. */
export function fakeStream() {
  const opened: { signal: AbortSignal; headers: Record<string, string> }[] = [];
  let send: ReadableStreamDefaultController<Uint8Array> | undefined;
  const say = (signal: Signal) => {
    send?.enqueue(
      new TextEncoder().encode(`data: ${JSON.stringify(signal)}\n\n`),
    );
  };
  const fetch = jest.fn(
    (
      _url: string,
      init: { signal: AbortSignal; headers: Record<string, string> },
    ) => {
      opened.push(init);
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          send = controller;
        },
      });
      init.signal.addEventListener("abort", () => {
        try {
          send?.error(new Error("aborted"));
        } catch {
          // Already closed.
        }
      });
      setTimeout(() => {
        say({ type: "ready" });
      }, 0);
      return Promise.resolve({ ok: true, status: 200, body });
    },
  );
  global.fetch = fetch as unknown as typeof global.fetch;
  return {
    opened,
    live: () => opened.filter(({ signal }) => !signal.aborted).length,
    say: (signal: Signal) =>
      act(async () => {
        say(signal);
        await Promise.resolve();
      }),
  };
}

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
export const wrap = (api: Api, children: ReactNode, who = "alice") => (
  <SafeAreaProvider initialMetrics={metrics}>
    <AccountProvider
      key={who}
      config={testConfig}
      client={api}
      getToken={getToken}
    >
      {children}
    </AccountProvider>
  </SafeAreaProvider>
);
const getToken = () => Promise.resolve("token");
export const show = (api: Api, children: ReactNode) =>
  render(wrap(api, children));
