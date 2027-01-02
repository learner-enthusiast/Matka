"use client";
import { useEffect, useState } from "react";
import { cn } from "cn";

type Heading = { id: string; title: string; level: number };

/** The headings of a page, with the one that is being read marked. */
export function OnThisPage({ headings }: { headings: readonly Heading[] }) {
  const [current, setCurrent] = useState(headings[0]?.id);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries.find(({ isIntersecting }) => isIntersecting);
        if (first) setCurrent(first.target.id);
      },
      { rootMargin: "-80px 0px -65% 0px" },
    );
    for (const { id } of headings) {
      const heading = document.getElementById(id);
      if (heading) observer.observe(heading);
    }
    return () => {
      observer.disconnect();
    };
  }, [headings]);
  return (
    <nav aria-label="On this page">
      <h2 className="text-body font-semibold">On this page</h2>
      <ul className="mt-3 border-l-2 border-border">
        {headings.map(({ id, title, level }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className={cn(
                "-ml-0.5 block border-l-2 border-transparent py-1.5 pl-4 text-sm leading-5 text-muted-foreground transition-colors hover:text-foreground",
                level > 2 && "pl-7",
                current === id &&
                  "border-foreground font-medium text-foreground",
              )}
            >
              {title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
