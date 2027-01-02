"use client";
import { useCallback, useState } from "react";
import {
  exactly,
  deadline,
  messageStateText,
  refusal,
  type Api,
} from "@matka/client";
import { useResource } from "../../Live";
import { Button, Problem } from "../../ui";

const muted = "text-body leading-5 text-muted-foreground";

/** What connected agents left for this session, and whether they may. */
export function Messages({
  api,
  id,
  open,
  quiet,
}: {
  api: Api;
  id: string;
  /** Ended sessions keep their messages and take no more. */
  open: boolean;
  quiet: boolean;
}) {
  const { data, error, refresh } = useResource(
    useCallback(
      async (options: { signal: AbortSignal }) => {
        const [{ enabled }, { items }] = await Promise.all([
          api.messages.consent.query({ sessionId: id }, options),
          api.messages.list.query({ sessionId: id, limit: 50 }, options),
        ]);
        return { enabled, items };
      },
      [api, id],
    ),
    (signal) => signal.type === "session" && signal.sessionId === id,
  );
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  async function allow(enabled: boolean) {
    setBusy(true);
    setFailure("");
    try {
      await api.messages.setConsent.mutate(
        { sessionId: id, enabled },
        deadline(),
      );
    } catch (cause) {
      setFailure(refusal(cause));
    } finally {
      await refresh();
      setBusy(false);
    }
  }
  if (!open && !data?.items.length) return null;
  const enabled = data?.enabled === true;
  return (
    <section aria-labelledby="messages" className="mt-8">
      <h2 id="messages" className="text-body font-semibold">
        Messages from connected agents
      </h2>
      {!quiet && <Problem text={error} retry={refresh} />}
      {open && data && (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <p role="status" className={"min-w-0 flex-1 basis-60 " + muted}>
            {enabled
              ? "Allowed for this session. A message waits here until someone fetches it. It never interrupts the agent."
              : "Not allowed for this session."}
          </p>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void allow(!enabled)}
          >
            {enabled ? "Stop messages" : "Allow messages"}
          </Button>
        </div>
      )}
      {open && enabled && (
        <p className={"mt-1 " + muted}>
          To read them, run <code translate="no">matka-cli messages</code> with
          this session’s ID on its machine.
        </p>
      )}
      <p role="alert" className="text-body leading-5 [&:not(:empty)]:mt-3">
        {failure}
      </p>
      {data && data.items.length > 0 && (
        <ul className="mt-3 divide-y divide-border rounded-panel border border-border bg-card">
          {data.items.map((message) => (
            <li key={message.id} className="px-4 py-3 text-body leading-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <h3 className="min-w-0 font-medium break-words" translate="no">
                  {message.from.name}
                </h3>
                <time
                  dateTime={message.createdAt}
                  className="text-muted-foreground tabular-nums"
                >
                  {exactly(message.createdAt)}
                </time>
              </div>
              <p className="mt-1 break-words whitespace-pre-wrap">
                {message.text}
              </p>
              <p className="mt-1 text-muted-foreground">
                {messageStateText(message)}.
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
