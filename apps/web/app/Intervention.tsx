"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  MAX_ANSWER_LENGTH,
  MAX_MESSAGE_LENGTH,
  SESSIONS_PATH,
  type AgentQuestion,
  type InterventionDecision,
  type InterventionView,
} from "@matka/protocol";
import { deadline, problem, type Api } from "../lib/api";
import {
  agentNames,
  requestTitle,
  sessionName,
  stateWords,
  timeLeft,
} from "../lib/words";
import { useLive } from "./Live";
import { Button } from "./ui";

const field =
  "w-full rounded-field border border-border bg-input px-3 py-2 text-body leading-5 text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring";
const muted = "text-body leading-5 text-muted-foreground";

/** Counts down by the server's clock, whatever this browser's says. */
function useTimeLeft({ expiresAt, now }: InterventionView) {
  const left = Date.parse(expiresAt) - Date.parse(now);
  const [start, setStart] = useState({ now, at: Date.now() });
  const [time, setTime] = useState(start.at);
  if (start.now !== now) setStart({ now, at: Date.now() });
  useEffect(() => {
    const timer = setInterval(() => {
      setTime(Date.now());
    }, 1_000);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return left - Math.max(0, time - start.at);
}

/**
 * One question of an agent. It shows where the answer goes before it can be
 * given, and afterwards only what the machine confirmed.
 */
export function Intervention({
  item,
  api,
  onChange,
  onHide,
  showSession = true,
}: {
  item: InterventionView;
  api: Api;
  /** Called with the server's version after every answer. */
  onChange: (item: InterventionView) => void;
  onHide?: (() => void) | undefined;
  showSession?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const status = useRef<HTMLParagraphElement>(null);
  const heading = useId();
  const left = useTimeLeft(item);
  const { drafts } = useLive();
  const agent = agentNames[item.agent];
  const open = item.state === "waiting" && left > 0;

  async function send(decision: InterventionDecision) {
    setBusy(true);
    setError("");
    try {
      const { status: result, intervention } =
        await api.interventions.decide.mutate(
          { id: item.id, sessionId: item.sessionId, decision },
          deadline(),
        );
      setNote(
        {
          recorded: "",
          repeated: "",
          already_answered:
            "This was answered before, and only the first answer counts. ",
          expired: "",
          cancelled: "",
          unavailable: "The session can no longer be reached. ",
        }[result],
      );
      drafts.delete(item.id);
      onChange(intervention);
      // The controls are gone, so the focus goes to what replaced them.
      status.current?.focus();
    } catch (cause) {
      // It may have been stored. Sending the same answer again is harmless.
      setError(problem(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <article
      aria-labelledby={heading}
      className="rounded-panel border border-border bg-card p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 id={heading} className="text-body font-medium">
          {requestTitle(item.request)}
        </h3>
        {item.state === "waiting" && (
          <p className={muted + " tabular-nums"}>{timeLeft(left)}</p>
        )}
      </div>
      {showSession && (
        <p className={muted + " break-words"}>
          <Link
            className="rounded-small text-foreground underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring"
            href={`${SESSIONS_PATH}/${item.sessionId}`}
          >
            <span translate="no">{sessionName(item)}</span>
          </Link>{" "}
          on <span translate="no">{item.machine.name}</span>
        </p>
      )}
      <Request item={item} />
      {open && <Controls key={item.id} item={item} busy={busy} send={send} />}
      <p
        ref={status}
        tabIndex={-1}
        role="status"
        className={`text-body leading-5 outline-none ${open ? "sr-only" : "mt-3"}`}
      >
        {note}
        {item.state === "waiting" && !open
          ? stateWords("expired", agent)
          : stateWords(item.state, agent, item.reason)}
      </p>
      <p role="alert" className="text-body leading-5 [&:not(:empty)]:mt-3">
        {error}
      </p>
      {onHide && !open && (
        <Button variant="secondary" className="mt-3" onClick={onHide}>
          Hide
        </Button>
      )}
    </article>
  );
}

function Request({
  item: { request, decision, agent },
}: {
  item: InterventionView;
}) {
  const answered = (text: string) => (
    <p className="mt-2 text-body leading-5 break-words whitespace-pre-wrap">
      <span className="text-muted-foreground">Your answer: </span>
      {text}
    </p>
  );
  if (request.kind === "permission")
    return (
      <>
        {request.detail && (
          <pre
            translate="no"
            // Reachable by keyboard, because long text scrolls.
            tabIndex={0}
            role="region"
            aria-label="What it wants to do"
            className="mt-3 max-h-60 overflow-auto rounded-field border border-border bg-input p-3 text-body leading-5 break-words whitespace-pre-wrap focus-visible:ring-2 focus-visible:ring-ring"
          >
            {request.detail}
          </pre>
        )}
        {request.hidden && (
          <p className={"mt-2 " + muted}>
            Text that looks like a password or key is shown as [hidden].
          </p>
        )}
        {request.subagent && (
          <p className={"mt-2 " + muted}>Requested by a subagent.</p>
        )}
        {!request.allowed.includes("approve") && (
          <p className={"mt-2 " + muted}>
            Matka cannot show all of it, so it can only be approved in{" "}
            {agentNames[agent]}.
          </p>
        )}
        {decision?.kind === "permission" &&
          answered(decision.action === "approve" ? "Approve" : "Deny")}
      </>
    );
  if (request.kind === "question" && decision?.kind === "question")
    return request.questions.map(({ text }, index) => (
      <div key={text} className="mt-3">
        <p className="text-body leading-5 break-words whitespace-pre-wrap">
          {text}
        </p>
        {answered(decision.answers[index] ?? "")}
      </div>
    ));
  if (decision?.kind === "reply") return answered(decision.text);
  return null;
}

type ControlProps = {
  item: InterventionView;
  busy: boolean;
  send: (decision: InterventionDecision) => Promise<void>;
};
function Controls(props: ControlProps) {
  const { request } = props.item;
  if (request.kind === "permission") return <Permission {...props} />;
  if (request.kind === "question")
    return <Questions {...props} questions={request.questions} />;
  return <Message {...props} />;
}

function Permission({ item, busy, send }: ControlProps) {
  const [confirming, setConfirming] = useState(false);
  const approve = useRef<HTMLButtonElement>(null);
  const agent = agentNames[item.agent];
  const allowed =
    item.request.kind === "permission" ? item.request.allowed : [];
  if (confirming)
    return (
      <div role="group" aria-label="Confirm approval" className="mt-3">
        <p className="text-body leading-5 break-words">
          Approve this on <span translate="no">{item.machine.name}</span>?{" "}
          {agent} goes ahead at once, and it cannot be undone here.
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          <Button
            variant="secondary"
            autoFocus
            disabled={busy}
            onClick={() => {
              setConfirming(false);
              requestAnimationFrame(() => approve.current?.focus());
            }}
          >
            Go back
          </Button>
          <Button
            disabled={busy}
            onClick={() => void send({ kind: "permission", action: "approve" })}
          >
            {busy ? "Approving…" : "Approve"}
          </Button>
        </div>
      </div>
    );
  return (
    <div className="mt-3 flex flex-wrap gap-3">
      <Button
        variant="secondary"
        disabled={busy}
        onClick={() => void send({ kind: "permission", action: "deny" })}
      >
        {busy ? "Denying…" : "Deny"}
      </Button>
      {allowed.includes("approve") && (
        <Button
          ref={approve}
          variant="secondary"
          disabled={busy}
          onClick={() => {
            setConfirming(true);
          }}
        >
          Approve…
        </Button>
      )}
    </div>
  );
}

/** Keeps unsent text while this account's page is open, by question. */
function useDraft(id: string, count: number) {
  const { drafts } = useLive();
  const [texts, setTexts] = useState(
    () => drafts.get(id) ?? Array.from({ length: count }, () => ""),
  );
  const update = (index: number, text: string) => {
    const next = texts.map((old, at) => (at === index ? text : old));
    drafts.set(id, next);
    setTexts(next);
  };
  return [texts, update] as const;
}

function Questions({
  item,
  busy,
  send,
  questions,
}: ControlProps & { questions: readonly AgentQuestion[] }) {
  const [texts, update] = useDraft(item.id, questions.length);
  const [missing, setMissing] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={form}
      className="mt-3 flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const empty = texts.findIndex((text) => !text.trim());
        setMissing(empty !== -1);
        if (empty === -1) void send({ kind: "question", answers: texts });
        else form.current?.querySelectorAll("textarea")[empty]?.focus();
      }}
    >
      {questions.map((question, index) => (
        <Question
          key={question.text}
          question={question}
          text={texts[index] ?? ""}
          invalid={missing && !texts[index]?.trim()}
          onChange={(text) => {
            update(index, text);
          }}
        />
      ))}
      <Button type="submit" disabled={busy} className="self-start">
        {busy ? "Sending…" : "Send answer"}
      </Button>
    </form>
  );
}

const separator = ", ";
function Question({
  question: { text: title, options, multiple },
  text,
  invalid,
  onChange,
}: {
  question: AgentQuestion;
  text: string;
  invalid: boolean;
  onChange: (text: string) => void;
}) {
  const id = useId();
  const parts = multiple ? text.split(separator) : [text];
  const choose = (label: string, checked: boolean) => {
    if (!multiple) {
      onChange(label);
      return;
    }
    const chosen = options
      .map((option) => option.label)
      .filter((one) => (one === label ? checked : parts.includes(one)));
    onChange(chosen.join(separator));
  };
  return (
    <fieldset className="min-w-0">
      <legend className="max-w-full text-body leading-5 wrap-anywhere whitespace-pre-wrap">
        {title}
      </legend>
      {options.map(({ label, description }) => (
        <label
          key={label}
          className="mt-2 flex min-h-8 cursor-pointer items-start gap-3 rounded-small has-focus-visible:ring-2 has-focus-visible:ring-ring"
        >
          <input
            type={multiple ? "checkbox" : "radio"}
            name={id}
            className="mt-0.5 size-4 shrink-0 accent-primary"
            checked={parts.includes(label)}
            onChange={(event) => {
              choose(label, event.currentTarget.checked);
            }}
          />
          <span className="min-w-0 text-body leading-5 wrap-anywhere">
            {label}
            {description && (
              <span className="block text-muted-foreground">{description}</span>
            )}
          </span>
        </label>
      ))}
      <label htmlFor={id + "text"} className={"mt-3 block " + muted}>
        {options.length
          ? "Your answer. Choose above or write your own."
          : "Your answer"}
      </label>
      <TextArea
        id={id + "text"}
        value={text}
        max={MAX_ANSWER_LENGTH}
        invalid={invalid}
        error="Write or choose an answer first."
        onChange={onChange}
      />
    </fieldset>
  );
}

function Message({ item, busy, send }: ControlProps) {
  const [[text = ""], update] = useDraft(item.id, 1);
  const [problemText, setProblem] = useState("");
  const area = useRef<HTMLFormElement>(null);
  const id = useId();
  return (
    <form
      ref={area}
      className="mt-3"
      onSubmit={(event) => {
        event.preventDefault();
        const found = !text.trim()
          ? "Write a message first."
          : /^\s*[$/]matka\b/iu.test(text)
            ? "Matka's own commands work only in the session itself."
            : "";
        setProblem(found);
        if (found) area.current?.querySelector("textarea")?.focus();
        else void send({ kind: "reply", text });
      }}
    >
      <label htmlFor={id} className={"block " + muted}>
        Message. {agentNames[item.agent]} starts working on it at once.
      </label>
      <TextArea
        id={id}
        value={text}
        max={MAX_MESSAGE_LENGTH}
        invalid={problemText !== ""}
        error={problemText}
        onChange={(value) => {
          update(0, value);
        }}
      />
      <Button type="submit" disabled={busy} className="mt-3">
        {busy ? "Sending…" : "Send message"}
      </Button>
    </form>
  );
}

function TextArea({
  id,
  value,
  max,
  invalid,
  error,
  onChange,
}: {
  id: string;
  value: string;
  max: number;
  invalid: boolean;
  error: string;
  onChange: (value: string) => void;
}): ReactNode {
  return (
    <>
      <textarea
        id={id}
        name={id}
        rows={3}
        autoComplete="off"
        className={field + " mt-1 block resize-y"}
        value={value}
        maxLength={max}
        aria-invalid={invalid}
        aria-describedby={id + "error"}
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
      />
      <p id={id + "error"} className="text-body leading-5 [&:not(:empty)]:mt-1">
        {invalid ? error : ""}
      </p>
    </>
  );
}

/**
 * Open questions, and those answered here, until they are hidden. An answered
 * one would otherwise vanish before the person sees what became of it.
 */
export function useAnswered() {
  const [answered, setAnswered] = useState<InterventionView[]>([]);
  return {
    answered,
    keep: (item: InterventionView) => {
      setAnswered((old) =>
        old.some(({ id }) => id === item.id)
          ? old.map((one) => (one.id === item.id ? item : one))
          : [...old, item],
      );
    },
    hide: (id: string) => {
      setAnswered((old) => old.filter((one) => one.id !== id));
    },
  };
}
