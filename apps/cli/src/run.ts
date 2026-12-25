import { execute, localContext } from "./commands/registry.ts";
import type { Pairing } from "./auth/service.ts";

/** Progress goes to stderr, so stdout holds only a successful result. */
export function pairingPrinter(write: (line: string) => void) {
  let shown = false;
  return ({ userCode, verificationUri, deadline }: Pairing) => {
    if (shown) return;
    shown = true;
    const minutes = Math.max(1, Math.round((deadline - Date.now()) / 60_000));
    write(
      [
        "Open this page in any browser and sign in:",
        "  " + verificationUri,
        "Then enter this code and approve the machine:",
        "  " + userCode,
        `The code expires in ${String(minutes)} min. Waiting… Ctrl+C cancels.`,
      ].join("\n"),
    );
  };
}

export function run(
  args: readonly string[],
  version: string,
  signal?: AbortSignal,
) {
  const notify = (line: string) => {
    console.error(line);
  };
  return execute(args, {
    ...localContext(version, "direct", signal),
    notify,
    onPairing: pairingPrinter(notify),
  });
}

export function shouldLaunch(
  args: readonly string[],
  input: { isTTY?: boolean; setRawMode?: (enabled: boolean) => unknown },
  output: { isTTY?: boolean },
  env: NodeJS.ProcessEnv,
) {
  return (
    args.length === 0 &&
    input.isTTY === true &&
    output.isTTY === true &&
    typeof input.setRawMode === "function" &&
    env.TERM !== "dumb" &&
    !env.CI &&
    !env.CONTINUOUS_INTEGRATION &&
    !env.GITHUB_ACTIONS &&
    !env.BUILD_NUMBER
  );
}
