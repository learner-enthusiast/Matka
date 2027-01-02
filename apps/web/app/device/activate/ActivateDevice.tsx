"use client";
import { useId, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  DEVICES_PATH,
  normalizeUserCode,
  type PairingReview,
  type UnavailableStatus,
} from "@matka/protocol";
import { deadline, osName, problem, type Api } from "@matka/client";
import { WithApi } from "../../WithApi";
import { Button, Panel } from "../../ui";

const unavailable: Record<UnavailableStatus, string> = {
  invalid: "No pairing request matches that code. Check it and try again.",
  expired:
    "That code has expired. Run matka-cli login again in your terminal to get a new one.",
  already_decided:
    "That code has already been used. Run matka-cli login again if you still need to pair.",
};
const note = "mt-2 text-body leading-5 text-muted-foreground";

type Step =
  | { name: "enter" }
  | { name: "review"; request: PairingReview; userCode: string }
  | { name: "done"; approved: boolean; machineName: string };

export function ActivateDevice() {
  return <WithApi>{(api) => <Activation api={api} />}</WithApi>;
}

export function Activation({ api }: { api: Api }) {
  const [step, setStep] = useState<Step>({ name: "enter" });
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const field = useId();

  async function attempt(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(problem(cause));
    } finally {
      setBusy(false);
    }
  }
  function lookup(event: FormEvent) {
    event.preventDefault();
    const userCode = normalizeUserCode(code);
    if (!userCode) {
      setError("Enter the 8-character code shown in your terminal.");
      return;
    }
    void attempt(async () => {
      const found = await api.deviceAuth.lookup.mutate(
        { userCode },
        deadline(),
      );
      if (found.status === "pending")
        setStep({ name: "review", request: found.request, userCode });
      else setError(unavailable[found.status]);
    });
  }
  function restart() {
    setStep({ name: "enter" });
    setCode("");
    setError("");
  }
  function decide(decision: "approve" | "deny") {
    if (step.name !== "review") return;
    const input = {
      requestId: step.request.requestId,
      userCode: step.userCode,
    };
    void attempt(async () => {
      const result = await api.deviceAuth[decision].mutate(input, deadline());
      if ("machineName" in result)
        setStep({
          name: "done",
          approved: result.status === "approved",
          machineName: result.machineName,
        });
      else {
        restart();
        setError(unavailable[result.status]);
      }
    });
  }

  const alert = (
    <p role="alert" className="text-body leading-5 [&:not(:empty)]:mt-3">
      {error}
    </p>
  );

  if (step.name === "done")
    return (
      <Panel title={step.approved ? "Machine approved" : "Request denied"}>
        <p role="status" className={note}>
          {step.approved
            ? `You approved ${step.machineName}. Return to your terminal to finish.`
            : `${step.machineName} was not given access.`}
        </p>
        <p className="mt-4 text-body">
          <Link className="underline underline-offset-2" href={DEVICES_PATH}>
            View your devices
          </Link>
        </p>
      </Panel>
    );

  if (step.name === "review") {
    const { request } = step;
    return (
      <Panel title="Approve this machine?">
        <p className={note}>
          Only approve a machine you are signing in on right now. It will be
          able to send monitoring data to your Matka account. This does not turn
          on remote approvals.
        </p>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-body">
          {[
            ["Machine", request.machineName],
            ["System", osName(request.os)],
            ["CLI version", request.cliVersion],
            ["Installation", "…" + request.machineIdSuffix],
          ].map(([term, value]) => (
            <div key={term} className="contents">
              <dt className="text-muted-foreground">{term}</dt>
              <dd className="break-all">{value}</dd>
            </div>
          ))}
        </dl>
        {alert}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => {
              decide("deny");
            }}
          >
            Deny
          </Button>
          <Button
            disabled={busy}
            onClick={() => {
              decide("approve");
            }}
          >
            Approve
          </Button>
        </div>
      </Panel>
    );
  }

  return (
    <Panel title="Pair a machine">
      <form onSubmit={lookup} noValidate>
        <label htmlFor={field} className={"block " + note}>
          Enter the code shown by matka-cli login.
        </label>
        <input
          id={field}
          className="mt-3 min-h-10 w-full rounded-field border border-border bg-input px-3 py-2 text-center font-mono text-heading tracking-widest uppercase placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
          }}
          placeholder="XXXX-XXXX"
          maxLength={20}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          autoFocus
        />
        {alert}
        <Button type="submit" className="mt-4 w-full" disabled={busy}>
          {busy ? "Checking…" : "Continue"}
        </Button>
      </form>
    </Panel>
  );
}
