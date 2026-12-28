import type { TerminalGap, TerminalPage, WatchedPage } from "@matka/protocol";
// Before the library, which needs it while it loads.
import "./browser-name.ts";
import * as loaded from "@xterm/headless";

// A CommonJS module: Node and bundlers differ in where they put its exports.
const xterm: typeof loaded =
  "default" in loaded && loaded.default
    ? // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- the whole module, one level deeper
      (loaded.default as typeof loaded)
    : loaded;

/** Lines of each stream. Older ones are dropped, like in a terminal. */
const SCROLLBACK = 2_000;
/** Streams of one run. Starting it again makes a new one. */
const MAX_STREAMS = 5;
/** Stored pieces that are kept to draw older output again. */
const MAX_ITEMS = 200;
const MAX_LINES = 500;

const gapWords: Record<TerminalGap, string> = {
  paused: "keeping output was paused",
  storage_full: "the machine had no space",
  storage_failed: "the machine could not store it",
  receiver_lost: "the receiver was interrupted",
  sanitizer_failed: "it could not be cleaned",
  too_fast: "it came too fast",
};

/** The sixteen colors, chosen to be readable on the app's background. */
const palette = [
  ...["#8b8b94", "#ff7b72", "#5fd38d", "#e3b341"],
  ...["#79b8ff", "#d2a8ff", "#56d4dd", "#e6e6ea"],
  ...["#a1a1aa", "#ffa198", "#7ee7a8", "#f2cc60"],
  ...["#a5d1ff", "#e2c5ff", "#87e8ef", "#ffffff"],
];
const hex = (value: number) => "#" + value.toString(16).padStart(6, "0");
function indexed(index: number): string | undefined {
  if (index < 16) return palette[index];
  if (index >= 232) return hex((8 + (index - 232) * 10) * 0x010101);
  const steps = [0, 95, 135, 175, 215, 255];
  const n = index - 16;
  const [r = 0, g = 0, b = 0] = [n / 36, (n / 6) % 6, n % 6].map(
    (step) => steps[Math.floor(step)],
  );
  return hex(r * 65_536 + g * 256 + b);
}

export type Span = {
  text: string;
  color?: string;
  background?: string;
  bold?: true;
  dim?: true;
  italic?: true;
  underline?: true;
};
/** The same object as long as nothing in the line changes. */
export type OutputLine = { key: number; text: string; spans: Span[] };
type Item = TerminalPage["items"][number];
type Terminal = loaded.Terminal;

/**
 * Draws one stream. The result is plain text with colors, for the page to show
 * as text, so nothing that a program prints can become markup, a link or a
 * command to the browser.
 */
class Screen {
  private readonly terminal: Terminal = new xterm.Terminal({
    ...{ allowProposedApi: true, scrollback: SCROLLBACK },
    ...{ cols: 120, rows: 40 },
  });
  private cache = new Map<number, { sign: string; line: OutputLine }>();
  readonly id: string;
  generation = 1;
  ended = false;
  constructor(id: string) {
    this.id = id;
  }

  async add({ records, removed, generation }: Item) {
    this.generation = generation;
    if (removed) await this.note("Output was deleted here");
    for (const record of records)
      if (record.kind === "output") await this.print(record.text);
      else if (record.kind === "resize")
        this.terminal.resize(Math.max(2, record.columns), record.rows);
      else if (record.kind === "gap")
        await this.note(
          `Output is missing here, because ${gapWords[record.reason]}`,
        );
      else this.ended = true;
  }
  private print(text: string) {
    return new Promise<void>((resolve) => {
      this.terminal.write(text, resolve);
    });
  }
  private note = (text: string) => this.print(`\r\n\u001b[0m[${text}]\r\n`);

  lines(): OutputLine[] {
    const { active } = this.terminal.buffer;
    const lines: OutputLine[] = [];
    const cache: typeof this.cache = new Map();
    for (
      let index = Math.max(0, active.length - MAX_LINES);
      index < active.length;
      index++
    ) {
      const spans = this.spans(index);
      const sign = JSON.stringify(spans);
      const known = this.cache.get(index);
      const line =
        known?.sign === sign
          ? known.line
          : { key: index, text: spans.map(({ text }) => text).join(""), spans };
      cache.set(index, { sign, line });
      lines.push(line);
    }
    this.cache = cache;
    while (lines.at(-1)?.text.trim() === "") lines.pop();
    return lines;
  }
  private spans(index: number): Span[] {
    const line = this.terminal.buffer.active.getLine(index);
    if (!line) return [];
    const end = line.translateToString(true).length;
    const spans: Span[] = [];
    let last = "";
    for (let column = 0, length = 0; length < end; column++) {
      const cell = line.getCell(column);
      if (!cell) break;
      // The second half of a wide character.
      if (!cell.getWidth()) continue;
      const text = cell.getChars() || " ";
      length += text.length;
      let color = cell.isFgRGB()
        ? hex(cell.getFgColor())
        : cell.isFgPalette()
          ? indexed(cell.getFgColor())
          : undefined;
      let background = cell.isBgRGB()
        ? hex(cell.getBgColor())
        : cell.isBgPalette()
          ? indexed(cell.getBgColor())
          : undefined;
      if (cell.isInverse())
        [color, background] = [background ?? "#17171b", color ?? "#e6e6ea"];
      const style = {
        ...(color ? { color } : {}),
        ...(background ? { background } : {}),
        ...(cell.isBold() ? { bold: true as const } : {}),
        ...(cell.isDim() ? { dim: true as const } : {}),
        ...(cell.isItalic() ? { italic: true as const } : {}),
        ...(cell.isUnderline() ? { underline: true as const } : {}),
      };
      const sign = JSON.stringify(style);
      const span = spans.at(-1);
      if (span && sign === last) span.text += text;
      else spans.push({ text, ...style });
      last = sign;
    }
    return spans;
  }
  dispose() {
    this.terminal.dispose();
  }
}

export type OutputStream = {
  id: string;
  generation: number;
  ended: boolean;
  lines: OutputLine[];
};

/** Everything that one page shows of a run's output, each stream apart. */
export class Output {
  private items: Item[] = [];
  private screens = new Map<string, Screen>();
  private work = Promise.resolve();
  private readonly onChange: () => void;
  /** Whether older output can be read than what is shown. */
  older = false;
  /** Whether the account accepts output now. */
  collecting = false;
  /** Something arrived, even if it is empty. */
  known = false;
  constructor(onChange: () => void) {
    this.onChange = onChange;
  }

  /** From the live connection. Pages are drawn one after the other. */
  add({ page, reset }: Pick<WatchedPage, "page" | "reset">): Promise<void> {
    return this.run(async () => {
      if (reset) {
        this.clear();
        this.items = [];
        this.older = page.more;
      }
      this.collecting = page.collecting;
      this.known = true;
      this.items.push(...page.items);
      await this.draw(page.items);
      if (this.items.length > MAX_ITEMS) {
        this.items = this.items.slice(-MAX_ITEMS);
        this.older = true;
      }
    });
  }
  /** What was printed before. Everything is drawn again, in order. */
  prepend({ items, more }: TerminalPage): Promise<void> {
    return this.run(async () => {
      this.items = [...items, ...this.items];
      this.older = more;
      this.clear();
      await this.draw(this.items);
    });
  }
  /** To ask for older output, unless there is enough on the page already. */
  get first(): string | undefined {
    return this.older && this.items.length < MAX_ITEMS
      ? this.items.at(0)?.cursor
      : undefined;
  }
  /** The latest stream comes last. */
  streams(): OutputStream[] {
    return [...this.screens.values()].map((screen) => ({
      ...{ id: screen.id, generation: screen.generation },
      ...{ ended: screen.ended, lines: screen.lines() },
    }));
  }
  dispose() {
    void this.run(() => {
      this.clear();
      return Promise.resolve();
    });
  }

  private run(step: () => Promise<void>) {
    this.work = this.work.then(step).then(this.onChange);
    return this.work;
  }
  private clear() {
    for (const screen of this.screens.values()) screen.dispose();
    this.screens.clear();
  }
  private async draw(items: readonly Item[]) {
    for (const item of items) {
      let screen = this.screens.get(item.streamId);
      if (!screen) {
        screen = new Screen(item.streamId);
        this.screens.set(item.streamId, screen);
        const [oldest] = this.screens.values();
        if (oldest && this.screens.size > MAX_STREAMS) {
          oldest.dispose();
          this.screens.delete(oldest.id);
        }
      }
      await screen.add(item);
    }
  }
}
