import { cn } from "cn";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("animate-beat rounded-control bg-border/60", className)}
      {...props}
    />
  );
}

export { Skeleton };
