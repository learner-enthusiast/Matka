import { Box, Text, useInput, useWindowSize } from "ink";
import { useEffect, useRef, useState } from "react";
import { captureLine, READ_AT_ONCE } from "../commands/logs.ts";
import { shortId } from "../local/labels.ts";
import { Screen } from "../logs/screen.ts";
import { readLogs } from "../runtime/manager.ts";
import { theme } from "./theme.ts";

/** Reads a file on this computer, and only while this is open. */
const INTERVAL_MS = 400;

type Content = {
  lines: readonly string[];
  /** Undefined once it was deleted. */
  about: string | undefined;
  problem?: true;
};

/** What one run printed. Never mixes several runs. */
export function LogView({
  run,
  home,
  onClose,
}: {
  run: string;
  home: string;
  onClose: () => void;
}) {
  const { columns, rows } = useWindowSize();
  const [content, setContent] = useState<Content>();
  /** Lines from the end. Zero follows what is printed. */
  const [back, setBack] = useState(0);
  const [held, setHeld] = useState(false);
  const holding = useRef(false);
  holding.current = held || back > 0;
  const height = Math.max(3, rows - 8);

  useEffect(() => {
    const screen = new Screen();
    let after = 0;
    let timer: NodeJS.Timeout | undefined;
    const life = { over: false };
    async function read() {
      try {
        // Stands still while the person reads, so nothing moves away.
        if (!holding.current) {
          let more = true;
          while (more && !life.over) {
            const found = readLogs(home, (logs) =>
              logs.read(run, after, READ_AT_ONCE),
            );
            await screen.write((found ?? []).map(({ body }) => body));
            after = found?.at(-1)?.n ?? after;
            more = found?.length === READ_AT_ONCE;
          }
          const about = readLogs(home, (logs) => {
            const capture = logs.capture(run);
            return capture && captureLine(capture, logs.upload(run));
          });
          if (!life.over) setContent({ lines: screen.lines(), about });
        }
      } catch {
        if (!life.over)
          setContent((before) => ({
            ...(before ?? { lines: [], about: undefined }),
            problem: true,
          }));
      }
      if (life.over) screen.dispose();
      else timer = setTimeout(() => void read(), INTERVAL_MS);
    }
    void read();
    return () => {
      life.over = true;
      clearTimeout(timer);
    };
  }, [run, home]);

  const lines = content?.lines ?? [];
  const furthest = Math.max(0, lines.length - height);
  useInput((input, key) => {
    if (key.eventType === "release") return;
    if (key.escape || input === "q" || (key.ctrl && input === "c")) onClose();
    else if (input === " ") {
      setHeld(!(held || back > 0));
      setBack(0);
    } else if (key.upArrow) setBack(Math.min(furthest, back + 1));
    else if (key.downArrow) setBack(Math.max(0, back - 1));
    else if (key.pageUp) setBack(Math.min(furthest, back + height));
    else if (key.pageDown) setBack(Math.max(0, back - height));
  });
  const end = lines.length - Math.min(back, furthest);
  const visible = lines.slice(Math.max(0, end - height), end);
  return (
    <Box flexDirection="column" gap={theme.gap}>
      <Text bold>Output of run {shortId(run)}</Text>
      <Box flexDirection="column">
        {visible.length ? (
          visible.map((line, index) => (
            <Text key={index} wrap="truncate">
              {line.slice(0, columns) || " "}
            </Text>
          ))
        ) : (
          <Text dimColor>
            {content ? "Nothing was printed yet." : "Reading…"}
          </Text>
        )}
      </Box>
      <Text {...(content?.problem ? theme.warning : { dimColor: true })}>
        {content?.problem
          ? "The file with the output cannot be read right now."
          : content && (content.about ?? "It was deleted.")}
      </Text>
      <Text dimColor>
        {held || back > 0 ? "Paused · Space follow" : "Following · Space pause"}
        {" · ↑↓ PgUp PgDn scroll · Esc close"}
      </Text>
    </Box>
  );
}
