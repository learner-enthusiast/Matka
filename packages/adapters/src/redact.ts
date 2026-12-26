export const HIDDEN = "[hidden]";

/** Ends before anything a shell would interpret, so nothing else is hidden. */
const VALUE = String.raw`[^\s'"\x60$()<>|;&\\]`;
const rules: readonly [RegExp, string][] = [
  [
    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/gu,
    HIDDEN,
  ],
  // Known token formats.
  [
    /\b(?:gh[pousr]_|github_pat_|glpat-|xox[abeoprs]-|sk-|sk_(?:live|test)_|rk_live_|pk_live_|matka_(?:dev|dc)_|npm_|hf_|AIza|ya29\.|whsec_|dop_v1_|SG\.)[\w.-]{8,}/gu,
    HIDDEN,
  ],
  [/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/gu, HIDDEN],
  [/\beyJ[\w-]{8,}\.[\w-]{8,}(?:\.[\w-]*)?/gu, HIDDEN],
  // Passwords inside addresses.
  [
    /(\b[a-z][a-z\d+.-]{1,20}:\/\/[^\s/:@'"]{0,200}:)[^\s/@'"]+(?=@)/giu,
    "$1" + HIDDEN,
  ],
  // Authorization headers and similar.
  [
    new RegExp(String.raw`\b(bearer|basic|token)(\s+)${VALUE}{8,}`, "giu"),
    "$1$2" + HIDDEN,
  ],
  [
    new RegExp(
      String.raw`((?:pass(?:word|wd|phrase)?|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|credentials?|auth)[\w-]{0,40}["']?\s{0,3}[=:]\s{0,3}["']?)(?!\[hidden\])${VALUE}{3,}`,
      "giu",
    ),
    "$1" + HIDDEN,
  ],
  [
    new RegExp(
      String.raw`(--?(?:pass(?:word|wd|phrase)?|secret|token|api-?key|access-?key)(?:\s+|=)["']?)(?!\[hidden\])${VALUE}{3,}`,
      "giu",
    ),
    "$1" + HIDDEN,
  ],
  [
    new RegExp(
      String.raw`(\s(?:-u|--user)\s+["']?[^\s:'"]{1,100}:)${VALUE}{1,}`,
      "gu",
    ),
    "$1" + HIDDEN,
  ],
];
/** Long random-looking text, but not words, paths or commit hashes. */
const opaque = /(?<![\w/+=-])[A-Za-z0-9+/_-]{40,}={0,2}(?![\w/+=-])/gu;
const isRandom = (text: string) =>
  !/^[a-f0-9]{40}$|^[a-f0-9]{64}$/u.test(text) &&
  !text.includes("/") &&
  /[a-z]/u.test(text) &&
  /[A-Z]/u.test(text) &&
  /\d/u.test(text);

export type Span = { start: number; end: number };
/** Where `redact` would hide something, in order and without overlaps. */
export function secretSpans(text: string): Span[] {
  const found: Span[] = [];
  for (const [pattern] of rules)
    for (const match of text.matchAll(pattern)) {
      // The groups of a rule are the part in front, which stays.
      const kept = match.slice(1).reduce((sum, one) => sum + one.length, 0);
      const { index } = match;
      found.push({ start: index + kept, end: index + match[0].length });
    }
  for (const { 0: match, index } of text.matchAll(opaque))
    if (isRandom(match))
      found.push({ start: index, end: index + match.length });
  found.sort((a, b) => a.start - b.start);
  const spans: Span[] = [];
  for (const span of found) {
    const last = spans.at(-1);
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end);
    else spans.push(span);
  }
  return spans;
}

/**
 * Hides what looks like a credential. This finds common formats, not every
 * secret, which is why remote answers need consent to send text at all.
 */
export function redact(text: string): { text: string; hidden: boolean } {
  let result = text;
  for (const [pattern, replacement] of rules)
    result = result.replace(pattern, replacement);
  result = result.replace(opaque, (match) =>
    isRandom(match) ? HIDDEN : match,
  );
  return { text: result, hidden: result !== text };
}

/**
 * Makes control characters, text direction marks and other invisible
 * characters readable, so text cannot look like something it is not.
 */
export const makeVisible = (text: string) =>
  text
    .replaceAll("\r\n", "\n")
    .replace(
      /[^\P{C}\n\t]|[\p{Zl}\p{Zp}]/gu,
      (character) =>
        `\\u{${(character.codePointAt(0) ?? 0).toString(16).padStart(4, "0")}}`,
    );
