"use client";
import {
  useEffect,
  useId,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import {
  CircleCheckIcon,
  CircleDashedIcon,
  CircleDotIcon,
  CircleXIcon,
  LoaderCircleIcon,
  MoonIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { cn } from "cn";
import { label, muted } from "./look";

import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";

const variants = {
  primary: "default",
  secondary: "outline",
  quiet: "ghost",
  danger: "destructive",
} as const;
export function Button({
  variant = "primary",
  size = "default",
  pending = false,
  disabled,
  className,
  children,
  ...props
}: ComponentProps<"button"> & {
  variant?: keyof typeof variants;
  size?: "default" | "sm" | "lg";
  /** What it does is under way. It cannot be pressed until that is over. */
  pending?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled === true || pending}
      aria-busy={pending || undefined}
      className={cn(
        buttonVariants({ variant: variants[variant], size }),
        className,
      )}
      {...props}
    >
      {pending && (
        <LoaderCircleIcon
          aria-hidden
          data-icon="inline-start"
          className="animate-spin"
        />
      )}
      {children}
    </button>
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
    <section className="mx-auto w-full max-w-lg rounded-panel border border-border bg-card p-6 sm:p-10">
      <h1 className="wide text-title">{title}</h1>
      {children}
    </section>
  );
}

/** The top of a signed-in page. `side` is what you can do there. */
export function PageHead({
  title,
  lead,
  side,
}: {
  title: ReactNode;
  lead?: ReactNode;
  side?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0 flex-1 basis-72">
        <h1 className="wide text-title break-words sm:text-[2.5rem]">
          {title}
        </h1>
        {lead && (
          <p className="mt-3 max-w-[65ch] text-body leading-6 text-muted-foreground">
            {lead}
          </p>
        )}
      </div>
      {side && <div className="flex flex-wrap items-center gap-3">{side}</div>}
    </div>
  );
}

export type Tone = "ask" | "work" | "reply" | "rest" | "fail" | "unknown";
const tones = {
  ask: [CircleDotIcon, "text-ask"],
  work: [LoaderCircleIcon, "text-work"],
  reply: [CircleCheckIcon, "text-reply"],
  rest: [MoonIcon, "text-rest"],
  fail: [CircleXIcon, "text-fail"],
  unknown: [CircleDashedIcon, "text-rest"],
} as const;
/** A state. It has a word and a shape of its own, never only a color. */
export function State({
  tone,
  className,
  children,
}: {
  tone: Tone;
  className?: string;
  children: ReactNode;
}) {
  const [Icon, color] = tones[tone];
  return (
    <span className={cn("inline-flex gap-2", className)}>
      <Icon
        aria-hidden
        className={cn(
          "mt-1 size-4 shrink-0",
          color,
          tone === "work" && "animate-[spin_2.4s_linear_infinite]",
        )}
      />
      <span className={cn("min-w-0", color)}>{children}</span>
    </span>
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
  const [trying, setTrying] = useState(false);
  return (
    <div
      className={
        text
          ? "mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-control border border-l-4 border-border border-l-fail bg-card px-4 py-3"
          : undefined
      }
    >
      {text && (
        <TriangleAlertIcon aria-hidden className="size-5 shrink-0 text-fail" />
      )}
      <p role="alert" className="min-w-0 flex-1 basis-52 text-body leading-6">
        {text} {text && children}
      </p>
      {text && (
        <Button
          variant="secondary"
          size="sm"
          pending={trying}
          onClick={() => {
            setTrying(true);
            void retry().finally(() => {
              setTrying(false);
            });
          }}
        >
          Try again
        </Button>
      )}
    </div>
  );
}

export function Select({
  label: name,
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
      <label htmlFor={id} className={label}>
        {name}
      </label>
      <NativeSelect
        id={id}
        name={name.toLowerCase()}
        className="mt-1.5"
        value={value}
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
      >
        {options.map(([key, text]) => (
          <NativeSelectOption key={key} value={key}>
            {text}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

/** One line of text that names something, so nothing corrects or completes it. */
export function TextField({
  label: name,
  value,
  max,
  error = "",
  help: hint,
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
      <label htmlFor={id} className={label}>
        {name}
      </label>
      <Input
        id={id}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={max}
        aria-invalid={error !== ""}
        aria-describedby={id + "help"}
        className="mt-1.5"
        value={value}
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
      />
      <p id={id + "help"} className={"mt-1.5 " + muted}>
        {error && <strong className="text-fail">{error} </strong>}
        {hint}
      </p>
    </div>
  );
}

/** Loads what is older. It waits until there is more on the page than before. */
export function More({
  shown,
  failed,
  onClick,
  children,
}: {
  /** How much there is now. */
  shown: number;
  failed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const [from, setFrom] = useState(-1);
  return (
    <Button
      variant="secondary"
      className="mt-4"
      pending={from === shown && !failed}
      onClick={() => {
        setFrom(shown);
        onClick();
      }}
    >
      {children}
    </Button>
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
