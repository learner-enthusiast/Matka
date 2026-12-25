import { execute, localContext } from "./commands/registry.ts";

export function run(args: readonly string[], version: string) {
  return execute(args, localContext(version, "direct"));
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
