"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileTextIcon, HashIcon, SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";
import { excerpt, find } from "./find";
import type { Entry } from "./sections";

/** Search through the docs, also with Ctrl+K, ⌘K or "/". */
export function Search() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const [entries, setEntries] = useState<readonly Entry[]>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    function press(event: KeyboardEvent) {
      const typing =
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable ||
          /^(?:INPUT|TEXTAREA|SELECT)$/u.test(event.target.tagName));
      const wanted =
        (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) ||
        (event.key === "/" && !typing);
      if (!wanted) return;
      event.preventDefault();
      setOpen(true);
    }
    document.addEventListener("keydown", press);
    return () => {
      document.removeEventListener("keydown", press);
    };
  }, []);

  // Loaded with the first search, so that no page has to carry it.
  useEffect(() => {
    if (!open || entries) return;
    let wanted = true;
    import("./sections").then(
      ({ searchIndex }) => {
        if (!wanted) return;
        setEntries(searchIndex());
        setFailed(false);
      },
      () => {
        if (wanted) setFailed(true);
      },
    );
    return () => {
      wanted = false;
    };
  }, [open, entries]);

  const results = find(entries ?? [], query);
  // Enter opens the best result, unless the arrow keys chose another.
  const values = results.map(({ href }) => href);
  const value = values.includes(selected) ? selected : (values[0] ?? "");
  return (
    <>
      <Button
        variant="outline"
        aria-label="Search docs"
        className="w-10 px-0 text-muted-foreground max-xl:border-transparent pointer-coarse:w-11 xl:w-44 xl:justify-start xl:px-3"
        onClick={() => {
          setOpen(true);
        }}
      >
        <SearchIcon data-icon="inline-start" />
        <span className="hidden flex-1 text-left font-medium xl:inline">
          Search docs
        </span>
        <Kbd aria-hidden className="hidden xl:inline-flex">
          /
        </Kbd>
      </Button>
      <CommandDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setQuery("");
        }}
        title="Search the docs"
        description="Type to search all guides and commands"
        className="sm:max-w-2xl"
      >
        <Command shouldFilter={false} value={value} onValueChange={setSelected}>
          <CommandInput
            placeholder="Search guides and commands…"
            value={query}
            onValueChange={(text) => {
              setQuery(text);
              setSelected("");
            }}
          />
          <CommandList className="max-h-[min(24rem,60dvh)]">
            <CommandEmpty>
              {failed
                ? "The search could not be loaded. Check your connection and open it again."
                : entries
                  ? `Nothing found for “${query}”. Try one word, such as “share”.`
                  : "Loading…"}
            </CommandEmpty>
            {results.length > 0 && (
              <CommandGroup heading={query ? "Results" : "All guides"}>
                {results.map((entry) => (
                  <CommandItem
                    key={entry.href}
                    value={entry.href}
                    className="items-start py-2.5"
                    onSelect={() => {
                      setOpen(false);
                      setQuery("");
                      router.push(entry.href);
                    }}
                  >
                    {entry.heading ? (
                      <HashIcon className="mt-0.5" />
                    ) : (
                      <FileTextIcon className="mt-0.5" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">
                        {entry.heading || entry.page}
                        {entry.heading && (
                          <span className="font-normal text-muted-foreground">
                            {" "}
                            in {entry.page}
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-muted-foreground">
                        {excerpt(entry, query)}
                      </span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
