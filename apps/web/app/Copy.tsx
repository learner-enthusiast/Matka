"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";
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
      {state === "copied" ? (
        <CheckIcon data-icon="inline-start" />
      ) : (
        <CopyIcon data-icon="inline-start" />
      )}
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
    <ul className="overflow-hidden rounded-lg border border-border bg-black font-mono text-sm text-foreground">
      {text
        .trim()
        .split("\n")
        .map(split)
        .map(([command = "", note], index) => (
          <li
            key={index}
            className="flex items-center gap-3 py-1 pr-1.5 pl-4 not-last:border-b not-last:border-border"
          >
            <code className="no-scrollbar min-w-0 flex-1 overflow-x-auto whitespace-pre">
              {command}
              {note && (
                <span className="ml-4 hidden text-muted-foreground sm:inline">
                  {note}
                </span>
              )}
            </code>
            <Copy text={command} name={`Copy ${command}`} />
          </li>
        ))}
    </ul>
  );
}

/** A prompt for a coding agent. */
export function Prompt({ text }: { text: string }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex items-center justify-between gap-3 border-b border-border py-1.5 pr-1.5 pl-4">
        <p className="text-sm text-muted-foreground">
          Paste this into Claude Code, Codex or another agent
        </p>
        <Copy text={text} label="Copy prompt" variant="default" />
      </div>
      <p className="max-h-80 overflow-y-auto p-4 text-sm leading-6 text-foreground whitespace-pre-wrap">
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

/** The same task for an agent and by hand. */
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
      <TabsList className="h-10!">
        <TabsTrigger value="agent" className="px-4">
          Ask your agent
        </TabsTrigger>
        <TabsTrigger value="hand" className="px-4">
          By hand
        </TabsTrigger>
      </TabsList>
      <TabsContent value="agent">
        <Prompt text={prompt} />
      </TabsContent>
      <TabsContent value="hand">
        <Commands text={commands} />
      </TabsContent>
    </Tabs>
  );
}
