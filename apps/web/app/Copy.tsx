"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { CheckIcon, CopyIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type Look = Pick<React.ComponentProps<typeof Button>, "variant" | "size">;

/** Copies a text and says so. Without a label it is an icon. */
export function Copy({
  text,
  label,
  name = "Copy",
  className,
  variant = "ghost",
  size = label ? "default" : "icon",
}: Look & { text: string; label?: string; name?: string; className?: string }) {
  const [state, setState] = useState<"ready" | "copied" | "failed">("ready");
  useEffect(() => {
    if (state === "ready") return;
    const timer = setTimeout(() => {
      setState("ready");
    }, 2000);
    return () => {
      clearTimeout(timer);
    };
  }, [state]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  }
  const Icon =
    state === "copied" ? CheckIcon : state === "failed" ? XIcon : CopyIcon;
  const said = { ready: "", copied: "Copied", failed: "Could not copy" }[state];
  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      aria-label={label ? undefined : name}
      title={label ? undefined : said || name}
      onClick={() => void copy()}
    >
      <Icon
        key={state}
        aria-hidden
        data-icon="inline-start"
        className={
          state === "ready"
            ? undefined
            : `animate-in zoom-in-50 duration-150 ${label ? "" : state === "copied" ? "text-reply" : "text-fail"}`
        }
      />
      {label && (said || label)}
      <span role="status" className="sr-only">
        {said}
      </span>
    </Button>
  );
}

const split = (line: string) => {
  const at = line.search(/\s+# /u);
  return at < 0 ? [line, ""] : [line.slice(0, at), line.slice(at).trim()];
};

/**
 * Commands, each with its own copy button. Notes behind a command are not
 * copied, because zsh would take them as arguments.
 */
export function Commands({ text }: { text: string }) {
  return (
    <ul className="overflow-hidden rounded-control border border-border bg-well font-mono text-[0.9375rem] text-foreground">
      {text
        .trim()
        .split("\n")
        .map(split)
        .map(([command = "", note], index) => (
          <li
            key={index}
            className="flex items-center gap-2 py-1 pr-1 pl-4 not-last:border-b not-last:border-border"
          >
            <div className="min-w-0 flex-1 py-1.5">
              {note && (
                <p className="font-sans text-sm leading-5 text-muted-foreground">
                  {note}
                </p>
              )}
              <code className="block leading-6 break-words whitespace-pre-wrap">
                {command}
              </code>
            </div>
            <Copy text={command} name={`Copy ${command}`} />
          </li>
        ))}
    </ul>
  );
}

/** A prompt for a coding agent. */
export function Prompt({ text }: { text: string }) {
  return (
    <div className="overflow-hidden rounded-panel border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-3 pr-3 pl-5">
        <p className="leading-6 text-muted-foreground">
          Paste this into Claude Code, Codex or another agent
        </p>
        <Copy text={text} label="Copy prompt" variant="default" />
      </div>
      <p
        tabIndex={0}
        role="region"
        aria-label="The prompt"
        className="max-h-96 overflow-y-auto p-5 leading-7 whitespace-pre-wrap -outline-offset-2"
      >
        {text}
      </p>
    </div>
  );
}

// One choice for all guides, kept for the next visit.
const KEY = "matka-guide";
const listeners = new Set<() => void>();
let chosen: string | undefined;
function read() {
  try {
    chosen ??= localStorage.getItem(KEY) ?? "agent";
  } catch {
    chosen ??= "agent";
  }
  return chosen;
}
function choose(value: string) {
  chosen = value;
  try {
    localStorage.setItem(KEY, value);
  } catch {
    // The choice then lasts as long as the page.
  }
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The same task for an agent and by hand. Both stay in the page. */
export function TwoWays({
  prompt,
  commands,
}: {
  prompt: string;
  commands: string;
}) {
  const way = useSyncExternalStore(subscribe, read, () => "agent");
  return (
    <Tabs value={way} onValueChange={(value) => choose(String(value))}>
      <TabsList>
        <TabsTrigger value="agent">Ask your agent</TabsTrigger>
        <TabsTrigger value="hand">By hand</TabsTrigger>
      </TabsList>
      <TabsContent value="agent" keepMounted>
        <Prompt text={prompt} />
      </TabsContent>
      <TabsContent value="hand" keepMounted>
        <Commands text={commands} />
      </TabsContent>
    </Tabs>
  );
}
