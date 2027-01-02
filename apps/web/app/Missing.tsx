import type { ReactNode } from "react";
import { Broken } from "./Characters";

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
    <div className="arrive mx-auto flex w-full max-w-2xl flex-col items-center py-10 text-center sm:py-16">
      <Broken className="w-72 sm:w-96" />
      <h1 className="wide mt-8 text-[2rem] sm:text-5xl">{title}</h1>
      <p className="mt-4 max-w-[46ch] text-lg leading-7 text-balance text-muted-foreground">
        {text}
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>
    </div>
  );
}
