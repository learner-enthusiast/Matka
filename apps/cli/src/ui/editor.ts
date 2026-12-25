import { stripVTControlCharacters } from "node:util";

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
export const graphemes = (text: string) =>
  Array.from(segmenter.segment(text), (item) => item.segment);

export class Editor {
  line = "";
  cursor = 0;
  selected = 0;
  dismissed = false;
  private history: string[] = [];
  private index = 0;
  private draft = "";

  replace(line: string, cursor = graphemes(line).length) {
    this.line = line;
    this.cursor = cursor;
    this.selected = 0;
    this.dismissed = false;
  }

  edit(input: string, key: "insert" | "backspace" | "delete") {
    const parts = graphemes(this.line);
    if (key === "backspace" && this.cursor === 0) return;
    const at = this.cursor - Number(key === "backspace");
    const clean = stripVTControlCharacters(input.slice(0, 1024)).replace(
      /\p{Cc}/gu,
      "",
    );
    const prefix = parts.slice(0, at).join("") + clean;
    const line = prefix + parts.slice(at + Number(key !== "insert")).join("");
    if (line.length <= 1024) this.replace(line, graphemes(prefix).length);
  }

  recall(direction: number) {
    if (this.index === this.history.length) this.draft = this.line;
    this.index = Math.max(
      0,
      Math.min(this.history.length, this.index + direction),
    );
    this.replace(this.history[this.index] ?? this.draft);
    this.dismissed = true;
  }

  reset(remember?: string) {
    if (remember && this.history.at(-1) !== remember)
      this.history = [...this.history.slice(-49), remember];
    this.index = this.history.length;
    this.draft = "";
    this.replace("");
  }
}
