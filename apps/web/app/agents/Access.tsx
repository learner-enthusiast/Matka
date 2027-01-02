"use client";
import { useId, type ReactNode } from "react";
import {
  mcpScopeList,
  mcpScopes,
  readScopes,
  type DeviceView,
  type McpAccess,
  type McpScope,
  type SessionSummary,
} from "@matka/protocol";
import { isChange, sessionName } from "@matka/client";

export type Targets = { devices: DeviceView[]; sessions: SessionSummary[] };
export type Grant = { scopes: McpScope[]; access: McpAccess };
/** Looking only, and at nothing yet. */
export const smallestGrant: Grant = {
  scopes: [...readScopes],
  access: { allDevices: false, devices: [], sessionIds: [] },
};

const muted = "text-body leading-5 text-muted-foreground";
const scopes = mcpScopeList.filter(
  (scope) => scope !== "matka:connection:read",
);

function Choice({
  type = "checkbox",
  name,
  checked,
  onChange,
  children,
}: {
  type?: "checkbox" | "radio";
  name?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className="flex min-h-8 cursor-pointer items-start gap-3 rounded-small py-1.5 text-body leading-5 hover:bg-hover"
    >
      <input
        id={id}
        type={type}
        name={name}
        checked={checked}
        className="mt-0.5 size-4 shrink-0 accent-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
        onChange={(event) => {
          onChange(event.currentTarget.checked);
        }}
      />
      <span className="min-w-0 break-words">{children}</span>
    </label>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="mt-4 min-w-0">
      <legend className="text-body font-medium">{title}</legend>
      {children}
    </fieldset>
  );
}
const toggled = <T,>(list: readonly T[], item: T, on: boolean): T[] =>
  on
    ? [...list.filter((one) => one !== item), item]
    : list.filter((one) => one !== item);

/** Everything a person decides about one agent. Nothing is chosen for them. */
export function AccessFields({
  grant: { scopes: chosen, access },
  targets: { devices, sessions },
  onChange,
}: {
  grant: Grant;
  targets: Targets;
  onChange: (grant: Grant) => void;
}) {
  const what = useId();
  const change = (part: Partial<McpAccess>) => {
    onChange({ scopes: chosen, access: { ...access, ...part } });
  };
  const scopeChoice = (scope: McpScope) => (
    <Choice
      key={scope}
      checked={chosen.includes(scope)}
      onChange={(on) => {
        onChange({ access, scopes: toggled(chosen, scope, on) });
      }}
    >
      {mcpScopes[scope]}
    </Choice>
  );
  // Ended sessions are not offered, but keep what was given before.
  const gone = access.sessionIds.filter(
    (id) => !sessions.some((session) => session.id === id),
  );
  return (
    <>
      <Group title="What it may look at">
        {scopes.filter((scope) => !isChange(scope)).map(scopeChoice)}
      </Group>
      <Group title="What it may do">
        {scopes.filter(isChange).map(scopeChoice)}
        {chosen.includes("matka:inputs:approve") && (
          <p className="mt-1 text-body leading-5">
            It can then let your agents run commands without asking you. Prefer
            “{mcpScopes["matka:inputs:escalate"]}”.
          </p>
        )}
        {chosen.includes("matka:agents:start") && (
          <p className="mt-1 text-body leading-5">
            It can then start agents without asking you, where matka-cli launch
            allows that on the machine and you also give it the sessions that
            you share there later.
          </p>
        )}
      </Group>
      <Group title="Which sessions">
        <Choice
          type="radio"
          name={what}
          checked={!access.allDevices}
          onChange={() => {
            change({ allDevices: false });
          }}
        >
          Only what I choose
        </Choice>
        <Choice
          type="radio"
          name={what}
          checked={access.allDevices}
          onChange={() => {
            change({ allDevices: true });
          }}
        >
          Everything I share, on every machine, also later
        </Choice>
      </Group>
      {!access.allDevices && (
        <>
          <Group title="Machines">
            {!devices.length && (
              <p className={muted}>No machines are paired.</p>
            )}
            {devices.map(({ id, name, revokedAt }) => {
              const given = access.devices.find(
                ({ deviceId }) => deviceId === id,
              );
              if (revokedAt && !given) return null;
              const set = (next?: { futureRuns: boolean }) => {
                change({
                  devices: [
                    ...access.devices.filter(({ deviceId }) => deviceId !== id),
                    ...(next ? [{ deviceId: id, ...next }] : []),
                  ],
                });
              };
              return (
                <div key={id}>
                  <Choice
                    checked={Boolean(given)}
                    onChange={(on) => {
                      set(on ? { futureRuns: false } : undefined);
                    }}
                  >
                    All sessions shared so far on{" "}
                    <span className="break-words" translate="no">
                      {name}
                    </span>
                    {revokedAt && " (access revoked)"}
                  </Choice>
                  {given && (
                    <div className="pl-7">
                      <Choice
                        checked={given.futureRuns}
                        onChange={(futureRuns) => {
                          set({ futureRuns });
                        }}
                      >
                        Also sessions that I share later on{" "}
                        <span className="break-words" translate="no">
                          {name}
                        </span>
                      </Choice>
                    </div>
                  )}
                </div>
              );
            })}
          </Group>
          <Group title="Single sessions">
            {!sessions.length && !gone.length && (
              <p className={muted}>No sessions are shared at the moment.</p>
            )}
            {sessions.map((session) => (
              <Choice
                key={session.id}
                checked={access.sessionIds.includes(session.id)}
                onChange={(on) => {
                  change({
                    sessionIds: toggled(access.sessionIds, session.id, on),
                  });
                }}
              >
                <span translate="no">{sessionName(session)}</span> on{" "}
                <span translate="no">{session.machine.name}</span>
              </Choice>
            ))}
            {gone.map((id) => (
              <Choice
                key={id}
                checked
                onChange={() => {
                  change({ sessionIds: toggled(access.sessionIds, id, false) });
                }}
              >
                An earlier session, no longer shared
              </Choice>
            ))}
          </Group>
        </>
      )}
    </>
  );
}
