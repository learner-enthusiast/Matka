import { Frame } from "./home/Frame";
import { Start } from "./home/Login";
import { Reach } from "./home/Reach";
import { Relay } from "./home/Relay";

export const metadata = {
  title: "Matka: answer your coding agents from anywhere",
  description:
    "Follow coding agents on your machines, and answer their questions from the browser or your phone.",
};

const steps = [
  [
    "npm install -g matka-cli",
    "Install it on the machine where your agents run.",
  ],
  ["matka login", "Open the link it prints and approve the machine."],
  ["matka setup", "Connect the agents that you already have."],
] as const;
const agents = [
  "Claude Code",
  "Codex",
  "Grok Build",
  "Cursor CLI",
  "Copilot CLI",
  "Antigravity CLI",
  "Gemini CLI",
];
const section = "mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-24";
const heading =
  "max-w-[24ch] text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl";

export default function Page() {
  return (
    <Frame>
      <section className="mx-auto max-w-6xl px-4 pt-16 pb-16 sm:px-6 sm:pt-24">
        <h1 className="text-[clamp(2.25rem,6.2vw,4.75rem)] leading-[1.02] font-semibold tracking-[-0.035em] text-balance">
          <span className="block">Your agent has a question. </span>
          <span className="block">Answer from anywhere.</span>
        </h1>
        <div className="mt-8 mb-16 flex flex-wrap items-center gap-x-8 gap-y-5">
          <p className="max-w-[48ch] text-heading leading-7 text-muted-foreground">
            Matka brings questions from the coding agents on your machines to
            your browser and phone, and takes your answer back.
          </p>
          <Start />
        </div>
        <Relay />
      </section>

      <section id="setup" className={section}>
        <h2 className={heading}>Three commands to set up</h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-3">
          {steps.map(([command, what], index) => (
            <li key={command} className="border-t border-foreground pt-4">
              <p className="font-mono text-heading">
                <span className="sr-only">Step {index + 1}: </span>
                {command}
              </p>
              <p className="mt-2 max-w-[34ch] text-base leading-6 text-muted-foreground">
                {what}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section id="privacy" className={section}>
        <h2 className={heading}>You choose how far each session goes</h2>
        <p className="mt-4 max-w-[62ch] text-base leading-6 text-muted-foreground">
          Every session starts untracked. You turn on each step yourself, for
          one session at a time.
        </p>
        <Reach />
      </section>

      <section id="agents" className={section}>
        <h2 className={heading}>Works with the agents you run</h2>
        <ul className="mt-10 flex flex-wrap gap-x-10 gap-y-3 text-2xl font-medium tracking-tight sm:text-3xl">
          {agents.map((name) => (
            <li key={name} translate="no">
              {name}
            </li>
          ))}
        </ul>
        <p className="mt-6 max-w-[62ch] text-base leading-6 text-muted-foreground">
          What you can do from your browser depends on the agent. Some questions
          can only be answered in its own terminal.
        </p>
      </section>
    </Frame>
  );
}
