"use client";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { SessionSummary } from "@matka/protocol";
import { type Api, deadline, problem, sessionName } from "@matka/client";
import { Output, type OutputLine } from "@matka/client/terminal";
import { useLive } from "../../Live";
import { Input } from "@/components/ui/input";
import { done, failed } from "../../notify";
import { label, muted } from "../../look";
import { Button, Select } from "../../ui";

/** What a managed run printed, for reading only. Nothing here reaches it. */
export function Terminal({
  api,
  session,
}: {
  api: Api;
  session: SessionSummary;
}) {
  const { id } = session;
  const { connection } = useLive();
  const [output, setOutput] = useState<Output>();
  const [, redraw] = useState(0);
  const [paused, setPaused] = useState(false);
  const [gone, setGone] = useState(false);
  const [chosen, setChosen] = useState("");
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const cursor = useRef<string>(undefined);

  useEffect(() => {
    let closed = false;
    const made = new Output(() => {
      if (!closed) redraw((frame) => frame + 1);
    });
    cursor.current = undefined;
    setOutput(made);
    return () => {
      closed = true;
      made.dispose();
    };
  }, [id]);
  // Pausing stops the sending. Going on starts where it stopped.
  useEffect(() => {
    if (!connection || !output || paused) return;
    return connection.watch(
      id,
      {
        onPage: (page) => {
          cursor.current = page.cursor;
          void output.add(page);
        },
        onEnd: () => {
          setGone(true);
        },
      },
      cursor.current,
    );
  }, [connection, output, paused, id]);

  const run = async (step: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await step();
    } catch (cause) {
      setError(failed("The server did not do that", problem(cause)));
    } finally {
      setBusy(false);
    }
  };
  if (!output?.known || gone) return null;
  const streams = output.streams();
  const stream = streams.find((one) => one.id === chosen) ?? streams.at(-1);
  const wanted = filter.trim().toLowerCase();
  const lines = (stream?.lines ?? []).filter(
    ({ text }) => !wanted || text.toLowerCase().includes(wanted),
  );
  const { first } = output;
  const allow = async () => {
    const { retentionDays } = await api.sessions.logSettings.query(
      undefined,
      deadline(),
    );
    await api.sessions.setLogSettings.mutate(
      { terminalOutput: true, retentionDays },
      deadline(),
    );
    output.collecting = true;
  };
  return (
    <section aria-labelledby="terminal" className="mt-12">
      <h2 id="terminal" className="text-heading leading-7 font-bold">
        Terminal
      </h2>
      {!stream ? (
        <NoOutput
          collecting={output.collecting}
          busy={busy}
          allow={() => void run(allow)}
        />
      ) : (
        <>
          <p className={"mt-1 " + muted}>
            A cleaned copy for reading. Secrets are hidden as far as Matka
            recognizes them.
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className={"min-w-40 grow " + label}>
              Show only lines with
              <Input
                type="search"
                autoComplete="off"
                spellCheck={false}
                maxLength={100}
                className="mt-1.5 font-normal"
                value={filter}
                onChange={(event) => {
                  setFilter(event.currentTarget.value);
                }}
              />
            </label>
            {streams.length > 1 && (
              <Select
                label="Start"
                value={stream.id}
                onChange={setChosen}
                options={streams.map(
                  ({ id, generation }) =>
                    [id, `Start ${String(generation)}`] as const,
                )}
              />
            )}
            <Button
              variant="secondary"
              onClick={() => {
                setPaused(!paused);
              }}
            >
              {paused ? "Follow" : "Pause"}
            </Button>
          </div>
          <Screen
            name={`Output of ${sessionName(session)}`}
            lines={lines}
            follow={!paused}
          />
          <p role="status" className={"mt-2 " + muted}>
            {[
              paused
                ? "Paused. New output is not shown."
                : stream.ended
                  ? "The program ended."
                  : "Following.",
              wanted && `${String(lines.length)} matching lines.`,
              !output.collecting &&
                "Your account does not accept new output now.",
            ]
              .filter(Boolean)
              .join(" ")}
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            {first && (
              <Button
                variant="secondary"
                pending={busy}
                onClick={() =>
                  void run(async () => {
                    await output.prepend(
                      await api.sessions.terminal.query(
                        { sessionId: id, before: first, limit: 8 },
                        deadline(),
                      ),
                    );
                  })
                }
              >
                Show earlier output
              </Button>
            )}
            {confirming ? (
              <div role="group" aria-label="Confirm deleting the output">
                <p className="text-body leading-6">
                  Delete what is stored of this session&apos;s output for good?
                </p>
                <div className="mt-3 flex gap-3">
                  <Button
                    variant="secondary"
                    autoFocus
                    onClick={() => {
                      setConfirming(false);
                    }}
                  >
                    Keep it
                  </Button>
                  <Button
                    variant="danger"
                    pending={busy}
                    onClick={() =>
                      void run(async () => {
                        await api.sessions.removeTerminal.mutate(
                          { sessionId: id },
                          deadline(),
                        );
                        setConfirming(false);
                        done("The stored output is deleted");
                      })
                    }
                  >
                    Delete output
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                variant="secondary"
                onClick={() => {
                  setConfirming(true);
                }}
              >
                Delete…
              </Button>
            )}
          </div>
        </>
      )}
      <p
        role="alert"
        className="text-body leading-6 font-medium text-fail [&:not(:empty)]:mt-3"
      >
        {error}
      </p>
    </section>
  );
}

function NoOutput({
  collecting,
  busy,
  allow,
}: {
  collecting: boolean;
  busy: boolean;
  allow: () => void;
}) {
  if (!collecting)
    return (
      <>
        <p className={"mt-1 " + muted}>
          Your account does not accept terminal output. If you allow it, runs
          that you choose on the machine can send a cleaned copy, which may
          still contain secrets that Matka did not recognize.
        </p>
        <Button
          variant="secondary"
          className="mt-3"
          pending={busy}
          onClick={allow}
        >
          Allow terminal output
        </Button>
      </>
    );
  return (
    <p className={"mt-1 " + muted}>
      Nothing was sent yet. In your own terminal on that machine, run{" "}
      <code translate="no">matka-cli logs &lt;run&gt; keep</code> and then{" "}
      <code translate="no">matka-cli logs &lt;run&gt; upload</code>.{" "}
      <code translate="no">matka-cli sessions</code> shows the run of each
      session. A session without one was not started by Matka and has no output
      to send.
    </p>
  );
}

const Line = memo(function Line({ line }: { line: OutputLine }) {
  return (
    <div className="min-h-[1lh]">
      {line.spans.map((span, index) => (
        <span
          key={index}
          className={[
            span.bold && "font-bold",
            span.dim && "opacity-75",
            span.italic && "italic",
            span.underline && "underline",
          ]
            .filter(Boolean)
            .join(" ")}
          style={{ color: span.color, backgroundColor: span.background }}
        >
          {span.text}
        </span>
      ))}
    </div>
  );
});

/** Stays at the end while the person is there, and nowhere else. */
function Screen({
  name,
  lines,
  follow,
}: {
  name: string;
  lines: readonly OutputLine[];
  follow: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  const onScroll = useCallback(() => {
    const element = box.current;
    if (element)
      atEnd.current =
        element.scrollHeight - element.scrollTop - element.clientHeight < 40;
  }, []);
  useLayoutEffect(() => {
    const element = box.current;
    if (element && follow && atEnd.current)
      element.scrollTop = element.scrollHeight;
  }, [lines, follow]);
  return (
    <div
      ref={box}
      onScroll={onScroll}
      // Reachable by keyboard for scrolling. Not announced line by line.
      tabIndex={0}
      role="region"
      aria-label={name}
      translate="no"
      className="mt-3 h-[28rem] max-h-[70dvh] overflow-auto rounded-panel border border-border bg-well p-4 font-mono text-[0.875rem] leading-6 whitespace-pre"
    >
      {lines.map((line) => (
        <Line key={line.key} line={line} />
      ))}
    </div>
  );
}
