import type { ReactNode } from "react";

/** The pot. `cutout` is the color behind it, which its prompt shows. */
export function Mark({
  className,
  cutout = "stroke-card",
}: {
  className: string;
  cutout?: string;
}) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 48 48">
      <path
        className="fill-foreground"
        d="M13 6a2 2 0 0 1 2-2h18a2 2 0 0 1 0 4H15a2 2 0 0 1-2-2Zm3 5h16c0 6 11 7 11 18 0 10-8 15-19 15S5 39 5 29c0-11 11-12 11-18Z"
      />
      <path
        className={cutout}
        fill="none"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m16 23 5 5-5 5m9 0h7"
      />
    </svg>
  );
}

export default function Welcome({ children }: { children?: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-4 text-foreground">
      <div className="w-full max-w-panel rounded-panel border border-border bg-card p-6 text-center shadow-panel sm:p-8">
        <Mark className="mx-auto mb-4 h-10 w-10" />
        <h1 className="text-heading leading-6 font-semibold tracking-tight">
          Welcome to Matka
        </h1>
        <p className="mx-auto mt-2 max-w-[34ch] text-body leading-5 text-balance text-muted-foreground">
          After pairing your computer, your tracked sessions will appear here.
        </p>
        {children}
      </div>
    </main>
  );
}
