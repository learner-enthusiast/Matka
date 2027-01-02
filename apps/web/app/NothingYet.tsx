import type { ReactNode } from "react";
import { Sleeping } from "./Characters";

/** A list without anything in it, and what would fill it. */
export const NothingYet = ({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) => (
  <div className="mt-6 flex flex-col items-center rounded-panel border border-dashed border-strong px-5 py-12 text-center sm:px-10">
    <Sleeping className="w-52" />
    {title && <p className="mt-4 text-heading leading-7 font-bold">{title}</p>}
    <div className="mt-3 w-full max-w-[56ch] text-body leading-6 text-muted-foreground">
      {children}
    </div>
  </div>
);
