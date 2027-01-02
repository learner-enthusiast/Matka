import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "cn";
import { textLink } from "../look";
import { State } from "../ui";

const sessions = [
  [
    "Claude Code",
    "laptop",
    "Asked for permission: a command",
    "ask",
    "Waiting for you",
  ],
  ["Codex", "workstation", "Started a file change", "work", "Working"],
  ["Copilot CLI", "laptop", "Finished its turn", "rest", "Idle"],
  ["Gemini CLI", "workstation", "Session ended", "unknown", "Ended"],
] as const;

function Feature({
  title,
  text,
  href,
  more,
  className,
  children,
}: {
  title: string;
  text: string;
  href: string;
  more: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <article className={cn("flex min-w-0 flex-col", className)}>
      <div aria-hidden="true" className="flex flex-1 flex-col justify-end">
        {children}
      </div>
      <h3 className="wide mt-8 text-2xl sm:text-[1.75rem]">{title}</h3>
      <p className="mt-3 max-w-[56ch] text-lg leading-7 text-muted-foreground">
        {text}
      </p>
      <p className="mt-4">
        <Link href={href} className={textLink}>
          {more}
        </Link>
      </p>
    </article>
  );
}

const bubble = "w-fit max-w-[88%] px-4 py-2.5 text-body leading-6";

/** What Matka does. Each picture looks like the part of Matka it shows. */
export function Features() {
  return (
    <div className="mt-14 grid gap-x-12 gap-y-20 sm:mt-20 lg:grid-cols-12">
      <Feature
        className="lg:col-span-7"
        title="See every agent in one place"
        text="Which one works, which one is done, and which one waits for you, on all your machines."
        href="/docs/follow"
        more="How to follow sessions"
      >
        <ul className="divide-y divide-border rounded-panel border border-border bg-card">
          {sessions.map(([agent, machine, last, tone, state]) => (
            <li
              key={agent}
              className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-4"
            >
              <div>
                <p className="font-semibold">
                  {agent}{" "}
                  <span className="font-normal text-muted-foreground">
                    on {machine}
                  </span>
                </p>
                <p className="text-sm text-muted-foreground">{last}</p>
              </div>
              <State tone={tone} className="font-medium">
                {state}
              </State>
            </li>
          ))}
        </ul>
      </Feature>

      <Feature
        className="lg:col-span-5"
        title="Answer, and steer"
        text="Approve a command, answer a question, or send a message while the agent works."
        href="/docs/answer"
        more="How to answer from anywhere"
      >
        <div className="flex flex-col gap-3">
          <p
            className={`${bubble} rounded-2xl rounded-bl-sm bg-ask font-medium text-background`}
          >
            The old endpoint still has two callers. Keep it, or remove it?
          </p>
          <p
            className={`${bubble} self-end rounded-2xl rounded-br-sm bg-reply font-medium text-background`}
          >
            Keep it until version 2
          </p>
          <p className={`${bubble} rounded-2xl rounded-bl-sm bg-input`}>
            Keeping it, with a warning in every response.
          </p>
          <p
            className={`${bubble} self-end rounded-2xl rounded-br-sm border border-strong`}
          >
            And add a line to the changelog.
          </p>
        </div>
      </Feature>

      <Feature
        className="lg:col-span-5"
        title="Start work from your phone"
        text="Choose a folder you allowed, an agent, a model and an effort. It runs on your own machine."
        href="/docs/start-agents"
        more="How to start agents from elsewhere"
      >
        <div className="mx-auto w-full max-w-72 rounded-t-[2.25rem] border-x-[6px] border-t-[6px] border-strong bg-well px-5 pt-8 pb-6 lg:mx-0">
          <p className="wide text-xl">New agent</p>
          <dl className="mt-4 flex flex-col gap-3">
            {[
              ["Folder", "shop-api"],
              ["Agent", "Claude Code"],
              ["Effort", "High"],
            ].map(([name, value]) => (
              <div key={name}>
                <dt className="text-sm text-muted-foreground">{name}</dt>
                <dd className="mt-1 rounded-field border border-strong bg-input px-3 py-2">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 rounded-control bg-ask py-2.5 text-center font-semibold text-background">
            Start
          </p>
        </div>
      </Feature>

      <Feature
        className="lg:col-span-7"
        title="Close the terminal, keep the agent"
        text="An agent started with Matka goes on when the window closes or SSH drops. Open it again from any terminal."
        href="/docs/background"
        more="How background runs work"
      >
        <div className="rounded-panel border border-border bg-well p-5 font-mono text-[0.875rem] leading-7 sm:p-7 sm:text-base sm:leading-8">
          <p>$ matka-cli run claude</p>
          <p className="text-fail">Connection to workstation closed.</p>
          <p className="my-3 border-t border-dashed border-strong" />
          <p>$ matka-cli attach 7f3a19c2</p>
          <p className="text-muted-foreground">
            All 42 tests pass now. I also updated the README.
          </p>
        </div>
      </Feature>
    </div>
  );
}
