import { clearLine, createInterface, cursorTo } from "node:readline";
import { makeVisible } from "@matka/adapters";

export type Screen = {
  /** A line of Matka's own. */
  say: (text: string) => void;
  /** Part of what the agent writes. Shown once a line is complete. */
  stream: (text: string) => void;
  flush: () => void;
  /** What stands before the place to type. */
  ask: (label: string) => void;
  close: () => void;
};

/**
 * A terminal with lines above and one place to type below. What an agent
 * writes can hold anything, so nothing of it may control the terminal.
 */
export function createScreen(
  input: NodeJS.ReadStream,
  output: NodeJS.WriteStream,
  on: {
    line: (text: string) => void;
    interrupt: () => void;
    /** Nobody can see or type anything any more. */
    gone: () => void;
  },
): Screen {
  const reader = createInterface({ input, output, prompt: "> " });
  let rest = "";
  let isOver = false;
  const gone = () => {
    if (isOver) return;
    isOver = true;
    on.gone();
  };
  for (const one of [reader, input, output]) one.on("error", gone);
  const write = (text: string) => {
    if (isOver) return;
    if (output.isTTY) {
      cursorTo(output, 0);
      clearLine(output, 0);
    }
    output.write(text + "\n");
    reader.prompt(true);
  };
  const flush = () => {
    if (rest) write(makeVisible(rest));
    rest = "";
  };
  reader.on("line", on.line);
  reader.on("SIGINT", on.interrupt);
  return {
    say: (text) => {
      flush();
      write(makeVisible(text));
    },
    stream: (text) => {
      const lines = (rest + text).split("\n");
      rest = lines.pop() ?? "";
      if (lines.length) write(makeVisible(lines.join("\n")));
    },
    flush,
    ask: (label) => {
      if (isOver) return;
      reader.setPrompt(label);
      reader.prompt(true);
    },
    close: () => {
      if (isOver) return;
      isOver = true;
      reader.close();
    },
  };
}
