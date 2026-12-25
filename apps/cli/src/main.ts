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
  const result = await run(args, metadata.version);
  process.exitCode = result.code;
  if (result.code) console.error(result.message);
  else console.log(result.message);
}
