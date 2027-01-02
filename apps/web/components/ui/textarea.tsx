import * as React from "react";
import { cn } from "cn";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "field-sizing-content block max-h-96 min-h-24 w-full min-w-0 rounded-field border border-strong bg-input px-3 py-2.5 text-base leading-6 text-foreground transition-colors placeholder:text-muted-foreground hover:border-foreground disabled:opacity-60 aria-invalid:border-destructive",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
