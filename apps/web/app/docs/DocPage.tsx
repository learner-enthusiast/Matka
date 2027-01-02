import Link from "next/link";
import { ArrowLeftIcon, ArrowRightIcon, SparklesIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { docs, markdownOf, pathOf, type Doc } from "@/content";
import { SITE } from "@/lib/site";
import { Copy } from "../Copy";
import { Markdown } from "./Markdown";
import { OnThisPage } from "./OnThisPage";
import { idOf, sectionsOf } from "./sections";

const next =
  "flex flex-1 flex-col gap-1 rounded-xl border border-border p-4 hover:border-reply focus-visible:ring-2 focus-visible:ring-ring";

export function DocPage({ doc }: { doc: Doc }) {
  const at = docs.indexOf(doc);
  const [before, after] = [docs[at - 1], docs[at + 1]];
  const headings = sectionsOf(doc.body)
    .filter(({ heading }) => heading)
    .map(({ heading, level }) => ({
      ...{ id: idOf(heading), title: heading.replaceAll("`", ""), level },
    }));
  const source = `/docs/${doc.slug}.md`;
  const question = `Read ${SITE}${source} and help me with it.`;
  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_13rem] xl:gap-12">
      <article className="max-w-3xl min-w-0 py-10">
        <h1 className="font-display text-4xl font-bold tracking-tight text-balance sm:text-5xl">
          {doc.title}
        </h1>
        <p className="mt-4 text-lg leading-8 text-muted-foreground">
          {doc.summary}
        </p>
        <div className="mt-5 mb-8 flex flex-wrap gap-2 border-b border-border pb-6">
          <Copy
            text={markdownOf(doc)}
            label="Copy page for AI"
            variant="outline"
          />
          <Button
            variant="outline"
            nativeButton={false}
            render={
              <a
                href={`https://claude.ai/new?q=${encodeURIComponent(question)}`}
                target="_blank"
                rel="noreferrer"
              />
            }
          >
            <SparklesIcon data-icon="inline-start" />
            Ask Claude
          </Button>
          <Button
            variant="outline"
            nativeButton={false}
            render={
              <a
                href={`https://chatgpt.com/?q=${encodeURIComponent(question)}`}
                target="_blank"
                rel="noreferrer"
              />
            }
          >
            Ask ChatGPT
          </Button>
          <Button
            variant="ghost"
            nativeButton={false}
            render={<a href={source} />}
          >
            View Markdown
          </Button>
        </div>
        <Markdown text={doc.body} />
        <nav
          aria-label="More guides"
          className="mt-14 flex flex-col gap-4 sm:flex-row"
        >
          {before && (
            <Link href={pathOf(before)} className={next}>
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <ArrowLeftIcon aria-hidden="true" className="size-4" />
                Previous
              </span>
              {before.title}
            </Link>
          )}
          {after && (
            <Link href={pathOf(after)} className={`${next} sm:items-end`}>
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                Next
                <ArrowRightIcon aria-hidden="true" className="size-4" />
              </span>
              {after.title}
            </Link>
          )}
        </nav>
      </article>
      <aside className="sticky top-16 hidden max-h-[calc(100dvh-4rem)] self-start overflow-y-auto py-12 xl:block">
        {headings.length > 1 && <OnThisPage headings={headings} />}
      </aside>
    </div>
  );
}
