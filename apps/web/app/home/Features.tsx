import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { BentoGrid, BentoGridItem } from "@/components/ui/bento-grid";
import { Scene } from "./Scene";

const sessions = [
  ["Claude Code", "laptop", "Waiting for you", "bg-ask", "text-ask"],
  ["Codex", "workstation", "Working", "bg-reply", "text-reply"],
  ["Cursor CLI", "laptop", "Idle", "bg-white/40", "text-muted-foreground"],
] as const;

const bubble =
  "step w-fit max-w-[90%] rounded-xl px-3.5 py-2 text-sm leading-5";
const row = "step flex items-center justify-between gap-4 px-4 py-2.5";

const features: readonly {
  title: string;
  text: string;
  href: string;
  more: string;
  wide?: boolean;
  scene: ReactNode;
}[] = [
  {
    title: "See every agent in one place",
    text: "Which one works, which one is done, and which one waits for you, on all your machines.",
    ...{ href: "/docs/follow", more: "Follow sessions", wide: true },
    scene: (
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-background text-sm">
        {sessions.map(([agent, machine, state, dot, color]) => (
          <li key={agent} className={row}>
            <span>
              {agent}
              <span className="ml-2 text-muted-foreground">on {machine}</span>
            </span>
            <span className={`flex items-center gap-2 ${color}`}>
              <span className={`size-2 rounded-full ${dot}`} />
              {state}
            </span>
          </li>
        ))}
      </ul>
    ),
  },
  {
    title: "Answer and steer",
    text: "Approve a command, answer a question, or send a message while the agent works.",
    ...{ href: "/docs/answer", more: "Answer from anywhere" },
    scene: (
      <div className="flex flex-col gap-2">
        <p className={`${bubble} bg-ask text-black`}>
          Keep the old endpoint, or remove it?
        </p>
        <p className={`${bubble} self-end bg-reply text-black`}>
          Keep it until version 2
        </p>
        <p className={`${bubble} bg-input`}>Keeping it, with a warning.</p>
      </div>
    ),
  },
  {
    title: "Start work from your phone",
    text: "Choose a folder you allowed, an agent, a model and an effort. It runs on your own machine.",
    ...{ href: "/docs/start-agents", more: "Start agents from elsewhere" },
    scene: (
      <dl className="divide-y divide-border rounded-lg border border-border bg-background text-sm">
        {[
          ["Folder", "shop-api"],
          ["Agent", "Claude Code"],
          ["Effort", "High"],
        ].map(([name, value]) => (
          <div key={name} className={row}>
            <dt className="text-muted-foreground">{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    ),
  },
  {
    title: "Close the terminal, keep the agent",
    text: "An agent started with Matka goes on when the window closes or SSH drops. Open it again from any terminal.",
    ...{ href: "/docs/background", more: "Background runs", wide: true },
    scene: (
      <div className="rounded-lg border border-border bg-black p-4 font-mono text-sm leading-6">
        <p className="step">
          <span className="text-reply">$</span> matka-cli run claude
        </p>
        <p className="step text-ask">Connection to workstation closed.</p>
        <p className="step mt-2">
          <span className="text-reply">$</span> matka-cli attach 7f3a19c2
        </p>
        <p className="step text-muted-foreground">
          All 42 tests pass now. I also updated the README.
        </p>
      </div>
    ),
  },
];

/** What Matka does, with a small picture of each. */
export function Features() {
  return (
    <BentoGrid className="mt-10 md:auto-rows-auto">
      {features.map(({ title, text, href, more, wide, scene }) => (
        <BentoGridItem
          key={title}
          className={wide ? "md:col-span-2" : undefined}
          title={title}
          description={
            <>
              <p>{text}</p>
              <Link
                href={href}
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-reply underline-offset-4 hover:underline"
              >
                {more}
                <ArrowRightIcon aria-hidden="true" className="size-4" />
              </Link>
            </>
          }
          header={
            <Scene className="flex min-h-40 flex-col justify-center">
              {scene}
            </Scene>
          }
        />
      ))}
    </BentoGrid>
  );
}
