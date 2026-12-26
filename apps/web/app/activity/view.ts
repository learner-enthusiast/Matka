export type View = { show: "questions" | "events"; machine: string };

/**
 * The view lives in the address, so it can be linked and reloaded. The server
 * reads it, because after a click on a link the browser's address changes only
 * once the page is there.
 */
export function readView({
  show,
  machine,
}: Record<string, string | string[] | undefined>): View {
  return {
    show: show === "events" ? "events" : "questions",
    machine:
      typeof machine === "string" && /^[0-9a-f-]{36}$/u.test(machine)
        ? machine
        : "",
  };
}
