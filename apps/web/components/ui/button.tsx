import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const look = cva(
  "group/button inline-flex shrink-0 items-center justify-center cursor-pointer rounded-control border border-transparent bg-clip-padding text-base leading-none font-semibold whitespace-nowrap transition-[color,background-color,border-color,scale] duration-150 select-none active:not-aria-[haspopup]:scale-[0.96] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-pressed",
        outline:
          "border-strong text-foreground hover:bg-hover aria-expanded:bg-hover",
        secondary: "bg-secondary text-secondary-foreground hover:bg-border",
        ghost: "text-foreground hover:bg-hover aria-expanded:bg-hover",
        destructive:
          "border-destructive text-destructive hover:bg-destructive hover:text-background",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "min-h-10 gap-2 px-4 pointer-coarse:min-h-11",
        sm: "min-h-8 gap-1.5 px-3 text-sm pointer-coarse:min-h-10",
        lg: "min-h-12 gap-2 px-6 text-lg",
        icon: "size-10 pointer-coarse:size-11",
        "icon-sm": "size-8 pointer-coarse:size-10",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

/** Also for links that look like a button. Later classes win over earlier. */
const buttonVariants = (
  options?: VariantProps<typeof look> & { className?: string | undefined },
) => cn(look(options));

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof look>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(look({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
