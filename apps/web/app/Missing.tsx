import type { ReactNode } from "react";
import { BrokenPot } from "./BrokenPot";

/** Something that is not there, and where to go instead. */
export function Missing({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center py-10 text-center sm:py-16">
      <BrokenPot className="w-60 sm:w-72" />
      <h1 className="wide mt-8 text-[2rem] sm:text-5xl">{title}</h1>
      <p className="mt-4 max-w-[46ch] text-lg leading-7 text-balance text-muted-foreground">
        {text}
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>
    </div>
  );
}
