"use client";
import { useCallback, useState } from "react";
import Link from "next/link";
import {
  ACTIVITY_PATH,
  DEVICE_ACTIVATE_PATH,
  NEW_AGENT_PATH,
  type ListedDevice,
} from "@matka/protocol";
import {
  ago,
  deadline,
  moment,
  osName,
  problem,
  type Api,
} from "@matka/client";
import { LiveStatus, useResource } from "../Live";
import { WithApi } from "../WithApi";
import { Button, Problem, useNow } from "../ui";

const muted = "text-body leading-5 text-muted-foreground";

export function Devices() {
  return <WithApi live>{(api) => <DeviceList api={api} />}</WithApi>;
}

export function DeviceList({ api }: { api: Api }) {
  const {
    data: devices,
    error,
    refresh,
  } = useResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.devices.list.query(undefined, options),
      [api],
    ),
    // A machine that sends events was also seen.
    ({ type }) => type === "devices" || type === "session",
  );
  const now = useNow();

  return (
    <section className="w-full max-w-2xl">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h1 className="text-heading font-semibold tracking-tight">Devices</h1>
        <LiveStatus />
      </div>
      <p className={"mt-1 " + muted}>Machines paired with your account.</p>
      <Problem text={error} retry={refresh} />
      {!devices && !error && (
        <p role="status" className={"mt-6 " + muted}>
          Loading devices…
        </p>
      )}
      {devices?.length === 0 && (
        <div className="mt-6 rounded-panel border border-border bg-card p-6">
          <p className="text-body">No machines are paired yet.</p>
          <p className={"mt-1 " + muted}>
            Run matka-cli login in a terminal, then{" "}
            <Link
              className="text-foreground underline underline-offset-2"
              href={DEVICE_ACTIVATE_PATH}
            >
              enter its code
            </Link>
            .
          </p>
        </div>
      )}
      {devices && devices.length > 0 && (
        <ul className="mt-6 divide-y divide-border rounded-panel border border-border bg-card">
          {devices.map((device) => (
            <Device
              key={device.id}
              {...{ device, now, api }}
              reload={refresh}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function Device({
  device,
  now,
  api,
  reload,
}: {
  device: ListedDevice;
  now: number;
  api: Api;
  reload: () => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function revoke() {
    setBusy(true);
    setError("");
    try {
      await api.devices.revoke.mutate({ deviceId: device.id }, deadline());
      setConfirming(false);
      await reload();
    } catch (cause) {
      setError(problem(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <li className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-body font-medium break-all">{device.name}</h2>
          <p className={muted}>
            {osName(device.os)} · CLI {device.cliVersion}
          </p>
          <p className={muted}>
            {device.revokedAt
              ? `Revoked ${moment(device.revokedAt)}`
              : device.connected
                ? "Connected"
                : "Not connected"}
            {" · "}
            {device.lastSeenAt
              ? `Last seen ${ago(device.lastSeenAt, now)}, ${moment(device.lastSeenAt)}`
              : "Not seen yet"}
          </p>
          <p className={muted}>
            <Link
              className="rounded-small underline underline-offset-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              href={`${ACTIVITY_PATH}?show=events&machine=${device.id}`}
              aria-label={`Activity of ${device.name}`}
            >
              Activity
            </Link>
            {device.connected && !device.revokedAt && (
              <>
                {" · "}
                <Link
                  className="rounded-small underline underline-offset-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  href={`${NEW_AGENT_PATH}?machine=${device.id}`}
                  aria-label={`New agent on ${device.name}`}
                >
                  New agent
                </Link>
              </>
            )}
          </p>
        </div>
        {!device.revokedAt && !confirming && (
          <Button
            variant="secondary"
            aria-label={`Revoke ${device.name}`}
            onClick={() => {
              setConfirming(true);
            }}
          >
            Revoke
          </Button>
        )}
      </div>
      {confirming && (
        <div
          role="group"
          aria-label={`Confirm revoking ${device.name}`}
          className="mt-3"
        >
          <p className="text-body leading-5">
            Revoke {device.name}? It loses access immediately and must be paired
            again. Its history is kept.
          </p>
          <div className="mt-3 flex gap-3">
            <Button
              variant="secondary"
              autoFocus
              disabled={busy}
              onClick={() => {
                setConfirming(false);
                setError("");
              }}
            >
              Keep device
            </Button>
            <Button disabled={busy} onClick={() => void revoke()}>
              {busy ? "Revoking…" : "Revoke access"}
            </Button>
          </div>
          <p role="alert" className="text-body [&:not(:empty)]:mt-3">
            {error}
          </p>
        </div>
      )}
    </li>
  );
}
