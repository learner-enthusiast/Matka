"use client";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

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
      <h2 className="text-sm font-semibold">On this page</h2>
      <ul className="mt-3 border-l border-border">
        {headings.map(({ id, title, level }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className={cn(
                "-ml-px block border-l border-transparent py-1.5 pl-4 text-sm leading-5 text-muted-foreground hover:text-foreground",
                level > 2 && "pl-7",
                current === id && "border-reply text-reply",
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
