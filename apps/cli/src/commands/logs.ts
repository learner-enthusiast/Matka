import { adapters } from "@matka/adapters";
import type { LogStatus } from "@matka/protocol";
import { Store } from "../auth/store.ts";
import { StorageError } from "../local/files.ts";
import { shortId } from "../local/labels.ts";
import { DELAYED_AFTER } from "../logs/delivery.ts";
import type { Capture, LogStore, Upload } from "../logs/store.ts";
import {
  findRun,
  forgetOutput,
  keepOutput,
  readLogs,
  runById,
} from "../runtime/manager.ts";
import { systemEnvironment } from "../setup/agents.ts";
import type { Context, Result } from "./registry.ts";
import { daemonClient, guarded, refuseInsideAgent } from "./sessions.ts";

export const LOGS_USAGE =
  "logs [run] [keep | pause | delete [--yes] | upload [--yes] | unupload]";
const PRINTED_LINES = 200;
/** At most this much is drawn, starting with the oldest that is kept. */
export const READ_AT_ONCE = 2_000;

const plural = (count: number, word: string) =>
  `${String(count)} ${word}${count === 1 ? "" : "s"}`;
const amount = (bytes: number) =>
  bytes < 1024
    ? plural(bytes, "byte")
    : bytes < 1024 * 1024
      ? `${String(Math.round(bytes / 1024))} KiB`
      : `${(bytes / 1024 / 1024).toFixed(1)} MiB`;

export const captureNotice =
  "What it prints is kept on this computer until 7 days after it ends. Matka hides what looks like a secret, but it cannot find every one.";

/** What is kept and why something may be missing. No content. */
export function captureLine(capture: Capture, upload?: Upload): string {
  const { state, kept, written, gaps, failures, last_at: last } = capture;
  return [
    {
      on: "Output is kept",
      paused: "Paused, so nothing is kept now",
      ended: "The run has ended",
    }[state],
    `, ${amount(kept)} on this computer`,
    kept < written ? ", the oldest part was removed" : "",
    gaps ? `, incomplete with ${plural(gaps, "gap")}` : "",
    failures ? `, ${plural(failures, "part")} could not be cleaned` : "",
    last === null ? ". Nothing was printed yet" : "",
    ". ",
    !upload
      ? "Nothing is sent."
      : {
          active: "New output is also sent to your account.",
          ending: "The rest is being sent to your account.",
          blocked: "The server refused it, so nothing more is sent.",
        }[upload.state],
  ].join("");
}

/** One line for status, doctor and the interface. */
export function logLine(logs: LogStatus): string | undefined {
  const { state, streams, blocked, records, bytes, lost } = logs;
  if (state === "storage")
    return "Terminal output: its file cannot be used, so nothing is kept or sent.";
  if (!streams && !blocked) return undefined;
  const words = {
    absent: "not connected",
    offline: "offline, it will be sent later",
    ready: "online",
    delayed: `the server did not confirm ${String(DELAYED_AFTER)} times or more. Nothing is deleted, and it tries again every minute`,
  }[state];
  return [
    `Terminal output: ${words}. ${plural(streams, "run")} sent, ${plural(records, "part")} (${amount(bytes)}) waiting.`,
    lost ? ` ${amount(lost)} found no space.` : "",
    blocked ? ` ${plural(blocked, "run")} refused by the server.` : "",
  ].join("");
}

/** By the ID of the run, whole or its last eight. Also runs that ended. */
function findCapture(logs: LogStore, text: string) {
  const found = logs
    .captures()
    .filter(
      ({ run }) => run === text || (text.length === 8 && run.endsWith(text)),
    );
  if (found.length > 1)
    throw new StorageError(
      "Several runs match, so nothing was done. Use the full ID.",
    );
  return found[0];
}
const environmentOf = (context: Context) =>
  context.setup ?? systemEnvironment();

const none: Result = {
  code: 1,
  message:
    "No output of such a run is kept. Start an agent with matka-cli run claude --keep-output, or turn it on with matka-cli logs <run> keep.",
};

export function logs(args: readonly string[], context: Context) {
  const [target, action, flag, ...rest] = args;
  const confirmable = action === "delete" || action === "upload";
  if (
    rest.length ||
    (action !== undefined &&
      !["keep", "pause", "delete", "upload", "unupload"].includes(action)) ||
    (flag !== undefined && !(confirmable && flag === "--yes"))
  )
    return { code: 1, message: "Usage: " + LOGS_USAGE };
  const refusal = refuseInsideAgent(context);
  if (refusal) return refusal;
  return guarded(async () => {
    if (!target) return overview(context);
    if (!action) return show(target, context);
    if (action === "keep" || action === "pause")
      return keep(target, action === "keep", context);
    if (action === "delete") return remove(target, flag === "--yes", context);
    if (action === "upload") return upload(target, flag === "--yes", context);
    const id = captureId(target, context);
    if (!id) return none;
    const { changed } = await daemonClient(context).request("unupload", {
      run: id,
    });
    return {
      code: 0,
      message: changed
        ? "No more output is sent. What was waiting is deleted, and what your account has stays there."
        : "No output of this run is sent.",
    };
  });
}

const captureId = (target: string, context: Context) =>
  readLogs(
    environmentOf(context).matkaHome,
    (logs) => findCapture(logs, target)?.run,
  );

function overview(context: Context): Result {
  const rows =
    readLogs(environmentOf(context).matkaHome, (logs) =>
      logs.captures().map((capture) => ({
        id: capture.run,
        label: `run ${shortId(capture.run)}  ${captureLine(capture, logs.upload(capture.run))}`,
      })),
    ) ?? [];
  if (!rows.length)
    return {
      code: 0,
      message:
        "No terminal output is kept. Start an agent with matka-cli run claude --keep-output to keep it.",
    };
  if (context.mode !== "interactive")
    return { code: 0, message: rows.map(({ label }) => label).join("\n") };
  const options = rows.map(({ id, label }) => ({ label, args: ["logs", id] }));
  return { code: 0, message: "", choose: { title: "Whose output?", options } };
}

async function show(target: string, context: Context): Promise<Result> {
  const home = environmentOf(context).matkaHome;
  const id = captureId(target, context);
  if (!id) return none;
  if (context.mode === "interactive") return { code: 0, message: "", logs: id };
  const { Screen } = await import("../logs/screen.ts");
  const screen = new Screen();
  try {
    let after = 0;
    for (;;) {
      const rows = readLogs(home, (logs) => logs.read(id, after, READ_AT_ONCE));
      if (!rows?.length) break;
      await screen.write(rows.map(({ body }) => body));
      after = rows.at(-1)?.n ?? after;
    }
    const lines = screen.lines();
    const about = readLogs(home, (logs) => {
      const capture = logs.capture(id);
      return capture && captureLine(capture, logs.upload(id));
    });
    return {
      code: 0,
      message: [
        ...lines.slice(-PRINTED_LINES),
        ...(lines.length ? [""] : []),
        about ?? "It was deleted just now.",
      ].join("\n"),
    };
  } finally {
    screen.dispose();
  }
}

async function keep(
  target: string,
  on: boolean,
  context: Context,
): Promise<Result> {
  const environment = environmentOf(context);
  const run = await findRun(target, environment);
  if (!run)
    return {
      code: 1,
      message: "No such run is active. Run sessions to list them.",
    };
  const name = `${adapters[run.agent].name} run ${run.short}`;
  const changed = await keepOutput(run, on, environment);
  if (on)
    return changed
      ? {
          ...{ code: 0, kind: "success" },
          message: `Keeping the output of ${name} from now on. ${captureNotice}`,
        }
      : { code: 1, message: `The output of ${name} could not be kept.` };
  return {
    code: 0,
    message: changed
      ? `Paused. The output of ${name} is not kept until you run matka-cli logs ${run.short} keep. The gap will be marked.`
      : `The output of ${name} is not kept.`,
  };
}

async function remove(
  target: string,
  confirmed: boolean,
  context: Context,
): Promise<Result> {
  const id = captureId(target, context);
  if (!id) return none;
  const warning = `This deletes the output of run ${shortId(id)} on this computer, also what was not sent yet, and keeps no more of it. What your account already has stays there.`;
  if (!confirmed)
    return context.mode === "interactive"
      ? confirm("Delete this output?", warning, "Delete it", id, "delete")
      : {
          code: 1,
          message: `${warning} To go ahead, run matka-cli logs ${shortId(id)} delete --yes`,
        };
  await forgetOutput(id, environmentOf(context));
  return { code: 0, kind: "success", message: "Deleted." };
}

const confirm = (
  title: string,
  detail: string,
  label: string,
  id: string,
  action: string,
): Result => ({
  ...{ code: 0, message: "" },
  choose: {
    ...{ title, detail },
    options: [{ label, args: ["logs", id, action, "--yes"] }],
  },
});

async function upload(
  target: string,
  confirmed: boolean,
  context: Context,
): Promise<Result> {
  const id = captureId(target, context);
  if (!id) return none;
  const run = await runById(id, environmentOf(context));
  if (run && !adapters[run.agent].launch.oneAtATime)
    return {
      code: 1,
      message: `${adapters[run.agent].name} can show several sessions in one terminal, also some that you never shared. So its output stays on this computer.`,
    };
  const client = daemonClient(context);
  if ((await client.request("status", {})).logs.state === "absent")
    return {
      code: 1,
      message:
        "This version of Matka cannot send terminal output yet. It stays on this computer.",
    };
  const account = await (context.store ?? new Store()).readCredentials();
  if (!account)
    return {
      code: 1,
      message: "This machine is not paired. Run login first.",
    };
  const { server, deviceId } = account;
  const detail = [
    `Run: ${shortId(id)}, on this machine`,
    `Destination: ${server}, visible to the account that paired this machine`,
    "Sent: everything that the agent prints from now on. That can include your prompts, commands, file names, code and their output.",
    "Matka hides what looks like a secret before it stores or sends anything, but it cannot find every one.",
    "Your account must accept terminal output as well. This ends with the session.",
  ].join("\n");
  if (!confirmed)
    return {
      ...confirm("Send this output?", detail, "Send from now on", id, "upload"),
      ...(context.mode === "interactive"
        ? {}
        : {
            message: `${detail}\nNothing is sent yet. To start: matka-cli logs ${shortId(id)} upload --yes`,
          }),
    };
  await client.request("upload", {
    run: id,
    destination: { server, deviceId },
  });
  return {
    ...{ code: 0, kind: "success" },
    message: `Sending new output to ${server}. Stop with matka-cli logs ${shortId(id)} unupload.`,
  };
}
