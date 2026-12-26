import { adapters } from "@matka/adapters";
import type { Activity } from "@matka/protocol";
import { Box, Text } from "ink";
import { remoteLine } from "../commands/remote.ts";
import { logLine } from "../commands/logs.ts";
import { syncLine } from "../commands/sharing.ts";
import { linkLine } from "../commands/transport.ts";
import type { RemoteStep } from "../local/activity.ts";
import { shortId, statusWords } from "../local/labels.ts";
import { theme } from "./theme.ts";
import type { MachineFeed } from "./use-machine-activity.ts";

const requests = {
  permission: ["asks for permission", "answer"],
  question: ["asks a question", "answer"],
  reply: ["can be sent a message", "message"],
  prompt: ["can be sent a message", "message"],
} as const;
function remoteWords({ request, step, reason }: RemoteStep) {
  const [asked, answer] = requests[request];
  switch (step) {
    case "asked":
      return `${asked}, on the dashboard too`;
    case "received":
      return `${answer} arrived from your account`;
    case "passed":
      return `${answer} passed to the agent`;
    case "uncertain":
      return `${answer} may not have reached the agent`;
    case "closed":
      return `${answer} not passed: ${(reason ?? "closed").replaceAll("_", " ")}`;
  }
}

function words({ what, status }: Activity) {
  switch (what.kind) {
    case "discovered":
      return "session seen";
    case "status":
      return statusWords({ status, stale: false });
    case "tracked":
      return "now tracked";
    case "untracked":
      return "no longer tracked";
    case "event":
      return `${what.type}  #${String(what.seq)}${what.hook ? `  ${what.hook}` : ""}`;
    case "remote":
      return remoteWords(what);
  }
}
/** One line for each entry. Holds nothing but names, IDs and times. */
export const activityLine = (entry: Activity) =>
  [
    entry.at.slice(11, 19),
    `${adapters[entry.agent].name} ${shortId(entry.sessionId)}`,
    words(entry),
  ].join("  ");

export function MachinePanel({
  feed,
  rows,
  columns,
}: {
  feed: MachineFeed;
  rows: number;
  columns: number;
}) {
  if (feed.state !== "running")
    return (
      <Text {...theme.warning}>
        {feed.state === "stopped"
          ? "Daemon  not running, so nothing is monitored. Use /detach to start it."
          : "Daemon  does not answer. Restart it."}
      </Text>
    );
  const { status, entries, readAt: now } = feed;
  const { mode, sessions, tracked, sync, remote, logs, link } = status;
  const output = logLine(logs);
  const place =
    mode === "detached" ? "in the background" : "until its terminal closes";
  const visible = entries.slice(-Math.max(3, Math.min(rows, 12)));
  return (
    <Box flexDirection="column">
      <Text>
        <Text bold>Daemon</Text> running {place}. {sessions} seen, {tracked}{" "}
        tracked.
      </Text>
      <Text {...(link.state === "connected" ? {} : theme.warning)}>
        {linkLine(link)}
        {link.state === "connected" && link.heardAt
          ? ` Last sign ${String(Math.max(0, Math.round((now - Date.parse(link.heardAt)) / 1_000)))} s ago.`
          : ""}
      </Text>
      {sync.state !== "off" && (
        <Text {...(sync.state === "ready" ? {} : theme.warning)}>
          {syncLine(sync)}
        </Text>
      )}
      {output && (
        <Text {...(logs.state === "ready" ? {} : theme.warning)}>{output}</Text>
      )}
      {remote.sessions > 0 && <Text>{remoteLine(remote)}</Text>}
      {visible.length ? (
        visible.map((entry) => (
          <Text key={entry.n} dimColor wrap="truncate">
            {activityLine(entry).slice(0, Math.max(20, columns))}
          </Text>
        ))
      ) : (
        <Text dimColor>
          No activity yet. Sessions appear with their next hook.
        </Text>
      )}
    </Box>
  );
}
