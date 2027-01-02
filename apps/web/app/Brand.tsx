import Link from "next/link";
import { Mark } from "@matka/welcome";

/** The pot in the color of a question. */
export const Pot = ({
  className,
  cutout = "stroke-background",
}: {
  className: string;
  cutout?: string;
}) => (
  <Mark
    className={`[--color-foreground:var(--color-ask)] ${className}`}
    cutout={cutout}
  />
);

export function Brand() {
  return (
    <Link
      href="/"
      translate="no"
      className="wide inline-flex min-h-11 w-fit items-center gap-2.5 rounded-control text-[1.375rem] leading-none"
    >
      <Pot className="size-8" />
      Matka
    </Link>
  );
}

export const SkipLink = () => (
  <a
    href="#content"
    className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-foreground focus:px-4 focus:py-3 focus:text-body focus:font-semibold focus:text-background"
  >
    Skip to content
  </a>
);
