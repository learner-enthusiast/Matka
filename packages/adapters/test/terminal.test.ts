import { isSafeTerminalText, splitTerminalText } from "@matka/protocol";
import { describe, expect, test } from "vitest";
import { HIDDEN, redact, TerminalSanitizer } from "../src/index.ts";

const E = "\u001b";
const KEY = "sk-ant-api03-" + "Ab1".repeat(12);
const bytes = (text: string) => new TextEncoder().encode(text);
const clean = (text: string, columns = 80) => {
  const sanitizer = new TerminalSanitizer(columns);
  return sanitizer.push(bytes(text)) + sanitizer.end();
};
/** The same numbers every time, so that a failure can be repeated. */
function random(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) & 0x7fffffff;
    return (state >>> 8) % below;
  };
}

const sample = [
  `plain text, größe, 日本語, 👩‍💻 and more\r\n`,
  `${E}[1;38;5;208mcolored${E}[0m${E}[2K${E}[3Cgap${E}[1A${E}[10;4Hmoved\r\n`,
  `export API_KEY=${KEY} next\r\n`,
  `${E}]0;title ${KEY}\u0007${E}]8;;https://evil.example/${E}\\link${E}]8;;${E}\\\r\n`,
  `${E}]52;c;c2VjcmV0${E}\\${E}P1;2q~~image~~${E}\\${E}_app${E}\\after\r\n`,
  `password: ${E}[31mhunter2${E}[0m ok\r\n`,
  `-----BEGIN RSA PRIVATE KEY-----\r\nMIIEpAIBAAKCAQEA7\r\nq83vEjRWeJCrze8S\r\n-----END RSA PRIVATE KEY-----\r\ndone\r\n`,
  `${E}[6n${E}[c${E}[?1049;1000h${E}[>4;1m${E}[?2004h${E}Zprompt$ `,
].join("");

describe("terminal output", () => {
  test("keeps drawing, and removes what could do more", () => {
    const result = clean(sample);
    expect(isSafeTerminalText(result)).toBe(true);
    expect(result).toContain("größe, 日本語, 👩‍💻");
    expect(result).toContain(
      `${E}[1;38;5;208mcolored${E}[0m${E}[2K${E}[3Cgap${E}[1A${E}[10;4Hmoved`,
    );
    expect(result).toContain("\r\nlink\r\nafter\r\n");
    // Of several modes in one escape only the harmless one stays.
    expect(result.endsWith(`${E}[?1049hprompt$ `)).toBe(true);
    for (const gone of ["title", "evil", "c2Vj", "image", "app", "[6n", "[c"])
      expect(result).not.toContain(gone);
  });

  test("hides secrets, also inside colors, wrapped lines and keys", () => {
    const result = clean(sample);
    for (const secret of [KEY, "hunter2", "MIIE", "q83v"])
      expect(result).not.toContain(secret);
    expect(result).toContain(`API_KEY=${HIDDEN} next`);
    expect(result).toContain(`password: ${E}[31m${HIDDEN}${E}[0m ok`);
    expect(result).toContain("done");
    expect(clean(`sk-${E}[1mabcd${E}[22mefghijkl end`)).not.toContain("efgh");
    // The program broke the line at the edge of a narrow terminal.
    const wrapped = clean(
      `token ${KEY.slice(0, 34)}\r\n${KEY.slice(34)} x`,
      40,
    );
    expect(wrapped).toBe(`token ${HIDDEN}\r\n x`);
    // Not wrapped, so the next line has nothing to do with it.
    expect(clean(`token=${KEY}\r\nnext`, 200)).toBe(`token=${HIDDEN}\r\nnext`);
    // Moving over a gap separates words like a space.
    expect(clean(`Bearer${E}[1Cabcdefgh12345`)).not.toContain("abcdefgh");
  });

  test("the result does not depend on how the bytes were divided", () => {
    const whole = clean(sample);
    const input = bytes(sample);
    for (let seed = 1; seed <= 300; seed++) {
      const next = random(seed);
      const sanitizer = new TerminalSanitizer(80);
      let result = "";
      for (let at = 0; at < input.length;) {
        const size = 1 + next(seed % 3 ? 7 : 90);
        result += sanitizer.push(input.subarray(at, at + size));
        at += size;
      }
      expect(result + sanitizer.end()).toBe(whole);
    }
  });

  test("pauses at any place reveal nothing and lose nothing", () => {
    const input = bytes(sample);
    const visible = (text: string) =>
      text.replace(/\u001b(?:\[[^@-~]*[@-~]|.)/gu, "");
    for (let at = 1; at < input.length; at++) {
      const sanitizer = new TerminalSanitizer(80);
      const parts = [
        sanitizer.push(input.subarray(0, at)) + sanitizer.flush(),
        sanitizer.push(input.subarray(at)) + sanitizer.flush(),
        sanitizer.end(),
      ];
      for (const part of parts) expect(isSafeTerminalText(part)).toBe(true);
      const result = visible(parts.join(""));
      for (const secret of [KEY, "hunter2", "MIIE", "q83v", "c2Vj"])
        expect(result).not.toContain(secret);
      expect(result).toContain("日本語");
      expect(result).toContain("done");
      expect(result.endsWith("prompt$ ")).toBe(true);
    }
  });

  test("random bytes are always made safe", () => {
    const next = random(7);
    const odd = [0x1b, 0x5b, 0x5d, 0x9b, 0x3f, 0x68, 0x07, 0x0a, 0xe2, 0x80];
    for (let round = 0; round < 300; round++) {
      const sanitizer = new TerminalSanitizer(1 + next(200));
      let result = "";
      for (let part = 0; part < 5; part++) {
        const piece = Uint8Array.from({ length: 1 + next(300) }, () =>
          next(3) ? next(256) : (odd[next(odd.length)] ?? 0),
        );
        result += sanitizer.push(piece) + (next(2) ? sanitizer.flush() : "");
      }
      result += sanitizer.end();
      expect(isSafeTerminalText(result)).toBe(true);
      const pieces = splitTerminalText(result, 90);
      expect(pieces.join("")).toBe(result);
      for (const piece of pieces) {
        expect(piece.length).toBeLessThanOrEqual(90);
        expect(isSafeTerminalText(piece)).toBe(true);
      }
    }
  });

  test("endless lines and escapes need bounded memory and time", () => {
    const sanitizer = new TerminalSanitizer();
    const block = bytes("x".repeat(65_536));
    let size = 0;
    const started = performance.now();
    for (let count = 0; count < 64; count++)
      size += sanitizer.push(block).length;
    expect(size).toBeGreaterThan(64 * 65_536 - 10_000);
    sanitizer.push(bytes(`${E}]0;`));
    for (let count = 0; count < 64; count++)
      expect(sanitizer.push(block)).toBe("");
    expect(sanitizer.push(bytes("\u0007after ")) + sanitizer.flush()).toMatch(
      /after $/u,
    );
    // 8 MiB. Generous, because other tests run at the same time.
    expect(performance.now() - started).toBeLessThan(5_000);
  });

  test("a secret in one long line without spaces is hidden to its end", () => {
    const long = `token=${"Zx9".repeat(20_000)} tail`;
    expect(clean(long)).toBe(`token=${HIDDEN} tail`);
  });

  test("finds the same as redact does for ordinary text", () => {
    for (const text of [
      `curl -u me:pass1234 https://a:b@c.example/ --token abcdef`,
      `{"password": "abc def", "n": 1}`,
      `Authorization: Bearer abcdefghijk and ghp_abcdefghijklmnop`,
    ])
      expect(clean(text)).toBe(redact(text).text);
  });
});
