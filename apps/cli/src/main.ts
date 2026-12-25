#!/usr/bin/env node
import metadata from "../package.json" with { type: "json" };
import { run, shouldLaunch } from "./run.ts";

const args = process.argv.slice(2);
if (shouldLaunch(args, process.stdin, process.stdout, process.env)) {
  try {
    const { launch } = await import("./ui/launch.tsx");
    await launch(metadata.version);
  } catch {
    console.error("Matka could not run the terminal interface.");
    process.exitCode = 1;
  }
} else {
  const controller = new AbortController();
  let interrupted = 0;
  const stop = (code: number) => () => {
    // A second signal stops waiting for cleanup.
    if (interrupted) process.exit(code);
    interrupted = code;
    controller.abort();
  };
  process.on("SIGINT", stop(130));
  process.on("SIGTERM", stop(143));
  const result = await run(args, metadata.version, controller.signal);
  process.exitCode = interrupted || result.code;
  if (result.code) console.error(result.message);
  else console.log(result.message);
}
