import type { ComponentProps, ReactNode } from "react";

const styles = {
  primary:
    "bg-primary text-primary-foreground enabled:hover:bg-primary-hover enabled:active:bg-primary-pressed",
  secondary: "border border-border text-foreground enabled:hover:bg-hover",
};
export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof styles }) {
  return (
    <button
      type="button"
      className={`min-h-10 cursor-pointer rounded-control px-4 py-2 text-body font-medium transition-colors duration-(--duration-controls) focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-wait disabled:bg-input disabled:text-foreground motion-reduce:transition-none forced-colors:border ${styles[variant]} ${className}`}
      {...props}
    />
  );
}

export function Panel({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <section className="w-full max-w-panel rounded-panel border border-border bg-card p-6 shadow-panel sm:p-8">
      <h1 className="text-heading leading-6 font-semibold tracking-tight">
        {title}
      </h1>
      {children}
    </section>
  );
}

const systems: Record<string, string> = {
  Darwin: "macOS",
  Windows_NT: "Windows",
};
export const osName = (os: string) => systems[os] ?? os;
