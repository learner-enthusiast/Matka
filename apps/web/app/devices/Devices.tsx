"use client";
import { useCallback, useState } from "react";
import Link from "next/link";
import { cn } from "cn";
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
import { Commands } from "../Copy";
import { NothingYet } from "../NothingYet";
import { done, failed } from "../notify";
import { RowsSkeleton } from "../Skeletons";
import { muted, panel, textLink } from "../look";
import { Button, PageHead, Problem, useNow } from "../ui";
import { buttonVariants } from "@/components/ui/button";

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
    <section className="w-full animate-arrive">
      <PageHead
        title="Devices"
        lead="Machines paired with your account."
        side={
          <>
            <LiveStatus />
            <Link href={DEVICE_ACTIVATE_PATH} className={buttonVariants()}>
              Pair a machine
            </Link>
          </>
        }
      />
      <Problem text={error} retry={refresh} />
      {!devices && !error && (
        <>
          <p role="status" className={"mt-8 mb-3 " + muted}>
            Loading devices…
          </p>
          <RowsSkeleton rows={3} />
        </>
      )}
      {devices?.length === 0 && (
        <NothingYet title="No machines are paired yet.">
          <p>Run this in a terminal on the machine that your agents use.</p>
          <div className="mt-5 text-left text-foreground">
            <Commands text="matka-cli login" />
          </div>
          <p className="mt-5">
            Then{" "}
            <Link className={textLink} href={DEVICE_ACTIVATE_PATH}>
              enter its code
            </Link>
            .
          </p>
        </NothingYet>
      )}
      {devices && devices.length > 0 && (
        <ul className={cn("mt-8 divide-y divide-border", panel)}>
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
      done(`${device.name} is revoked`);
      await reload();
    } catch (cause) {
      setError(failed(`${device.name} was not revoked`, problem(cause)));
    } finally {
      setBusy(false);
    }
  }
  return (
    <li className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-heading leading-7 font-bold break-all">
            {device.name}
          </h2>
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
              className={textLink}
              href={`${ACTIVITY_PATH}?show=events&machine=${device.id}`}
              aria-label={`Activity of ${device.name}`}
            >
              Activity
            </Link>
            {device.connected && !device.revokedAt && (
              <>
                {" · "}
                <Link
                  className={textLink}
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
          className="mt-5 animate-arrive border-t border-border pt-5"
        >
          <p className="text-body leading-6">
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
            <Button
              variant="danger"
              pending={busy}
              onClick={() => void revoke()}
            >
              {busy ? "Revoking…" : "Revoke access"}
            </Button>
          </div>
          <p
            role="alert"
            className="text-body leading-6 font-medium text-fail [&:not(:empty)]:mt-3"
          >
            {error}
          </p>
        </div>
      )}
    </li>
  );
}
