"use client";
import {
  useEffect,
  useId,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";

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

/** A failure next to what it affects, and a way to try again. */
export function Problem({
  text,
  retry,
  children,
}: {
  text: string;
  retry: () => Promise<void>;
  /** What is still shown despite the failure. */
  children?: ReactNode;
}) {
  return (
    <div className={text ? "mt-3" : undefined}>
      <p role="alert" className="text-body leading-5">
        {text} {text && children}
      </p>
      {text && (
        <Button
          variant="secondary"
          className="mt-3"
          onClick={() => void retry()}
        >
          Try again
        </Button>
      )}
    </div>
  );
}

export function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-body text-muted-foreground">
        {label}
      </label>
      <select
        id={id}
        name={label.toLowerCase()}
        className="mt-1 block min-h-10 w-full rounded-field border border-border bg-input px-3 text-body text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        value={value}
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
      >
        {options.map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
    </div>
  );
}

/** One line of text that names something, so nothing corrects or completes it. */
export function TextField({
  label,
  value,
  max,
  error = "",
  help,
  onChange,
}: {
  label: string;
  value: string;
  max: number;
  error?: string;
  help: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-body text-muted-foreground">
        {label}
      </label>
      <input
        id={id}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={max}
        aria-invalid={error !== ""}
        aria-describedby={id + "help"}
        className="mt-1 block min-h-10 w-full rounded-field border border-border bg-input px-3 text-body text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        value={value}
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
      />
      <p
        id={id + "help"}
        className="mt-1 text-body leading-5 text-muted-foreground"
      >
        {error && <strong className="text-foreground">{error} </strong>}
        {help}
      </p>
    </div>
  );
}

/** Lets relative times move on without reading anything again. */
export function useNow(intervalMs = 10_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, intervalMs);
    return () => {
      clearInterval(timer);
    };
  }, [intervalMs]);
  return now;
}
