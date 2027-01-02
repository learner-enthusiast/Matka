import Link from "next/link";
import { CheckIcon, DownloadIcon, MinusIcon } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Spotlight } from "@/components/ui/spotlight";
import { INSTALL, SETUP_PROMPT } from "@/lib/site";
import { Commands, Copy, TwoWays } from "./Copy";
import { Features } from "./home/Features";
import { Frame } from "./home/Frame";
import { Start } from "./home/Login";
import { Reach } from "./home/Reach";
import { Relay } from "./home/Relay";

export const metadata = {
  title: "Matka: answer your coding agents from anywhere",
  description:
    "Follow coding agents on your machines, and answer their questions from the browser or your phone.",
};

const commands = `${INSTALL}
matka-cli login     # open the link and approve this machine
matka-cli setup     # connects the agents that you have
matka-cli --detach  # keeps Matka running in the background`;

// Follow, start from elsewhere, answer from elsewhere.
const agents = [
  ["Claude Code", true],
  ["Codex", true],
  ["Grok Build", false],
  ["Cursor CLI", false],
  ["Copilot CLI", false],
  ["Antigravity CLI", false],
  ["Gemini CLI", false],
] as const;

const questions = [
  [
    "Does my code leave my machine?",
    "Not with Matka alone. Your agents run where they always did. Sharing a session sends its state and events. If you also turn on remote answers, what the agent asks is sent too, which can include a command or file names.",
  ],
  [
    "Do I have to change how I work?",
    "No. Start your agents as before, and answer in the terminal whenever you like. Matka adds a second way to answer.",
  ],
  [
    "What happens if the server or my connection is down?",
    "The agent asks in its own terminal, as it would without Matka. Events wait on your machine and arrive later.",
  ],
  [
    "Can an agent give itself permission?",
    "The commands that share a session or allow remote answers refuse to run in an agent's shell. That prevents accidents. It cannot stop a program that is built to get around it.",
  ],
  [
    "Can I run it on my own server?",
    "Yes. The website, the API and the command line are in one public repository, with the files to run them in Docker.",
  ],
] as const;

const section = "mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-24";
const heading =
  "max-w-[24ch] font-display text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl sm:leading-[1.08]";
const lead = "mt-4 max-w-[62ch] text-base leading-7 text-muted-foreground";

const Supported = ({ yes }: { yes: boolean }) => (
  <td className="px-4 py-3">
    {yes ? (
      <CheckIcon aria-hidden="true" className="size-5 text-reply" />
    ) : (
      <MinusIcon aria-hidden="true" className="size-5 text-muted-foreground" />
    )}
    <span className="sr-only">{yes ? "Yes" : "No"}</span>
  </td>
);

export default function Page() {
  return (
    <Frame>
      <div className="relative isolate overflow-hidden">
        <Spotlight
          className="-top-40 left-0 -z-10 md:-top-20 md:left-60"
          fill="#FFB637"
        />
        <section className="mx-auto max-w-6xl px-4 pt-16 pb-20 sm:px-6 sm:pt-24">
          <h1 className="font-display text-[clamp(2.5rem,7vw,5.5rem)] leading-[0.98] font-bold tracking-[-0.035em] text-balance">
            <span className="block text-ask">Your agent has a question. </span>
            <span className="block text-reply">Answer from anywhere.</span>
          </h1>
          <p className="mt-8 max-w-[52ch] text-lg leading-8 text-muted-foreground">
            Coding agents stop and wait for you. Matka brings their questions to
            your browser and phone, and takes your answer back to the terminal.
          </p>
          <div className="mt-8 mb-16 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="sm:w-80">
              <Commands text={INSTALL} />
            </div>
            <Copy
              text={SETUP_PROMPT}
              label="Copy setup prompt for your agent"
              variant="outline"
              className="h-10.5 px-4"
            />
            <Start />
          </div>
          <Relay />
        </section>
      </div>

      <section id="features" className={section}>
        <h2 className={heading}>Leave the desk while your agents work</h2>
        <p className={lead}>
          Follow them, unblock them and give them new work, without going back
          to the terminal they run in.
        </p>
        <Features />
      </section>

      <section id="setup" className={section}>
        <div className="grid items-start gap-10 lg:grid-cols-[2fr_3fr]">
          <div>
            <h2 className={heading}>Your agent can set it up</h2>
            <p className={lead}>
              Paste one prompt and approve the machine in your browser. Or run
              the four commands yourself.
            </p>
            <Button
              variant="outline"
              size="xl"
              className="mt-6"
              nativeButton={false}
              render={<Link href="/docs/setup" />}
            >
              Read the setup guide
            </Button>
          </div>
          <div className="min-w-0">
            <TwoWays prompt={SETUP_PROMPT} commands={commands} />
          </div>
        </div>
      </section>

      <section id="privacy" className={section}>
        <h2 className={heading}>You choose how far each session goes</h2>
        <p className={lead}>
          Every session starts untracked. You turn on each step yourself, for
          one session at a time.
        </p>
        <Reach />
        <p className="mt-6">
          <Link
            href="/docs/privacy"
            className="text-base text-reply underline-offset-4 hover:underline"
          >
            See exactly what is sent
          </Link>
        </p>
      </section>

      <section id="agents" className={section}>
        <h2 className={heading}>Works with the agents you run</h2>
        <p className={lead}>
          Matka offers only what it can do reliably with each agent, and says so
          when a question can only be answered in the terminal.
        </p>
        <div className="relative mt-10 overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-136 text-left text-base">
            <thead className="bg-card text-sm">
              <tr>
                {[
                  "Agent",
                  "Follow",
                  "Start from elsewhere",
                  "Answer from elsewhere",
                ].map((name) => (
                  <th key={name} scope="col" className="px-4 py-3 font-medium">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {agents.map(([name, answers]) => (
                <tr key={name} className="border-t border-border">
                  <th
                    scope="row"
                    translate="no"
                    className="px-4 py-3 font-display text-lg font-semibold tracking-tight"
                  >
                    {name}
                  </th>
                  <Supported yes />
                  <Supported yes />
                  <Supported yes={answers} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="questions" className={section}>
        <div className="grid gap-10 lg:grid-cols-[2fr_3fr]">
          <h2 className={heading}>Before you install it</h2>
          <Accordion>
            {questions.map(([question, answer]) => (
              <AccordionItem key={question}>
                <AccordionTrigger className="py-4 text-base">
                  {question}
                </AccordionTrigger>
                <AccordionContent className="pb-5 text-base leading-7 text-muted-foreground">
                  <p>{answer}</p>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      <section className={section}>
        <div className="rounded-2xl bg-ask px-6 py-12 text-black sm:px-12 sm:py-16">
          <h2 className={heading}>Stop waiting next to a terminal</h2>
          <p className="mt-4 max-w-[52ch] text-lg leading-8">
            Install the command line where your agents run, and the Android app
            on your phone.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button
              size="xl"
              className="bg-black text-white hover:bg-black/80"
              nativeButton={false}
              render={<Link href="/docs/install" />}
            >
              Install Matka
            </Button>
            <Button
              size="xl"
              variant="outline"
              className="border-black bg-transparent text-black hover:bg-black/10 hover:text-black dark:border-black dark:bg-transparent dark:hover:bg-black/10"
              nativeButton={false}
              render={<Link href="/downloads" />}
            >
              <DownloadIcon data-icon="inline-start" />
              Get the phone app
            </Button>
          </div>
        </div>
      </section>
    </Frame>
  );
}
