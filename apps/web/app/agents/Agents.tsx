"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  type ConnectionView,
  type McpAuditEntry,
  type McpClientKind,
} from "@matka/protocol";
import {
  agentActionText,
  clientNames,
  connectionStates,
  deadline,
  exactly,
  moment,
  problem,
  PROVIDER_MS,
  readPages,
  refusal,
  scopeWords,
  setupSteps,
  type Api,
} from "@matka/client";
import { Input } from "@/components/ui/input";
import { NothingYet } from "../NothingYet";
import { done, failed, found, lost } from "../notify";
import { Loading } from "../Loading";
import { label, muted, panel } from "../look";
import { Button, More, PageHead, Problem, Select } from "../ui";
import { WithApi } from "../WithApi";
import { AccessFields, smallestGrant, type Targets } from "./Access";

export function Agents() {
  return <WithApi>{(api) => <AgentsView api={api} />}</WithApi>;
}

type Shown = {
  resource: string | null;
  connections: ConnectionView[];
  targets: Targets;
};

export function AgentsView({ api }: { api: Api }) {
  const [shown, setShown] = useState<Shown>();
  const [part] = useState(() => ({}));
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState("");
  /** Counts changes, so the record below is read again. */
  const [version, setVersion] = useState(0);
  const load = useCallback(async () => {
    try {
      const [{ resource, items }, devices, sessions] = await Promise.all([
        api.connections.list.query(undefined, deadline()),
        api.devices.list.query(undefined, deadline()),
        api.sessions.list.query({ limit: 100, tracking: "active" }, deadline()),
      ]);
      setShown({
        ...{ resource, connections: items },
        targets: { devices, sessions: sessions.items },
      });
      setVersion((old) => old + 1);
      setError("");
    } catch (cause) {
      setError(problem(cause));
    }
  }, [api]);
  useEffect(() => {
    void load();
    // Another tab or an agent may have changed something meanwhile.
    const again = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", again);
    return () => {
      document.removeEventListener("visibilitychange", again);
    };
  }, [load]);

  useEffect(() => {
    if (error) lost(part, error, load);
    else found(part);
  }, [part, error, load]);
  useEffect(
    () => () => {
      found(part, true);
    },
    [part],
  );

  const { resource, connections = [], targets } = shown ?? {};
  const active = connections.filter(({ state }) => state === "active");
  const ended = connections.filter(({ state }) => state !== "active");
  return (
    <div className="arrive w-full">
      <PageHead
        title="Connected agents"
        lead="Agents that can follow your sessions through MCP, and do more if you allow it. Each one signs in as you and can be revoked by itself. Matka knows the connection, not which conversation uses it."
      />
      <Problem text={error} retry={load} />
      {!shown && !error && <Loading>Loading connected agents…</Loading>}
      {resource === null && (
        <NothingYet title="This server does not offer MCP.">
          Its administrator can turn it on with MATKA_MCP_URL.
        </NothingYet>
      )}
      {resource && targets && (
        <>
          {adding ? (
            <NewAgent
              api={api}
              targets={targets}
              onCancel={() => {
                setAdding(false);
              }}
              onDone={async ({ id }) => {
                setAdded(id);
                await load();
                setAdding(false);
              }}
            />
          ) : (
            <Button
              className="mt-8"
              onClick={() => {
                setAdding(true);
                setAdded("");
              }}
            >
              Connect an agent
            </Button>
          )}
          {!active.length && !adding && (
            <NothingYet title="No agent is connected.">
              Connect one to let it follow your sessions. You decide what it may
              see and do.
            </NothingYet>
          )}
          {active.length > 0 && (
            <ul className="mt-6 flex flex-col gap-4">
              {active.map((connection) => (
                <Agent
                  key={connection.id}
                  isNew={connection.id === added}
                  {...{ api, connection, resource, targets, reload: load }}
                />
              ))}
            </ul>
          )}
        </>
      )}
      {ended.length > 0 && (
        <details className="more mt-6">
          <summary className="min-h-9 rounded-small text-body font-medium text-muted-foreground hover:text-foreground">
            {String(ended.length)} earlier{" "}
            {ended.length === 1 ? "connection" : "connections"}
          </summary>
          <ul className={`mt-2 divide-y divide-border ${panel}`}>
            {ended.map(({ id, name, state, revokedAt, expiresAt }) => (
              <li key={id} className="px-5 py-4 text-body leading-6">
                <span className="break-words" translate="no">
                  {name}
                </span>
                <span className="text-muted-foreground">
                  {" · "}
                  {connectionStates[state]} {moment(revokedAt ?? expiresAt)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {connections.length > 0 && <Record api={api} version={version} />}
    </div>
  );
}

const kinds = (["claude_code", "codex", "other"] as const).map(
  (kind) => [kind, clientNames[kind]] as const,
);
const days = [7, 30, 90, 365].map(
  (count) => [String(count), `${String(count)} days`] as const,
);

function NewAgent({
  api,
  targets,
  onCancel,
  onDone,
}: {
  api: Api;
  targets: Targets;
  onCancel: () => void;
  onDone: (connection: ConnectionView) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<McpClientKind>("claude_code");
  const [expiry, setExpiry] = useState("90");
  const [grant, setGrant] = useState(smallestGrant);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [field, title, wrong] = [useId(), useId(), useId()];
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    input.current?.focus();
  }, []);
  async function create() {
    if (!name.trim()) {
      setMissing(true);
      input.current?.focus();
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onDone(
        await api.connections.create.mutate(
          {
            ...{ ...grant, name, clientKind: kind },
            expiresInDays: Number(expiry),
          },
          deadline(PROVIDER_MS),
        ),
      );
    } catch (cause) {
      setError(failed("The connection was not confirmed", refusal(cause)));
      setBusy(false);
    }
  }
  return (
    <form
      aria-labelledby={title}
      noValidate
      className={`mt-8 max-w-3xl animate-arrive p-5 sm:p-7 ${panel}`}
      onSubmit={(event) => {
        event.preventDefault();
        void create();
      }}
    >
      <h2 id={title} className="text-heading leading-7 font-bold">
        Connect an agent
      </h2>
      <label htmlFor={field} className={"mt-4 " + label}>
        Name
      </label>
      <Input
        ref={input}
        id={field}
        name="name"
        autoComplete="off"
        maxLength={80}
        placeholder="Laptop helper…"
        value={name}
        aria-invalid={missing}
        aria-describedby={missing ? wrong : undefined}
        className="mt-1.5"
        onChange={(event) => {
          setName(event.currentTarget.value);
          setMissing(false);
        }}
      />
      {missing && (
        <p
          id={wrong}
          role="alert"
          className="mt-1.5 text-body leading-6 font-medium text-fail"
        >
          Enter a name, so that you recognize it later.
        </p>
      )}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Select
          label="Program"
          value={kind}
          options={kinds}
          onChange={(value) => {
            setKind(kinds.find(([one]) => one === value)?.[0] ?? "other");
          }}
        />
        <Select
          label="Ends after"
          value={expiry}
          options={days}
          onChange={setExpiry}
        />
      </div>
      <AccessFields grant={grant} targets={targets} onChange={setGrant} />
      <div className="mt-4 flex flex-wrap gap-3">
        <Button type="submit" pending={busy}>
          {busy ? "Connecting…" : "Create connection"}
        </Button>
        <Button variant="secondary" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      </div>
      <p
        role="alert"
        className="text-body leading-6 font-medium text-fail [&:not(:empty)]:mt-3"
      >
        {error}
      </p>
    </form>
  );
}

const plural = (count: number, one: string) =>
  `${String(count)} ${one}${count === 1 ? "" : "s"}`;
function reach({ access }: ConnectionView): string {
  if (access.allDevices) return "Everything you share, also later";
  const { devices, sessionIds } = access;
  const later = devices.filter(({ futureRuns }) => futureRuns).length;
  const parts = [
    ...(devices.length
      ? [
          plural(devices.length, "machine") +
            (later ? ` (${String(later)} with later sessions)` : ""),
        ]
      : []),
    ...(sessionIds.length ? [plural(sessionIds.length, "session")] : []),
  ];
  return parts.join(" and ") || "No sessions yet";
}

function Agent({
  api,
  connection,
  resource,
  targets,
  reload,
  isNew,
}: {
  api: Api;
  connection: ConnectionView;
  resource: string;
  targets: Targets;
  reload: () => Promise<void>;
  isNew: boolean;
}) {
  const { id, name, clientKind, lastUsedAt, expiresAt } = connection;
  const [mode, setMode] = useState<"view" | "change" | "revoke">("view");
  const [grant, setGrant] = useState(smallestGrant);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (isNew) heading.current?.focus();
  }, [isNew]);
  async function run(change: () => Promise<string>) {
    setBusy(true);
    setError("");
    try {
      const said = await change();
      setNote(said);
      done(said ? `${name} has new access` : `${name} is revoked`);
      setMode("view");
      heading.current?.focus();
    } catch (cause) {
      setError(failed(`${name} was not changed`, refusal(cause)));
    } finally {
      setBusy(false);
      await reload();
    }
  }
  const back = () => {
    setMode("view");
    setError("");
    heading.current?.focus();
  };
  const words = scopeWords(connection.scopes);
  return (
    <li className={`p-5 sm:p-6 ${panel}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            ref={heading}
            tabIndex={-1}
            translate="no"
            className="text-heading leading-7 font-bold break-words outline-none"
          >
            {name}
          </h2>
          <p className={muted}>
            {clientNames[clientKind]} ·{" "}
            {lastUsedAt ? `Last used ${moment(lastUsedAt)}` : "Never used"} ·
            Ends {moment(expiresAt)}
          </p>
          <p className={muted}>Sees: {reach(connection)}</p>
        </div>
        {mode === "view" && (
          <div className="flex gap-3">
            <Button
              variant="secondary"
              aria-label={`Change access of ${name}`}
              onClick={() => {
                setGrant({
                  scopes: connection.scopes,
                  access: connection.access,
                });
                setNote("");
                setMode("change");
              }}
            >
              Change
            </Button>
            <Button
              variant="secondary"
              aria-label={`Revoke ${name}`}
              onClick={() => {
                setNote("");
                setMode("revoke");
              }}
            >
              Revoke
            </Button>
          </div>
        )}
      </div>
      <p role="status" className="text-body leading-6 [&:not(:empty)]:mt-2">
        {note}
      </p>
      {mode === "view" && (
        <>
          <ul className={"mt-2 list-disc pl-5 " + muted}>
            {words.map((word) => (
              <li key={word}>{word}</li>
            ))}
            {!words.length && <li>See nothing but its own connection</li>}
          </ul>
          <details className="more mt-2" open={isNew || !lastUsedAt}>
            <summary className="min-h-9 rounded-small text-body font-medium text-muted-foreground hover:text-foreground">
              How to connect it
            </summary>
            <Setup connection={connection} resource={resource} />
          </details>
        </>
      )}
      {mode === "change" && (
        <form
          aria-label={`Access of ${name}`}
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              await api.connections.update.mutate(
                { connectionId: id, ...grant },
                deadline(PROVIDER_MS),
              );
              return grant.scopes.every((scope) =>
                connection.scopes.includes(scope),
              )
                ? "Saved. It counts from now on."
                : "Saved. For the new permissions, connect it again as described below.";
            });
          }}
        >
          <AccessFields grant={grant} targets={targets} onChange={setGrant} />
          <div className="mt-4 flex flex-wrap gap-3">
            <Button type="submit" pending={busy}>
              {busy ? "Saving…" : "Save access"}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={back}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      {mode === "revoke" && (
        <div role="group" aria-label={`Confirm revoking ${name}`}>
          <p className="mt-3 text-body leading-6 break-words">
            Revoke {name}? It loses access immediately, and messages that nobody
            read yet are withdrawn. What it did before stays done. Other agents
            stay connected.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button
              variant="secondary"
              autoFocus
              disabled={busy}
              onClick={back}
            >
              Keep connection
            </Button>
            <Button
              variant="danger"
              pending={busy}
              onClick={() =>
                void run(async () => {
                  await api.connections.revoke.mutate(
                    { connectionId: id },
                    deadline(PROVIDER_MS),
                  );
                  return "";
                })
              }
            >
              {busy ? "Revoking…" : "Revoke access"}
            </Button>
          </div>
        </div>
      )}
      <p
        role="alert"
        className="text-body leading-6 font-medium text-fail [&:not(:empty)]:mt-3"
      >
        {error}
      </p>
    </li>
  );
}

function Setup({
  connection,
  resource,
}: {
  connection: ConnectionView;
  resource: string;
}) {
  const [copied, setCopied] = useState("");
  return (
    <div className="mt-1">
      <ol className="flex flex-col gap-3">
        {setupSteps(connection, resource).map(({ say, copy }, index) => (
          <li key={say}>
            <p className="text-body leading-6">{say}</p>
            <pre
              tabIndex={0}
              aria-label={say}
              translate="no"
              className="mt-1.5 overflow-x-auto rounded-field bg-well px-4 py-3 font-mono text-[0.9375rem] leading-6"
            >
              {copy}
            </pre>
            <Button
              variant="secondary"
              className="mt-2"
              aria-label={`Copy step ${String(index + 1)}`}
              onClick={() => {
                navigator.clipboard.writeText(copy).then(
                  () => {
                    setCopied(`Step ${String(index + 1)} copied.`);
                  },
                  () => {
                    setCopied("Copying failed. Select the text instead.");
                  },
                );
              }}
            >
              Copy
            </Button>
          </li>
        ))}
      </ol>
      <p role="status" className={"min-h-5 mt-2 " + muted}>
        {copied}
      </p>
      <p className={muted}>
        This holds no password. Access begins when you sign in as yourself.
      </p>
    </div>
  );
}

function Record({ api, version }: { api: Api; version: number }) {
  const [pages, setPages] = useState(1);
  const [data, setData] = useState<{ items: McpAuditEntry[]; more: boolean }>();
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      setData(
        await readPages<McpAuditEntry>(pages, (cursor) =>
          api.connections.audit.query({ cursor, limit: 25 }, deadline()),
        ),
      );
      setError("");
    } catch (cause) {
      setError(problem(cause));
    }
  }, [api, pages]);
  useEffect(() => {
    void load();
  }, [load, version]);
  return (
    <section aria-labelledby="record" className="mt-12">
      <h2 id="record" className="text-heading leading-7 font-bold">
        What they did
      </h2>
      <p className={"mt-1 " + muted}>
        Changes and refused attempts, newest first. Reading is not listed.
      </p>
      <Problem text={error} retry={load} />
      {data?.items.length === 0 && (
        <p className="mt-3 text-body">They changed nothing so far.</p>
      )}
      {data && data.items.length > 0 && (
        <ul className={`mt-3 divide-y divide-border ${panel}`}>
          {data.items.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-wrap items-baseline justify-between gap-x-4 px-5 py-3.5 text-body leading-6"
            >
              <p className="min-w-0 break-words">
                <span className="font-medium" translate="no">
                  {entry.connection.name}
                </span>
                {": "}
                {agentActionText(entry)}
              </p>
              <time
                dateTime={entry.at}
                className="text-muted-foreground tabular-nums"
              >
                {exactly(entry.at)}
              </time>
            </li>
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
          Show older entries
        </More>
      )}
    </section>
  );
}
