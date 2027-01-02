import Link from "next/link";
import { ArrowLeftIcon, ArrowRightIcon, SparklesIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { docs, markdownOf, pathOf, type Doc } from "@/content";
import { SITE } from "@/lib/site";
import { Copy } from "../Copy";
import { Inline, Markdown } from "./Markdown";
import { OnThisPage } from "./OnThisPage";
import { idOf, sectionsOf } from "./sections";

const next =
  "group flex flex-1 flex-col gap-1 rounded-panel border border-border bg-card px-5 py-4 text-lg font-semibold transition-colors hover:border-strong hover:bg-hover";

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
      <div aria-hidden className="read-so-far" />
      <article className="arrive mx-auto w-full max-w-3xl min-w-0 py-10 lg:py-14">
        <h1 className="wide text-4xl sm:text-5xl">{doc.title}</h1>
        <p className="mt-4 text-lg leading-7 text-muted-foreground">
          <Inline text={doc.summary} />
        </p>
        <div className="mt-7 mb-10 flex flex-wrap gap-2 border-b border-border pb-7">
          <Copy
            text={markdownOf(doc)}
            label="Copy page for AI"
            variant="outline"
          />
          <a
            href={`https://claude.ai/new?q=${encodeURIComponent(question)}`}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: "outline" })}
          >
            <SparklesIcon data-icon="inline-start" />
            Ask Claude
          </a>
          <a
            href={`https://chatgpt.com/?q=${encodeURIComponent(question)}`}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: "outline" })}
          >
            Ask ChatGPT
          </a>
          <a href={source} className={buttonVariants({ variant: "ghost" })}>
            View Markdown
          </a>
        </div>
        <Markdown text={doc.body} />
        <nav
          aria-label="More guides"
          className="mt-16 flex flex-col gap-4 sm:flex-row"
        >
          {before && (
            <Link href={pathOf(before)} className={next}>
              <span className="flex items-center gap-1.5 text-body font-normal text-muted-foreground">
                <ArrowLeftIcon
                  aria-hidden="true"
                  className="size-4 transition-transform duration-200 ease-settle group-hover:-translate-x-1.5"
                />
                Previous
              </span>
              {before.title}
            </Link>
          )}
          {after && (
            <Link href={pathOf(after)} className={`${next} sm:items-end`}>
              <span className="flex items-center gap-1.5 text-body font-normal text-muted-foreground">
                Next
                <ArrowRightIcon
                  aria-hidden="true"
                  className="size-4 transition-transform duration-200 ease-settle group-hover:translate-x-1.5"
                />
              </span>
              {after.title}
            </Link>
          )}
        </nav>
      </article>
      <aside className="sticky top-16 hidden max-h-[calc(100dvh-4rem)] self-start overflow-y-auto py-16 xl:block">
        {headings.length > 1 && <OnThisPage headings={headings} />}
      </aside>
    </div>
  );
}
