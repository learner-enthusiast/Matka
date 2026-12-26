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
  readPages,
  refusal,
  scopeWords,
  setupSteps,
  type Api,
} from "@matka/client";
import { Button, Problem, Select } from "../ui";
import { WithApi } from "../WithApi";
import { AccessFields, smallestGrant, type Targets } from "./Access";

const muted = "text-body leading-5 text-muted-foreground";
const panel = "rounded-panel border border-border bg-card";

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

  const { resource, connections = [], targets } = shown ?? {};
  const active = connections.filter(({ state }) => state === "active");
  const ended = connections.filter(({ state }) => state !== "active");
  return (
    <div className="w-full max-w-2xl">
      <h1 className="text-heading font-semibold tracking-tight">
        Connected agents
      </h1>
      <p className={"mt-1 " + muted}>
        Agents that can follow your sessions through MCP, and do more if you
        allow it. Each one signs in as you and can be revoked by itself. Matka
        knows the connection, not which conversation uses it.
      </p>
      <Problem text={error} retry={load} />
      {!shown && !error && (
        <p role="status" className={"mt-6 " + muted}>
          Loading connected agents…
        </p>
      )}
      {resource === null && (
        <p className={`mt-6 p-6 text-body leading-5 ${panel}`}>
          This server does not offer MCP. Its administrator can turn it on with
          MATKA_MCP_URL.
        </p>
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
              className="mt-6"
              onClick={() => {
                setAdding(true);
                setAdded("");
              }}
            >
              Connect an agent
            </Button>
          )}
          {!active.length && !adding && (
            <p className={`mt-6 p-6 text-body leading-5 ${panel}`}>
              No agent is connected.
            </p>
          )}
          {active.length > 0 && (
            <ul className="mt-6 flex flex-col gap-3">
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
        <details className="mt-6">
          <summary className="min-h-8 cursor-pointer rounded-small text-body text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
            {String(ended.length)} earlier{" "}
            {ended.length === 1 ? "connection" : "connections"}
          </summary>
          <ul className={`mt-2 divide-y divide-border ${panel}`}>
            {ended.map(({ id, name, state, revokedAt, expiresAt }) => (
              <li key={id} className="px-4 py-3 text-body leading-5">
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
          deadline(),
        ),
      );
    } catch (cause) {
      setError(refusal(cause));
      setBusy(false);
    }
  }
  return (
    <form
      aria-labelledby={title}
      noValidate
      className={`mt-6 p-4 ${panel}`}
      onSubmit={(event) => {
        event.preventDefault();
        void create();
      }}
    >
      <h2 id={title} className="text-body font-semibold">
        Connect an agent
      </h2>
      <label htmlFor={field} className={"mt-3 block " + muted}>
        Name
      </label>
      <input
        ref={input}
        id={field}
        name="name"
        autoComplete="off"
        maxLength={80}
        placeholder="Laptop helper…"
        value={name}
        aria-invalid={missing}
        aria-describedby={missing ? wrong : undefined}
        className="mt-1 block min-h-10 w-full rounded-field border border-border bg-input px-3 text-body text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
        onChange={(event) => {
          setName(event.currentTarget.value);
          setMissing(false);
        }}
      />
      {missing && (
        <p id={wrong} role="alert" className="mt-1 text-body leading-5">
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
        <Button type="submit" disabled={busy}>
          {busy ? "Connecting…" : "Create connection"}
        </Button>
        <Button variant="secondary" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      </div>
      <p role="alert" className="text-body leading-5 [&:not(:empty)]:mt-3">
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
      setNote(await change());
      setMode("view");
      heading.current?.focus();
    } catch (cause) {
      setError(refusal(cause));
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
    <li className={`p-4 ${panel}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            ref={heading}
            tabIndex={-1}
            translate="no"
            className="text-body font-medium break-words outline-none"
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
      <p role="status" className="text-body leading-5 [&:not(:empty)]:mt-2">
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
          <details className="mt-2" open={isNew || !lastUsedAt}>
            <summary className="min-h-8 cursor-pointer rounded-small text-body text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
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
                deadline(),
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
            <Button type="submit" disabled={busy}>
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
          <p className="mt-3 text-body leading-5 break-words">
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
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await api.connections.revoke.mutate(
                    { connectionId: id },
                    deadline(),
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
      <p role="alert" className="text-body leading-5 [&:not(:empty)]:mt-3">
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
            <p className="text-body leading-5">{say}</p>
            <pre
              tabIndex={0}
              aria-label={say}
              translate="no"
              className="mt-1 overflow-x-auto rounded-field border border-border bg-input p-3 text-body leading-5 focus-visible:ring-2 focus-visible:ring-ring"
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
    <section aria-labelledby="record" className="mt-8">
      <h2 id="record" className="text-body font-semibold">
        What they did
      </h2>
      <p className={"mt-1 " + muted}>
        Changes and refused attempts, newest first. Reading is not listed.
      </p>
      <Problem text={error} retry={load} />
      {data && data.items.length > 0 && (
        <ul className={`mt-3 divide-y divide-border ${panel}`}>
          {data.items.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-2 text-body leading-5"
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
        <Button
          variant="secondary"
          className="mt-3"
          onClick={() => {
            setPages((old) => old + 1);
          }}
        >
          Show older entries
        </Button>
      )}
    </section>
  );
}
