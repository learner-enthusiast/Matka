export class FrameTooLarge extends Error {}

const NEWLINE = 10;

/**
 * Splits a byte stream into newline-terminated JSON frames. Chunks may hold
 * part of a frame or several. JSON text never contains a raw newline.
 */
export class FrameDecoder {
  private pending: Buffer[] = [];
  private size = 0;
  private readonly maxBytes: number;
  constructor(maxBytes: number) {
    this.maxBytes = maxBytes;
  }

  /** Returns the frames completed by this chunk. */
  push(chunk: Buffer): string[] {
    const frames: string[] = [];
    let rest = chunk;
    for (;;) {
      const end = rest.indexOf(NEWLINE);
      const part = end < 0 ? rest : rest.subarray(0, end);
      this.size += part.length;
      if (this.size > this.maxBytes) throw new FrameTooLarge();
      this.pending.push(part);
      if (end < 0) return frames;
      frames.push(Buffer.concat(this.pending).toString("utf8"));
      this.pending = [];
      this.size = 0;
      rest = rest.subarray(end + 1);
    }
  }
}
export const encodeFrame = (value: object) => JSON.stringify(value) + "\n";
