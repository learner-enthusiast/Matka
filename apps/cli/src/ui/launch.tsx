import { clearScreenDown, cursorTo } from "node:readline";
import { render, type Instance } from "ink";
import { localContext, type Context } from "../commands/registry.ts";
import { createDaemonClient, DaemonError } from "../local/client.ts";
import { startDaemon, type Daemon } from "../local/daemon.ts";
import { defaultDirectory, StorageError } from "../local/files.ts";
import { attachTo } from "../runtime/manager.ts";
import { App } from "./App.tsx";

/** A daemon that lives as long as this interface, unless one already runs. */
async function ownDaemon(): Promise<Daemon | undefined> {
  try {
    await createDaemonClient().request("status", {});
    return undefined;
  } catch (error) {
    if (!(error instanceof DaemonError) || error.code !== "not_running")
      return undefined;
  }
  try {
    return await startDaemon({ home: defaultDirectory() });
  } catch (error) {
    // The interface shows that nothing runs, and doctor says why.
    if (error instanceof StorageError) return undefined;
    throw error;
  }
}

type Next = { runId: string; message: string } | undefined;

/** Shows the interface once. Returns the run that should get the terminal. */
async function show(context: Context): Promise<Next> {
  const wasRaw = Boolean(process.stdin.isRaw);
  let instance: Instance | undefined;
  let next: Next;
  const clearScreen = () => {
    instance?.clear();
    cursorTo(process.stdout, 0, 0);
    clearScreenDown(process.stdout);
  };
  const leave = (code: number) => () => {
    process.exitCode = code;
    instance?.unmount();
  };
  const signals = [
    ["SIGTERM", leave(143)],
    ["SIGINT", leave(130)],
    ["SIGHUP", leave(129)],
  ] as const;
  try {
    instance = render(
      <App
        context={context}
        clearScreen={clearScreen}
        machine
        onAttach={(runId, message) => {
          next = { runId, message };
        }}
      />,
      { exitOnCtrlC: false, patchConsole: false },
    );
    for (const [name, handler] of signals) process.once(name, handler);
    await instance.waitUntilExit();
  } finally {
    for (const [name, handler] of signals) process.off(name, handler);
    instance?.cleanup();
    if (Boolean(process.stdin.isRaw) !== wasRaw)
      process.stdin.setRawMode(wasRaw);
  }
  return next;
}

/**
 * Stops this process from reading the terminal, so that the next program gets
 * every key. Ink leaves the stream waiting for more, where `pause` alone does
 * nothing.
 */
function releaseInput() {
  process.stdin.read();
  process.stdin.resume();
  process.stdin.pause();
}

export async function launch(version: string) {
  const daemon = await ownDaemon();
  try {
    for (;;) {
      const next = await show(localContext(version, "interactive"));
      if (!next) return;
      releaseInput();
      console.log(next.message);
      console.log((await attachTo(next.runId)).message);
    }
  } finally {
    await daemon?.close();
  }
}
