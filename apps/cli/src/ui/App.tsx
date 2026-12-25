import { Box, Text, useApp, useInput, usePaste, useWindowSize } from "ink";
import { useReducer, useState } from "react";
import {
  availableCommands,
  findCommand,
  execute,
  machineStatus,
  parseLine,
  suggestions,
  type Context,
} from "../commands/registry.ts";
import { Editor, graphemes } from "./editor.ts";
import { ActivityLog, CommandInput, CommandMenu } from "./panels.tsx";
import { PairingPanel } from "./pairing.tsx";
import { useCommandActivity } from "./use-command-activity.ts";
import { theme } from "./theme.ts";

export function App({
  context,
  dispatch = execute,
  clearScreen,
}: {
  context: Context;
  dispatch?: typeof execute;
  clearScreen?: () => void;
}) {
  const { exit } = useApp();
  const { columns } = useWindowSize();
  const [editor] = useState(() => new Editor());
  const [, redraw] = useReducer((frame: number) => frame + 1, 0);
  const activity = useCommandActivity(context, dispatch);
  const { entry, pairing } = activity;
  const menuOpen = () => !editor.dismissed && /^\/\S*$/u.test(editor.line);
  function submit(line: string) {
    const args = parseLine(line);
    const known = findCommand(args[0] ?? "", context);
    editor.reset(known && args.length === 1 ? "/" + known.name : undefined);
    void activity.submit(args, known?.name);
  }
  usePaste((text) => {
    if (activity.isBusy()) return;
    editor.edit(text.replace(/[\r\n\t]+/gu, " "), "insert");
    redraw();
  });
  useInput((input, key) => {
    if (key.eventType === "release") return;
    const interrupt = key.ctrl && input === "c";
    if (key.ctrl && input === "l") {
      clearScreen?.();
      activity.clear();
      redraw();
      return;
    }
    if (activity.isBusy()) {
      if (interrupt || key.escape) {
        activity.cancel();
      }
      return;
    }
    const options = suggestions(editor.line, context);
    const open = menuOpen();
    const choice = options[editor.selected];
    if (interrupt) {
      if (!editor.line) {
        exit();
        return;
      }
      editor.reset();
    } else if (key.escape) {
      if (open) editor.dismissed = true;
      else editor.reset();
    } else if (key.upArrow || key.downArrow) {
      const step = key.upArrow ? -1 : 1;
      if (!open) editor.recall(step);
      else if (options.length)
        editor.selected =
          (editor.selected + step + options.length) % options.length;
    } else if (key.tab) {
      if (open && choice) {
        editor.replace("/" + choice.name);
        editor.dismissed = true;
      }
    } else if (key.return) {
      if (editor.line.trim())
        submit(open && choice ? "/" + choice.name : editor.line);
    } else if (key.leftArrow) editor.cursor = Math.max(0, editor.cursor - 1);
    else if (key.rightArrow)
      editor.cursor = Math.min(
        graphemes(editor.line).length,
        editor.cursor + 1,
      );
    else if (key.home) editor.cursor = 0;
    else if (key.end) editor.cursor = graphemes(editor.line).length;
    else if (key.backspace || key.delete)
      editor.edit("", key.backspace ? "backspace" : "delete");
    else if (!key.ctrl && !key.meta && input) editor.edit(input, "insert");
    redraw();
  });
  const open = menuOpen();
  return (
    <Box flexDirection="column" gap={theme.gap}>
      <Box flexDirection="column">
        <Text>
          <Text bold>Matka</Text>
          <Text dimColor> v{context.version}</Text>
        </Text>
        <Text>{machineStatus(context)}</Text>
      </Box>
      {pairing ? (
        <PairingPanel pairing={pairing} />
      ) : (
        entry && <ActivityLog entry={entry} />
      )}
      <Box flexDirection="column">
        <CommandInput
          editor={editor}
          columns={columns}
          commands={availableCommands(context)}
        />
        {open && (
          <CommandMenu
            commands={suggestions(editor.line, context)}
            selected={editor.selected}
            compact={columns < 45}
          />
        )}
        <Text dimColor>
          {pairing || entry?.kind === "loading"
            ? "Esc or Ctrl+C cancel"
            : open
              ? "↑↓ select · Tab complete · Enter run · Esc close"
              : "/ commands · ↑↓ history · Ctrl+L clear · Ctrl+C cancel/exit"}
        </Text>
      </Box>
    </Box>
  );
}
