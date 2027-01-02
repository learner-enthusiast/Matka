"use client";
import { toast } from "@/components/ui/toast";

/*
 * Notices over the page. They repeat what the page says next to the control, for
 * those who have scrolled away from it. Nothing is said only here.
 */

/** A change that the server did not make. Returns the text for the page. */
export function failed(title: string, text: string): string {
  toast.add({
    ...{ id: "failed", type: "error", title, description: text },
    timeout: 10_000,
  });
  return text;
}

export function done(title: string) {
  toast.add({ id: "done", type: "success", title, timeout: 4_000 });
}

// Several parts of a page read by themselves. One notice stands for all.
const failing = new Map<object, () => Promise<void>>();

/** Reading failed. It stays until reading works again. */
export function lost(part: object, text: string, retry: () => Promise<void>) {
  failing.set(part, retry);
  toast.add({
    ...{ id: "reading", type: "error", timeout: 0 },
    ...{ title: "This page is not up to date", description: text },
    actionProps: {
      children: "Try again",
      onClick: () => {
        for (const again of failing.values()) void again();
      },
    },
  });
}

/** This part was read, or left the page. */
export function found(part: object, left = false) {
  if (!failing.delete(part) || failing.size) return;
  toast.close("reading");
  if (!left) done("The server answers again");
}
