"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { DEVICE_ACTIVATE_PATH, type DeviceView } from "@matka/protocol";
import { deadline, problem, type Api } from "../../lib/api";
import { WithApi } from "../WithApi";
import { Button, osName } from "../ui";

const moment = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
const muted = "text-body leading-5 text-muted-foreground";

export function Devices() {
  return <WithApi>{(api) => <DeviceList api={api} />}</WithApi>;
}

export function DeviceList({ api }: { api: Api }) {
  const [devices, setDevices] = useState<DeviceView[]>();
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      setDevices(await api.devices.list.query(undefined, deadline()));
      setError("");
    } catch (cause) {
      setError(problem(cause));
    }
  }, [api]);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="w-full max-w-2xl">
      <h1 className="text-heading font-semibold tracking-tight">Devices</h1>
      <p className={"mt-1 " + muted}>Machines paired with your account.</p>
      {error && (
        <div className="mt-6">
          <p role="alert" className="text-body leading-5">
            {error}
          </p>
          <Button
            variant="secondary"
            className="mt-3"
            onClick={() => void load()}
          >
            Try again
          </Button>
        </div>
      )}
      {!devices && !error && (
        <p role="status" className={"mt-6 " + muted}>
          Loading devices…
        </p>
      )}
      {devices?.length === 0 && (
        <div className="mt-6 rounded-panel border border-border bg-card p-6">
          <p className="text-body">No machines are paired yet.</p>
          <p className={"mt-1 " + muted}>
            Run matka login in a terminal, then{" "}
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
            <Device key={device.id} device={device} api={api} reload={load} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Device({
  device,
  api,
  reload,
}: {
  device: DeviceView;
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
            {device.lastSeenAt
              ? `Last seen ${moment(device.lastSeenAt)}`
              : "Not seen yet"}
            {device.revokedAt && ` · Revoked ${moment(device.revokedAt)}`}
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
