import { Box, Text } from "ink";
import type { Choice, Command } from "../commands/registry.ts";
import { graphemes, type Editor } from "./editor.ts";
import { theme } from "./theme.ts";

export type Activity = {
  kind: "info" | "success" | "warning" | "error" | "loading" | "result";
  text: string;
};
const labels = {
  info: "Info",
  success: "Done",
  warning: "Notice",
  error: "Error",
  loading: "Working",
  result: "Result",
};
export function activityText(entry: Activity) {
  return labels[entry.kind] + "  " + entry.text;
}
export function ActivityLog({ entry }: { entry: Activity }) {
  return (
    <Text
      {...(entry.kind === "error"
        ? theme.error
        : entry.kind === "warning"
          ? theme.warning
          : {})}
    >
      {activityText(entry)}
    </Text>
  );
}

export function CommandInput({
  editor,
  columns,
  commands,
}: {
  editor: Editor;
  columns: number;
  commands: readonly Command[];
}) {
  const parts = graphemes(editor.line);
  // Only echo characters that could belong to a public command name. Pasted
  // arguments and unknown tokens must never end up in terminal scrollback.
  const names = commands.flatMap((command) => [
    "/" + command.name,
    command.name,
    ...(command.aliases ?? []),
  ]);
  let prefix = "";
  const visible = parts.map((part) => {
    prefix += part.toLowerCase();
    return names.some((name) => name.startsWith(prefix)) || part === " "
      ? part
      : "•";
  });
  // Two cells per grapheme leaves room for wide characters on a narrow terminal.
  const capacity = Math.max(1, Math.floor((columns - 4) / 2));
  const start = Math.max(0, editor.cursor - capacity + 1);
  return (
    <Text>
      <Text bold>› </Text>
      {visible.slice(start, editor.cursor).join("")}
      <Text inverse>{visible[editor.cursor] ?? " "}</Text>
      {visible.slice(editor.cursor + 1, start + capacity).join("")}
    </Text>
  );
}
export function CommandMenu({
  commands,
  selected,
  compact,
}: {
  commands: Command[];
  selected: number;
  compact: boolean;
}) {
  return (
    <Box flexDirection="column">
      {commands.length ? (
        commands.map((command, index) => (
          <Text key={command.name}>
            <Text bold={selected === index}>
              {selected === index ? "› " : "  "}/{command.name}
            </Text>
            {(!compact || index === selected) && (
              <Text dimColor> {command.description}</Text>
            )}
          </Text>
        ))
      ) : (
        <Text dimColor>No matching commands</Text>
      )}
    </Box>
  );
}
/** Starts with nothing selected, so a stray Enter never picks a session. */
export function ChoiceList({
  choice,
  selected,
  rows,
}: {
  choice: Choice;
  selected: number;
  rows: number;
}) {
  const size = Math.max(1, rows);
  const start = Math.max(0, selected - size + 1);
  const visible = choice.options.slice(start, start + size);
  const hidden = choice.options.length - visible.length;
  return (
    <Box flexDirection="column">
      {choice.detail && <Text>{choice.detail}</Text>}
      <Text bold>{choice.title}</Text>
      {visible.map(({ label }, index) => (
        <Text key={start + index} bold={selected === start + index}>
          {selected === start + index ? "› " : "  "}
          {label}
        </Text>
      ))}
      {hidden > 0 && <Text dimColor> {hidden} more</Text>}
    </Box>
  );
}
