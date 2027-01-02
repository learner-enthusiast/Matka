import { docs, pathOf } from "@/content";

export const idOf = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/gu, "-");

/** The part of a page under one heading. Code blocks can hold a "#" too. */
export function sectionsOf(body: string) {
  const sections: { heading: string; level: number; text: string }[] = [];
  let current = { heading: "", level: 2, text: "" };
  let code = false;
  for (const line of body.split("\n")) {
    if (line.startsWith("```")) code = !code;
    const match = code ? null : /^(#{2,3}) (.+)$/u.exec(line);
    if (!match) {
      current.text += `${line}\n`;
      continue;
    }
    sections.push(current);
    current = {
      heading: match[2] ?? "",
      level: match[1]?.length ?? 2,
      text: "",
    };
  }
  return [...sections, current].filter(
    ({ heading, text }) => heading || text.trim(),
  );
}

export type Entry = {
  page: string;
  heading: string;
  href: string;
  text: string;
};

const plain = (markdown: string) =>
  markdown
    .replace(/^```.*$/gmu, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/gu, "$1")
    .replace(/^\|[\s|:-]+\|$/gmu, "")
    .replace(/[`*>|]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();

/** Everything that the search looks through. */
export const searchIndex = (): Entry[] =>
  docs.flatMap((doc) => {
    const sections = sectionsOf(doc.body);
    // Text above the first heading belongs to the page itself.
    const opening = sections.find(({ heading }) => !heading)?.text ?? "";
    return [
      {
        ...{ page: doc.title, heading: "", href: pathOf(doc) },
        text: plain(`${doc.summary}\n${opening}`),
      },
      ...sections
        .filter(({ heading }) => heading)
        .map(({ heading, text }) => ({
          ...{ page: doc.title, heading, text: plain(text) },
          href: `${pathOf(doc)}#${idOf(heading)}`,
        })),
    ];
  });
