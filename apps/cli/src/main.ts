#!/usr/bin/env node
import metadata from "../package.json" with { type: "json" };

const args = process.argv.slice(2);
if (args[0] === "hook") {
  // Agents run this many times per turn. It is not a command for people.
  const { runHook } = await import("./local/hook.ts");
  await runHook(args.slice(1));
} else if (args[0] === "managed") {
  // Only Matka's own tmux runs this. It is not a command for people.
  const { runManaged } = await import("./runtime/launcher.ts");
  process.exitCode = await runManaged(args.slice(1)).catch(() => 1);
} else if (args[0] === "hosted") {
  // The same, for an agent that asks Matka instead of its own screen.
  const { runHosted } = await import("./host/host.ts");
  process.exitCode = await runHosted(args.slice(1)).catch(() => 1);
} else if (args[0] === "capture") {
  // The same, for what a managed agent prints.
  const { runCapture } = await import("./logs/receiver.ts");
  process.exitCode = await runCapture(args.slice(1)).catch(() => 1);
} else {
  await start();
}

async function start() {
  const { run, shouldLaunch } = await import("./run.ts");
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
    // The terminal was closed, or Matka's tmux was told to end.
    process.on("SIGHUP", stop(129));
    const result = await run(args, metadata.version, controller.signal);
    process.exitCode = result.stopped ? 0 : interrupted || result.code;
    if (result.code) console.error(result.message);
    else console.log(result.message);
    if (result.attach ?? result.takeOver) {
      const { attachTo } = await import("./runtime/manager.ts");
      const ended = result.takeOver
        ? await result.takeOver()
        : await attachTo(result.attach ?? "");
      process.exitCode = ended.code;
      if (ended.code) console.error(ended.message);
      else console.log(ended.message);
    }
  }
}
