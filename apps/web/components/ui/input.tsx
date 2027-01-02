import * as React from "react";
import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "cn";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-field border border-strong bg-input px-3 text-base text-foreground transition-colors placeholder:text-muted-foreground hover:border-foreground disabled:opacity-60 aria-invalid:border-destructive pointer-coarse:h-11",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
