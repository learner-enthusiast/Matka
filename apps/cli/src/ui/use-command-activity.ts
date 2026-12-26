import { useEffect, useRef, useState } from "react";
import { useApp, useStdout } from "ink";
import { execute, type Choice, type Context } from "../commands/registry.ts";
import type { Pairing } from "../auth/service.ts";
import { activityText, type Activity } from "./panels.tsx";

export function useCommandActivity(
  context: Context,
  dispatch: typeof execute,
  onAttach?: (runId: string, message: string) => void,
) {
  const { exit } = useApp();
  const { write } = useStdout();
  const [entry, setEntry] = useState<Activity>();
  const [pairing, setPairing] = useState<Pairing>();
  const [choice, setChoice] = useState<Choice>();
  const [logs, setLogs] = useState<string>();
  const active = useRef<AbortController | undefined>(undefined);
  useEffect(
    () => () => {
      active.current?.abort();
    },
    [],
  );

  async function submit(args: readonly string[], name?: string) {
    if (active.current) return;
    if (entry) write(activityText(entry) + "\n");
    const controller = new AbortController();
    active.current = controller;
    // Fast local commands should complete without flashing a loading frame.
    const timer = setTimeout(() => {
      if (!controller.signal.aborted)
        setEntry({ kind: "loading", text: name ? "/" + name : "Command" });
    }, 100);
    setEntry(undefined);
    setChoice(undefined);
    try {
      const result = await dispatch(args, {
        ...context,
        signal: controller.signal,
        onPairing: (next) => {
          if (active.current === controller) setPairing(next);
        },
      });
      if (controller.signal.aborted) return;
      if (result.exit) exit();
      else if (result.attach && onAttach) {
        onAttach(result.attach, result.message);
        exit();
      } else if (result.logs) {
        clearTimeout(timer);
        setEntry(undefined);
        setLogs(result.logs);
      } else if (result.choose) {
        clearTimeout(timer);
        setEntry(undefined);
        setChoice(result.choose);
      } else
        setEntry({
          kind: result.kind ?? (result.code ? "error" : "result"),
          text: result.message.slice(0, 16384),
        });
    } catch {
      if (!controller.signal.aborted)
        setEntry({ kind: "error", text: "Command failed." });
    } finally {
      clearTimeout(timer);
      if (active.current === controller) {
        active.current = undefined;
        setPairing(undefined);
      }
    }
  }
  function cancel() {
    active.current?.abort();
    active.current = undefined;
    setPairing(undefined);
    setEntry({ kind: "warning", text: "Cancelled." });
  }
  return {
    choice,
    dismissChoice: () => setChoice(undefined),
    /** The run whose output is open. */
    logs,
    closeLogs: () => setLogs(undefined),
    entry,
    pairing,
    submit,
    cancel,
    isBusy: () => Boolean(active.current),
    clear: () => setEntry(undefined),
  };
}
