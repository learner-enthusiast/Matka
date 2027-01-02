import { groups } from "@/content";
import { SITE } from "@/lib/site";

export const dynamic = "force-static";

/** The list of pages for AI agents. See llmstxt.org. */
export function GET() {
  const lists = groups.map(
    ({ title, docs }) =>
      `## ${title}\n\n${docs
        .map(
          (doc) =>
            `- [${doc.title}](${SITE}/docs/${doc.slug}.md): ${doc.summary}`,
        )
        .join("\n")}`,
  );
  return new Response(
    `# Matka

> Follow the coding agents on your machines, and answer their questions from the browser or your phone. Install the command line with \`npm install -g matka-cli\`.

Sharing a session and allowing answers from elsewhere are decisions of a person. The commands for them refuse to run in an agent's shell. Ask the person to run them.

${lists.join("\n\n")}
`,
    { headers: { "Content-Type": "text/plain; charset=utf-8" } },
  );
}
