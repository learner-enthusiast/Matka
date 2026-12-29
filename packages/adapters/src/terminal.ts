import { isAllowedEscape } from "@matka/protocol";
import { HIDDEN, secretSpans, type Span } from "./redact.ts";

/** Titles and images can be long, but a broken one must not hide everything. */
const MAX_SKIPPED = 16 * 1024 * 1024;
const MAX_SEQUENCE = 70;
/** A line this long is released even if no end is in sight. */
const MAX_LINE = 8_192;
/** What is kept of it, to recognize a secret that continues. */
const CONTEXT = 1_024;
const MAX_KEY_LINES = 200;

const invisible =
  /[\u0000-\u0007\u000b\u000c\u000e-\u001a\u001c-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/gu;
const special = /[\u0008\n\r\u001b]/gu;
const keyStart = /-----BEGIN [A-Z ]*PRIVATE KEY-----/u;
const keyEnd = /-----END [A-Z ]*PRIVATE KEY-----/u;
/** Escapes that neither move the cursor nor change the screen. */
const inline = /^\u001b\[(?:[\d;:]*[mKX]|\?(?:7|25|2026)[hl])$/u;
const forward = /^\u001b\[\d*C$/u;

type Mark = {
  /** Position in the line. */
  at: number;
  escape: string;
  /** The line has a space here that the escape stands for. */
  blank: boolean;
};

/**
 * Cleans what a program prints, piece by piece. Escapes that could do more
 * than draw are removed. Text that looks like a secret is hidden, also when it
 * arrives in parts, contains colors or is wrapped. It holds back the last word
 * until it is complete. This finds common formats, not every secret: programs
 * that draw a secret letter by letter in different places can defeat it.
 */
export class TerminalSanitizer {
  /** Tells whether a line was wrapped. */
  columns: number;
  private readonly decoder = new TextDecoder("utf-8", { ignoreBOM: true });
  private mode: "text" | "escape" | "sequence" | "charset" | "skip" = "text";
  private sequence = "";
  private skipped = 0;
  private line = "";
  private released = 0;
  private marks: Mark[] = [];
  private output = "";
  /** The last thing released was a hidden part, so it is not named twice. */
  private hidden = false;
  /** A secret reached the end of the line and may go on. */
  private continues = false;
  /** Lines of a private key so far. */
  private key: number | undefined;

  constructor(columns = 120) {
    this.columns = columns;
  }

  /** Returns what can be released now. */
  push(bytes: Uint8Array): string {
    this.read(this.decoder.decode(bytes, { stream: true }));
    return this.take();
  }
  /** For a pause in the output. Holds back the last word. */
  flush(): string {
    this.release(this.safeEnd(), secretSpans(this.line));
    return this.take();
  }
  /** Nothing follows. An unfinished escape is dropped. */
  end(): string {
    this.read(this.decoder.decode());
    this.settle("");
    return this.take();
  }

  private take() {
    const { output } = this;
    this.output = "";
    return output;
  }

  private read(text: string) {
    let at = 0;
    while (at < text.length) {
      if (this.mode === "skip") at = this.skip(text, at);
      else if (this.mode === "text") {
        special.lastIndex = at;
        const next = special.exec(text)?.index ?? text.length;
        this.add(text.slice(at, next));
        const control = text[next];
        at = next + 1;
        if (control === "\u001b") this.mode = "escape";
        else if (control !== undefined) this.settle(control);
      } else at = this.escape(text, at);
    }
  }

  private escape(text: string, at: number): number {
    const character = text.charAt(at);
    if (character === "\u001b") {
      this.mode = "escape";
      this.sequence = "";
      return at + 1;
    }
    // Anything that no escape contains ends the attempt and counts by itself.
    if (character < " " || character > "~") {
      this.mode = "text";
      this.sequence = "";
      return at;
    }
    if (this.mode === "escape") {
      if (character === "[") {
        this.mode = "sequence";
        this.sequence = "\u001b[";
      } else if ("]PX^_".includes(character)) {
        this.mode = "skip";
        this.skipped = 0;
      } else if (character >= " " && character <= "/") {
        this.mode = "charset";
        this.sequence = "\u001b" + character;
      } else this.finish("\u001b" + character);
      return at + 1;
    }
    if (this.sequence.length <= MAX_SEQUENCE) this.sequence += character;
    const last =
      this.mode === "charset"
        ? character > "/"
        : character >= "@" && character <= "~";
    if (last) this.finish(this.sequence);
    return at + 1;
  }

  /** Titles, links, clipboard, images. Ends with a bell or ESC \. */
  private skip(text: string, at: number): number {
    const end = /[\u0007\u0018\u001a\u001b\u009c]/gu;
    end.lastIndex = at;
    const found = end.exec(text);
    const next = found?.index ?? text.length;
    this.skipped += next - at;
    if (!found) {
      if (this.skipped > MAX_SKIPPED) this.mode = "text";
      return next;
    }
    // ESC \ is itself an escape without any effect, which is dropped.
    this.mode = found[0] === "\u001b" ? "escape" : "text";
    return next + 1;
  }

  private finish(sequence: string) {
    this.mode = "text";
    this.sequence = "";
    const modes = /^\u001b\[\?([\d;]+)([hl])$/u.exec(sequence);
    if (modes) {
      for (const mode of (modes[1] ?? "").split(";"))
        this.draw(`\u001b[?${mode}${modes[2] ?? ""}`);
    } else this.draw(sequence);
  }
  private draw(escape: string) {
    if (!isAllowedEscape(escape)) return;
    const blank = forward.test(escape);
    if (!blank && !inline.test(escape)) {
      this.settle(escape);
      return;
    }
    this.marks.push({ at: this.line.length, escape, blank });
    // Some programs move over a gap instead of printing spaces.
    if (blank) this.line += " ";
    this.limit();
  }

  private add(text: string) {
    this.line += text.replace(invisible, "");
    this.limit();
  }
  private limit() {
    if (this.line.length <= MAX_LINE && this.marks.length <= MAX_LINE) return;
    const spans = this.spans();
    this.release(this.safeEnd(), spans);
    if (
      this.line.length - this.released > CONTEXT ||
      this.marks.length > CONTEXT
    ) {
      this.continues = spans.at(-1)?.end === this.line.length;
      this.release(this.line.length, spans);
    }
    const cut = Math.min(this.released, this.line.length - CONTEXT);
    if (cut <= 0) return;
    this.line = this.line.slice(cut);
    this.released -= cut;
    this.marks = this.marks.map((mark) => ({ ...mark, at: mark.at - cut }));
  }

  /** Secrets in the line, and the rest of one from the line before. */
  private spans(): Span[] {
    const spans = secretSpans(this.line);
    if (this.key !== undefined)
      return [{ start: 0, end: Math.max(1, this.line.length) }];
    if (!this.continues) return spans;
    const rest = /^\s*[\w.~+/=-]*/u.exec(this.line.slice(this.released));
    const end = this.released + (rest?.[0].length ?? 0);
    return [
      ...(end > this.released ? [{ start: this.released, end }] : []),
      ...spans.filter((span) => span.end > end),
    ];
  }

  /** Everything before the last word, which may not be complete. */
  private safeEnd() {
    if (this.key !== undefined || this.continues) return this.released;
    // From the end. A pattern would try every place in a long word, which took
    // seconds for a line of 60 kB and held up the daemon meanwhile.
    let word = this.line.length;
    while (word > 0 && !/\s/u.test(this.line.charAt(word - 1))) word--;
    const inside = secretSpans(this.line).find(
      ({ start, end }) => start < word && end > word,
    );
    return Math.max(this.released, inside ? inside.start : word);
  }

  /** The line is complete, because the cursor leaves it. */
  private settle(control: string) {
    const { line } = this;
    const spans = this.spans();
    this.release(line.length, spans);
    if (this.key !== undefined) {
      this.key += line.trim() ? 1 : 0;
      if (keyEnd.test(line) || this.key > MAX_KEY_LINES) this.key = undefined;
    } else if (keyStart.test(line) && !keyEnd.test(line)) this.key = 0;
    if (line.trim())
      this.continues =
        spans.at(-1)?.end === line.trimEnd().length &&
        line.length >= this.columns - 4;
    if (this.key === undefined && !this.continues) this.hidden = false;
    this.line = "";
    this.released = 0;
    this.output += control;
  }

  private release(end: number, spans: readonly Span[]) {
    let at = this.released;
    const write = (to: number) => {
      while (at < to) {
        const from = at;
        const span = spans.find((one) => one.end > from);
        if (!span || span.start >= to) {
          this.output += this.line.slice(at, to);
          at = to;
          this.hidden = false;
        } else if (span.start > at) {
          this.output += this.line.slice(at, span.start);
          at = span.start;
          this.hidden = false;
        } else {
          if (!this.hidden) this.output += HIDDEN;
          this.hidden = true;
          at = Math.min(span.end, to);
        }
      }
    };
    const whole = end === this.line.length;
    let done = 0;
    for (const mark of this.marks) {
      if (mark.at > end || (mark.at === end && !whole)) break;
      write(mark.at);
      this.output += mark.escape;
      if (mark.blank) at = mark.at + 1;
      done += 1;
    }
    this.marks.splice(0, done);
    write(end);
    this.released = Math.max(this.released, at);
  }
}
