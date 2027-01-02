import type { ReactNode } from "react";
import { act, render } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { Api } from "@matka/client";
import { fakeLive } from "@matka/client/testing";
import type {
  InterventionView,
  LaunchControls,
  LaunchTarget,
  LaunchView,
  LiveMessage,
  SessionSummary,
  SubagentList,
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
  ...{ promptInputId: null, commands: [], machineConnected: true },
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
  activity: unknown[];
  audit: unknown[];
  connections: unknown[];
  disconnect: jest.Mock;
  decide: jest.Mock;
  revoke: jest.Mock;
  list: jest.Mock;
  terminal: jest.Mock;
  subagents: SubagentList;
  targets: LaunchTarget[];
  controls: LaunchControls;
  launches: LaunchView[];
  launch: jest.Mock;
  failing?: Error | undefined;
};
/** A server that answers from memory. */
export function fakeApi(start: Partial<Fake> = {}) {
  const fake: Fake = {
    ...{ sessions: [], questions: [], events: [], devices: [], activity: [] },
    ...{ audit: [], connections: [], disconnect: jest.fn() },
    ...{
      decide: jest.fn(),
      revoke: jest.fn(),
      list: jest.fn(),
      terminal: jest.fn(),
      launch: jest.fn(),
    },
    ...{
      targets: [],
      launches: [],
      controls: { stop: null, resume: null, change: null },
    },
    subagents: {
      ...{ coverage: "nested", items: [], helpers: 0, unclear: 0, more: false },
    },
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
      activity: query(() => ({ items: fake.activity, nextCursor: null })),
      terminal: { query: fake.terminal },
      subagents: query(() => fake.subagents),
    },
    launches: {
      targets: query(() => ({ items: fake.targets })),
      controls: query(() => fake.controls),
      list: query(() => ({ items: fake.launches, nextCursor: null })),
      get: query(({ id }: { id: string }) =>
        fake.launches.find((one) => one.id === id),
      ),
      request: { mutate: fake.launch },
      cancel: { mutate: jest.fn() },
    },
    interventions: {
      list: query(() => ({ items: fake.questions, nextCursor: null })),
      get: query(({ id }: { id: string }) =>
        fake.questions.find((one) => one.id === id),
      ),
      audit: query(() => ({ items: fake.audit, nextCursor: null })),
      decide: { mutate: fake.decide },
    },
    connections: {
      list: query(() => ({
        ...{ resource: "https://matka.example/mcp", items: fake.connections },
      })),
      revoke: { mutate: fake.disconnect },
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
  liveUrl: "https://matka.example/v1/live",
};

/** The live connection, written to by hand. */
export function fakeStream() {
  const live = fakeLive();
  global.fetch = live.fetch;
  global.WebSocket = live.Socket;
  return {
    ...live,
    live: () => live.open().length,
    say: (message: LiveMessage | Record<string, unknown>) =>
      act(async () => {
        live.last().say(message);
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
