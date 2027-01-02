import type { ReactNode } from "react";
import { cn } from "cn";
import { Filling } from "./Characters";

/** What stands where something is being read. It says what that is. */
export function Loading({
  page = false,
  quiet = false,
  children = "Loading…",
}: {
  /** It stands for the whole page. */
  page?: boolean;
  /** The words are announced elsewhere. */
  quiet?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "soon flex w-full flex-col items-center justify-center px-4 py-10 text-center",
        page && "min-h-[62vh]",
      )}
    >
      <Filling className="w-full max-w-88" />
      <p
        role={quiet ? undefined : "status"}
        aria-hidden={quiet || undefined}
        className="mt-5 text-lg leading-7 font-semibold text-muted-foreground"
      >
        {children}
      </p>
    </div>
  );
}
