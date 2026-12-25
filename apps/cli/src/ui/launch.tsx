import { clearScreenDown, cursorTo } from "node:readline";
import { render, type Instance } from "ink";
import { localContext } from "../commands/registry.ts";
import { App } from "./App.tsx";

export async function launch(version: string) {
  const wasRaw = Boolean(process.stdin.isRaw);
  let instance: Instance | undefined;
  const clearScreen = () => {
    instance?.clear();
    cursorTo(process.stdout, 0, 0);
    clearScreenDown(process.stdout);
  };
  const terminate = () => {
    process.exitCode = 143;
    instance?.unmount();
  };
  const interrupt = () => {
    process.exitCode = 130;
    instance?.unmount();
  };
  try {
    instance = render(
      <App
        context={localContext(version, "interactive")}
        clearScreen={clearScreen}
      />,
      { exitOnCtrlC: false, patchConsole: false },
    );
    process.once("SIGTERM", terminate);
    process.once("SIGINT", interrupt);
    await instance.waitUntilExit();
  } finally {
    process.off("SIGTERM", terminate);
    process.off("SIGINT", interrupt);
    instance?.cleanup();
    if (Boolean(process.stdin.isRaw) !== wasRaw)
      process.stdin.setRawMode(wasRaw);
  }
}
