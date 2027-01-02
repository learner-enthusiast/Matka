"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  agentKindSchema,
  DEVICE_ACTIVATE_PATH,
  NEW_AGENT_PATH,
  SESSIONS_PATH,
  sessionStatusSchema,
  type SessionSummary,
} from "@matka/protocol";
import {
  agentNames,
  ago,
  type Api,
  clock,
  eventWords,
  exactly,
  readPages,
  sessionName,
  sessionState,
  statusWords,
} from "@matka/client";
import { LiveStatus, useResource } from "../Live";
import { OpenQuestions } from "../Questions";
import { Button, Problem, Select, useNow } from "../ui";
import { WithApi } from "../WithApi";

export function Sessions() {
  return <WithApi live>{(api) => <SessionsView api={api} />}</WithApi>;
}
export function SessionsView({ api }: { api: Api }) {
  return (
    <div className="w-full max-w-2xl">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h1 className="text-heading font-semibold tracking-tight">Sessions</h1>
        <LiveStatus />
      </div>
      <p className="mt-3">
        <Link
          href={NEW_AGENT_PATH}
          className="inline-flex min-h-10 items-center rounded-control bg-primary px-4 py-2 text-body font-medium text-primary-foreground transition-colors duration-(--duration-controls) hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card motion-reduce:transition-none forced-colors:border"
        >
          New agent
        </Link>
      </p>
      <OpenQuestions api={api} />
      <SessionList api={api} />
    </div>
  );
}

type Filters = Record<"status" | "agent" | "machine" | "search", string>;
/** Filters live in the address, so a view can be reloaded and shared. */
function readFilters(): Filters {
  const query = new URLSearchParams(window.location.search);
  const text = (name: string) => query.get(name) ?? "";
  const known = (options: readonly string[], value: string) =>
    options.includes(value) ? value : "";
  const machine = text("machine");
  return {
    status: known(["shared", ...sessionStatusSchema.options], text("status")),
    agent: known(agentKindSchema.options, text("agent")),
    machine: /^[0-9a-f-]{36}$/u.test(machine) ? machine : "",
    search: text("search").slice(0, 100),
  };
}

function SessionList({ api }: { api: Api }) {
  const [filters, setFilters] = useState(readFilters);
  const [search, setSearch] = useState(filters.search);
  const [pages, setPages] = useState(1);
  const change = useCallback((next: Partial<Filters>) => {
    setPages(1);
    setFilters((old) => ({ ...old, ...next }));
  }, []);
  useEffect(() => {
    const query = new URLSearchParams(
      Object.entries(filters).filter(([, value]) => value),
    ).toString();
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + (query ? `?${query}` : ""),
    );
  }, [filters]);
  useEffect(() => {
    if (search === filters.search) return;
    const timer = setTimeout(() => {
      change({ search });
    }, 300);
    return () => {
      clearTimeout(timer);
    };
  }, [search, filters.search, change]);

  const load = useCallback(
    ({ signal }: { signal: AbortSignal }) => {
      const status = sessionStatusSchema.safeParse(filters.status).data;
      const agent = agentKindSchema.safeParse(filters.agent).data;
      const text = filters.search.trim();
      return readPages(pages, (cursor) =>
        api.sessions.list.query(
          {
            cursor,
            ...(status ? { status: [status] } : {}),
            ...(filters.status === "shared" ? { tracking: "active" } : {}),
            ...(agent ? { agent } : {}),
            ...(filters.machine ? { deviceId: filters.machine } : {}),
            ...(text ? { search: text } : {}),
          },
          { signal },
        ),
      );
    },
    [api, filters, pages],
  );
  const { data, error, readAt, refresh } = useResource(
    load,
    ({ type }) => type !== "ready",
  );
  const devices = useResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.devices.list.query(undefined, options),
      [api],
    ),
    ({ type }) => type === "devices",
  );
  const now = useNow();
  const filtered = Object.values(filters).some(Boolean);
  return (
    <section aria-labelledby="all" className="mt-8">
      <h2 id="all" className="text-body font-semibold">
        All sessions
      </h2>
      <form
        role="search"
        aria-label="Sessions"
        className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4"
        onSubmit={(event) => {
          event.preventDefault();
          change({ search });
        }}
      >
        <Select
          label="Status"
          value={filters.status}
          onChange={(status) => {
            change({ status });
          }}
          options={[
            ["", "Any status"],
            ["shared", "Still shared"],
            ...sessionStatusSchema.options.map(
              (status) => [status, statusWords[status]] as const,
            ),
          ]}
        />
        <Select
          label="Agent"
          value={filters.agent}
          onChange={(agent) => {
            change({ agent });
          }}
          options={[
            ["", "Any agent"],
            ...agentKindSchema.options.map(
              (agent) => [agent, agentNames[agent]] as const,
            ),
          ]}
        />
        <Select
          label="Machine"
          value={filters.machine}
          onChange={(machine) => {
            change({ machine });
          }}
          options={[
            ["", "Any machine"],
            ...(devices.data ?? []).map(({ id, name }) => [id, name] as const),
          ]}
        />
        <label className="block text-body text-muted-foreground">
          Search
          <input
            type="search"
            name="search"
            autoComplete="off"
            spellCheck={false}
            maxLength={100}
            placeholder="Machine or session ID…"
            className="mt-1 block min-h-10 w-full rounded-field border border-border bg-input px-3 text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
            value={search}
            onChange={(event) => {
              setSearch(event.currentTarget.value);
            }}
          />
        </label>
      </form>
      <Problem text={error} retry={refresh}>
        {data && readAt && `Shown as of ${clock(readAt)}.`}
      </Problem>
      <p role="status" className="mt-3 text-body text-muted-foreground">
        {!data && !error && "Loading sessions…"}
        {data?.items.length === 0 &&
          filtered &&
          "No session matches these filters."}
      </p>
      {data?.items.length === 0 && filtered && (
        <Button
          variant="secondary"
          className="mt-3"
          onClick={() => {
            setSearch("");
            change({ status: "", agent: "", machine: "", search: "" });
          }}
        >
          Clear filters
        </Button>
      )}
      {data?.items.length === 0 && !filtered && (
        <NoSessions
          paired={devices.data?.some(({ revokedAt }) => !revokedAt)}
        />
      )}
      {data && data.items.length > 0 && (
        <ul className="divide-y divide-border rounded-panel border border-border bg-card">
          {data.items.map((session) => (
            <Row key={session.id} session={session} now={now} />
          ))}
        </ul>
      )}
      {data?.more && (
        <Button
          variant="secondary"
          className="mt-3"
          onClick={() => {
            setPages((old) => old + 1);
          }}
        >
          Show more
        </Button>
      )}
    </section>
  );
}

function Row({ session, now }: { session: SessionSummary; now: number }) {
  const { waiting, lastEvent, lastEventAt } = session;
  return (
    <li className="relative p-4 hover:bg-hover">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="min-w-0 text-body font-medium break-words">
          <Link
            href={`${SESSIONS_PATH}/${session.id}`}
            // The whole row is the target, with one link to announce.
            className="rounded-small after:absolute after:inset-0 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span translate="no">{sessionName(session)}</span>
            {" on "}
            <span translate="no">{session.machine.name}</span>
          </Link>
        </h3>
        <p className="text-body text-muted-foreground">
          <time dateTime={lastEventAt} title={exactly(lastEventAt)}>
            {ago(lastEventAt, now)}
          </time>
        </p>
      </div>
      <p className="mt-1 text-body leading-5">
        {sessionState(session)}
        {waiting > 0 && (
          <strong className="font-semibold">
            {`. ${String(waiting)} ${waiting === 1 ? "question needs" : "questions need"} your answer`}
          </strong>
        )}
      </p>
      {lastEvent && (
        <p className="text-body leading-5 text-muted-foreground">
          Last event: {eventWords(lastEvent)}
        </p>
      )}
    </li>
  );
}

function NoSessions({ paired }: { paired: boolean | undefined }) {
  return (
    <div className="rounded-panel border border-border bg-card p-6">
      <p className="text-body font-medium">No sessions are shared yet</p>
      {paired === false ? (
        <p className="mt-1 text-body leading-5 text-muted-foreground">
          Run <Code>matka-cli login</Code> in a terminal first, then{" "}
          <Link
            className="rounded-small text-foreground underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring"
            href={DEVICE_ACTIVATE_PATH}
          >
            pair the machine
          </Link>
          .
        </p>
      ) : (
        <ol className="mt-2 list-decimal pl-5 text-body leading-6 text-muted-foreground">
          <li>
            Run <Code>matka-cli setup</Code> once, and keep{" "}
            <Code>matka-cli daemon</Code> open.
          </li>
          <li>
            Start Claude Code or Codex, then run <Code>matka-cli track</Code>{" "}
            and <Code>matka-cli share</Code> for its session.
          </li>
          <li>
            Run <Code>matka-cli remote</Code> as well to answer its questions
            here.
          </li>
        </ol>
      )}
    </div>
  );
}
const Code = ({ children }: { children: string }) => (
  <code translate="no" className="text-foreground">
    {children}
  </code>
);
