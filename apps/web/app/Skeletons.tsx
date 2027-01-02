import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

/** What a page looks like before it has loaded, in the same places. */
const line = (width: string, height = "h-4") => (
  <Skeleton className={`${height} ${width} max-w-full`} />
);

export function RowsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div
      aria-hidden
      className="divide-y divide-border rounded-panel border border-border bg-card"
    >
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-4 px-5 py-5">
          <Skeleton className="size-4 shrink-0 rounded-full" />
          <div className="flex min-w-0 flex-1 flex-col gap-2.5">
            {line("w-56")}
            {line("w-36", "h-3")}
          </div>
          <Skeleton className="hidden h-3 w-20 sm:block" />
        </div>
      ))}
    </div>
  );
}

export function PotSkeleton() {
  return (
    <div aria-hidden className="pot" data-state="over">
      <div className="flex flex-col gap-3 p-5 pb-7">
        {line("w-48")}
        {line("w-full", "h-12")}
        <div className="mt-1 flex gap-3">
          {line("w-20", "h-10")}
          {line("w-28", "h-10")}
        </div>
      </div>
    </div>
  );
}

function Head() {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-4">
        {line("w-52", "h-9")}
        {line("w-80", "h-4")}
      </div>
      {line("w-32", "h-10")}
    </div>
  );
}

export const SessionSkeleton = () => (
  <div
    aria-hidden
    className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1fr)_20rem]"
  >
    <div className="flex flex-col gap-8">
      <PotSkeleton />
      <Skeleton className="h-64 rounded-panel" />
    </div>
    <Skeleton className="h-80 rounded-panel" />
  </div>
);

export const FieldsSkeleton = () => (
  <div aria-hidden className="mt-8 flex flex-col gap-6">
    {["a", "b", "c"].map((key) => (
      <div key={key} className="flex flex-col gap-2.5">
        {line("w-28")}
        {line("w-full", "h-10")}
      </div>
    ))}
  </div>
);

const bodies = {
  list: (
    <>
      <Head />
      <RowsSkeleton rows={5} />
    </>
  ),
  sessions: (
    <>
      <Head />
      <PotSkeleton />
      <RowsSkeleton rows={5} />
    </>
  ),
  session: (
    <>
      <Head />
      <SessionSkeleton />
    </>
  ),
  form: (
    <>
      <Head />
      <div className="max-w-2xl">
        <FieldsSkeleton />
      </div>
    </>
  ),
  code: (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6 rounded-panel border border-border bg-card p-6 sm:p-10">
      {line("w-48", "h-8")}
      {line("w-full", "h-16")}
      {line("w-full", "h-11")}
    </div>
  ),
} satisfies Record<string, ReactNode>;
export type PageShape = keyof typeof bodies;

/** One announcement, and the shape of the page for those who see it. */
export function PageLoading({ shape = "list" }: { shape?: PageShape }) {
  return (
    <div className="w-full">
      <p role="status" className="sr-only">
        Loading…
      </p>
      <div aria-hidden className="flex flex-col gap-10">
        {bodies[shape]}
      </div>
    </div>
  );
}
