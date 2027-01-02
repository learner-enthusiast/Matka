"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";

export type NavGroup = {
  title: string;
  links: readonly { href: string; title: string }[];
};

function Links({ groups }: { groups: readonly NavGroup[] }) {
  const path = usePathname();
  return groups.map(({ title, links }) => (
    <div key={title} className="mb-7">
      <h2 className="px-3 text-body font-semibold">{title}</h2>
      <ul className="mt-1.5">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              aria-current={path === link.href ? "page" : undefined}
              className={cn(
                "flex min-h-9 items-center rounded-control px-3 py-1.5 text-body leading-6 text-muted-foreground transition-colors hover:bg-card hover:text-foreground pointer-coarse:min-h-11",
                path === link.href &&
                  "bg-input font-medium text-foreground hover:bg-input",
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
        className="more more-end mt-6 rounded-control border border-border bg-card lg:hidden"
      >
        <summary className="min-h-12 rounded-control px-4 font-medium">
          All guides
        </summary>
        <nav aria-label="Guides" className="border-t border-border px-2 pt-4">
          <Links groups={groups} />
        </nav>
      </details>
      <nav
        aria-label="Guides"
        className="sticky top-16 hidden max-h-[calc(100dvh-4rem)] no-scrollbar -ml-3 overflow-y-auto py-12 lg:block"
      >
        <Links groups={groups} />
      </nav>
    </>
  );
}
