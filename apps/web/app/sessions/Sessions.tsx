"use client";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { cn } from "cn";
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
import { label, muted, panel, textLink } from "../look";
import { Button, More, PageHead, Problem, Select, State, useNow } from "../ui";
import { Loading } from "../Loading";
import { Pot } from "../Brand";
import { Input } from "@/components/ui/input";
import { buttonVariants } from "@/components/ui/button";
import { WithApi } from "../WithApi";
import { Commands } from "../Copy";
import { toneOf } from "./tone";

export function Sessions() {
  return <WithApi live>{(api) => <SessionsView api={api} />}</WithApi>;
}
export function SessionsView({ api }: { api: Api }) {
  return (
    <div className="w-full animate-arrive">
      <PageHead
        title="Sessions"
        lead="Your agents on all paired machines, and what they need from you."
        side={
          <>
            <LiveStatus />
            <Link href={NEW_AGENT_PATH} className={buttonVariants()}>
              New agent
            </Link>
          </>
        }
      />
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
    <section aria-labelledby="all" className="mt-14">
      <h2 id="all" className="text-heading leading-7 font-bold">
        All sessions
      </h2>
      <form
        role="search"
        aria-label="Sessions"
        className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4"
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
        <label className={label}>
          Search
          <Input
            type="search"
            name="search"
            autoComplete="off"
            spellCheck={false}
            maxLength={100}
            placeholder="Machine or session ID…"
            className="mt-1.5 font-normal"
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
      <p role="status" className={cn("mt-4 mb-3", muted, !data && "sr-only")}>
        {!data && !error && "Loading sessions…"}
        {data?.items.length === 0 &&
          filtered &&
          "No session matches these filters."}
      </p>
      {!data && !error && <Loading quiet>Loading sessions…</Loading>}
      {data?.items.length === 0 && filtered && (
        <Button
          variant="secondary"
          onClick={() => {
            setSearch("");
            change({ status: "", agent: "", machine: "", search: "" });
          }}
        >
          Clear filters
        </Button>
      )}
      {data?.items.length === 0 && !filtered && (
        <>
          {devices.data || devices.error ? (
            <NoSessions
              paired={devices.data?.some(({ revokedAt }) => !revokedAt)}
            />
          ) : (
            <Loading>Looking for your machines…</Loading>
          )}
        </>
      )}
      {data && data.items.length > 0 && (
        <ul className={cn("divide-y divide-border overflow-clip", panel)}>
          {data.items.map((session) => (
            <Row key={session.id} session={session} now={now} />
          ))}
        </ul>
      )}
      {data?.more && (
        <More
          shown={data.items.length}
          failed={error !== ""}
          onClick={() => {
            setPages((old) => old + 1);
          }}
        >
          Show more
        </More>
      )}
    </section>
  );
}

function Row({ session, now }: { session: SessionSummary; now: number }) {
  const { waiting, lastEvent, lastEventAt } = session;
  return (
    <li className="relative grid gap-x-6 gap-y-1 px-5 py-4 transition-colors hover:bg-hover has-[a:focus-visible]:bg-hover md:grid-cols-[minmax(0,5fr)_minmax(0,5fr)_7.5rem] md:items-center">
      <div className="min-w-0">
        <h3 className="text-body leading-6 font-semibold break-words">
          <Link
            href={`${SESSIONS_PATH}/${session.id}`}
            // The whole row is the target, with one link to announce.
            className="rounded-small after:absolute after:inset-0"
          >
            <span translate="no">{sessionName(session)}</span>
            <span className="font-normal text-muted-foreground">{" on "}</span>
            <span translate="no" className="font-normal text-muted-foreground">
              {session.machine.name}
            </span>
          </Link>
        </h3>
        {lastEvent && (
          <p className={muted}>Last event: {eventWords(lastEvent)}</p>
        )}
      </div>
      <p className="text-body leading-6">
        <State tone={toneOf(session)} className="font-medium">
          {sessionState(session)}
          {waiting > 0 && (
            <strong className="font-semibold">
              {`. ${String(waiting)} ${waiting === 1 ? "question needs" : "questions need"} your answer`}
            </strong>
          )}
        </State>
      </p>
      <p className={cn(muted, "tabular-nums md:text-right")}>
        <time dateTime={lastEventAt} title={exactly(lastEventAt)}>
          {ago(lastEventAt, now)}
        </time>
      </p>
    </li>
  );
}

function NoSessions({ paired }: { paired: boolean | undefined }) {
  return (
    <div className="rounded-panel border border-dashed border-strong px-5 py-10 sm:px-10 sm:py-12">
      <div className="flex flex-col items-center text-center">
        <Pot className="size-16" />
        <p className="mt-5 text-heading leading-7 font-bold">
          No sessions are shared yet
        </p>
        <p className={cn(muted, "mt-2 max-w-[56ch]")}>
          {paired === false
            ? "First pair a machine that your coding agents run on."
            : "Share a session that runs on your machine, or start one from here."}
        </p>
      </div>
      {paired === false ? (
        <div className="mx-auto mt-8 max-w-lg">
          <Commands text="matka-cli login" />
          <p className={cn(muted, "mt-4 text-center")}>
            Then{" "}
            <Link className={textLink} href={DEVICE_ACTIVATE_PATH}>
              pair the machine
            </Link>{" "}
            with the code it shows.
          </p>
        </div>
      ) : (
        <div className="mt-10 grid gap-x-10 gap-y-10 lg:grid-cols-2">
          <Way
            title="Share a session"
            commands={`matka-cli setup     # once, connects the agents that you have
matka-cli --detach  # keeps Matka running in the background
matka-cli track     # in the folder of a session that runs
matka-cli share     # your account sees its state and events
matka-cli remote    # also answer its questions here`}
          >
            For any of your agents. Run these in a terminal on the machine.
          </Way>
          <Way
            title="Start one from here"
            commands="matka-cli launch allow --folder ~/your-project --answers"
          >
            Allow a folder on the machine once. Then start agents in it from the
            browser or your phone.
            <Link
              href={NEW_AGENT_PATH}
              className={cn(
                buttonVariants({ variant: "outline" }),
                "mt-5 flex w-fit",
              )}
            >
              Start an agent
            </Link>
          </Way>
        </div>
      )}
    </div>
  );
}
function Way({
  title,
  commands,
  children,
}: {
  title: string;
  commands: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <h3 className="text-heading leading-7 font-bold">{title}</h3>
      <div className="mt-3">
        <Commands text={commands} />
      </div>
      <div className={cn(muted, "mt-4")}>{children}</div>
    </div>
  );
}
