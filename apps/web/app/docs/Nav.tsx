"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export type NavGroup = {
  title: string;
  links: readonly { href: string; title: string }[];
};

function Links({ groups }: { groups: readonly NavGroup[] }) {
  const path = usePathname();
  return groups.map(({ title, links }) => (
    <div key={title} className="mb-6">
      <h2 className="px-3 text-sm font-semibold">{title}</h2>
      <ul className="mt-1.5">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              aria-current={path === link.href ? "page" : undefined}
              className={cn(
                "block rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                path === link.href && "bg-input font-medium text-ask",
              )}
            >
              {link.title}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  ));
}

/** All guides: beside the page, or folded above it on a small screen. */
export function DocsNav({ groups }: { groups: readonly NavGroup[] }) {
  const path = usePathname();
  return (
    <>
      <details
        key={path}
        className="mt-4 rounded-lg border border-border bg-card lg:hidden"
      >
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
          All guides
        </summary>
        <nav aria-label="Guides" className="px-1 pt-2">
          <Links groups={groups} />
        </nav>
      </details>
      <nav
        aria-label="Guides"
        className="sticky top-16 hidden max-h-[calc(100dvh-4rem)] overflow-y-auto py-10 pr-4 lg:block"
      >
        <Links groups={groups} />
      </nav>
    </>
  );
}
