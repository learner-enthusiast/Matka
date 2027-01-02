import type { Entry } from "./sections";

/**
 * Sections that have every word, best first. A word in a title counts more
 * than one in a heading, and that more than one in the text.
 */
export function find(entries: readonly Entry[], query: string): Entry[] {
  const words = query.toLowerCase().split(/\s+/u).filter(Boolean);
  if (words.length === 0) return entries.filter(({ heading }) => !heading);
  return entries
    .map((entry) => {
      const [page, heading, text] = [
        entry.page.toLowerCase(),
        entry.heading.toLowerCase(),
        entry.text.toLowerCase(),
      ];
      let score = 0;
      for (const word of words) {
        const found =
          (page.includes(word) ? (entry.heading ? 3 : 8) : 0) +
          (heading.includes(word) ? 6 : 0) +
          (text.includes(word) ? 1 : 0);
        if (!found) return { entry, score: 0 };
        score += found;
      }
      return { entry, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map(({ entry }) => entry);
}

/** The text around the first word that was found. */
export function excerpt({ text }: Entry, query: string) {
  const lower = text.toLowerCase();
  const at = Math.max(
    0,
    ...query
      .toLowerCase()
      .split(/\s+/u)
      .filter(Boolean)
      .slice(0, 1)
      .map((word) => lower.indexOf(word)),
  );
  const start = at < 40 ? 0 : text.indexOf(" ", at - 40) + 1;
  return `${start ? "… " : ""}${text.slice(start, start + 110)}`;
}
