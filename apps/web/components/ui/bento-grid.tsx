import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const BentoGrid = ({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) => {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 md:auto-rows-[22rem] md:grid-cols-3",
        className,
      )}
    >
      {children}
    </div>
  );
};

export const BentoGridItem = ({
  className,
  title,
  description,
  header,
  icon,
}: {
  className?: string | undefined;
  title?: ReactNode;
  description?: ReactNode;
  header?: ReactNode;
  icon?: ReactNode;
}) => {
  return (
    <div
      className={cn(
        "row-span-1 flex flex-col justify-between gap-6 overflow-hidden rounded-xl border border-border bg-card p-6",
        className,
      )}
    >
      {header}
      <div>
        {icon}
        <h3 className="font-display text-xl font-semibold tracking-tight">
          {title}
        </h3>
        <div className="mt-1.5 text-base leading-6 text-muted-foreground">
          {description}
        </div>
      </div>
    </div>
  );
};
