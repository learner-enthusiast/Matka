import { redact } from "@matka/adapters";
import type { TerminalGap, TerminalRecord } from "@matka/protocol";
import xterm from "@xterm/headless";

const SCROLLBACK = 5_000;
export const gapWords: Record<TerminalGap, string> = {
  paused: "keeping output was paused",
  storage_full: "there was no space",
  storage_failed: "it could not be stored",
  receiver_lost: "the receiver was interrupted",
  sanitizer_failed: "it could not be cleaned",
  too_fast: "it came too fast",
};

/**
 * Draws stored output as text, like the program's own terminal did. Programs
 * move around on the screen, so the bare text in order would make no sense.
 */
export class Screen {
  private readonly terminal: InstanceType<typeof xterm.Terminal>;
  gaps = 0;
  constructor() {
    this.terminal = new xterm.Terminal({
      ...{ allowProposedApi: true, scrollback: SCROLLBACK },
      ...{ cols: 120, rows: 40 },
    });
  }

  async write(records: readonly TerminalRecord[]) {
    for (const record of records)
      if (record.kind === "output") await this.print(record.text);
      else if (record.kind === "resize")
        this.terminal.resize(Math.max(2, record.columns), record.rows);
      else if (record.kind === "gap") {
        this.gaps += 1;
        await this.print(
          `\r\n\u001b[0m[Output is missing here: ${gapWords[record.reason]}]\r\n`,
        );
      }
  }
  private print(text: string) {
    return new Promise<void>((resolve) => {
      this.terminal.write(text, resolve);
    });
  }

  /** Without the empty lines at the end. */
  lines(): string[] {
    const { active } = this.terminal.buffer;
    const lines: string[] = [];
    let wrapped: string[] = [];
    const finish = () => {
      // Once more, because a program may have put a secret together in parts.
      const { text, hidden } = redact(wrapped.join(""));
      lines.push(...(hidden ? [text] : wrapped));
      wrapped = [];
    };
    for (let index = 0; index < active.length; index++) {
      const line = active.getLine(index);
      if (!line) continue;
      if (wrapped.length && !line.isWrapped) finish();
      wrapped.push(line.translateToString(true));
    }
    finish();
    while (lines.at(-1)?.trim() === "") lines.pop();
    return lines;
  }
  dispose() {
    this.terminal.dispose();
  }
}
