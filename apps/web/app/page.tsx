import Link from "next/link";
import { CheckIcon, DownloadIcon, MinusIcon } from "lucide-react";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";
import { INSTALL, SETUP_PROMPT } from "@/lib/site";
import { Napping } from "./Characters";
import { Commands, Copy, TwoWays } from "./Copy";
import { Features } from "./home/Features";
import { Frame } from "./home/Frame";
import { Levels } from "./home/Levels";
import { Motion } from "./home/Motion";
import { Words } from "./home/Words";
import { Start } from "./home/Login";
import { Stage } from "./home/Stage";
import { textLink } from "./look";

export const metadata = {
  title: { absolute: "Matka: answer your coding agents from anywhere" },
  description:
    "Follow coding agents on your machines, and answer their questions from the browser or your phone.",
};

const commands = `${INSTALL}
matka-cli login     # open the link and approve this machine
matka-cli setup     # connects the agents that you have
matka-cli --detach  # keeps Matka running in the background`;

const abilities = ["Approve or deny", "Answer questions", "Send messages"];
// In the order of the abilities above.
const agents = [
  {
    title: "However you start them",
    note: "Open them as you always do.",
    rows: [
      ["Claude Code", [true, true, true]],
      ["Codex", [true, false, true]],
    ],
  },
  {
    title: "When Matka starts them",
    note: (
      <>
        From the browser, or with{" "}
        <code className="text-sm text-foreground">
          matka-cli run grok --answers
        </code>
        . These agents ask only the program that started them.
      </>
    ),
    rows: [
      ["Grok Build", [true, false, true]],
      ["Cursor CLI", [true, false, true]],
      ["Copilot CLI", [true, false, true]],
      ["Antigravity CLI", [true, false, true]],
      ["Gemini CLI", [true, false, true]],
    ],
  },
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

const section = "shell scroll-mt-16 py-20 sm:py-28";
const heading = "wide text-[2rem] sm:text-5xl";
const lead = "mt-5 max-w-[58ch] text-lg leading-7 text-muted-foreground";

function SectionHead({ title, text }: { title: string; text: string }) {
  return (
    <div data-head className="flex flex-col items-center text-center">
      <h2 className={cn(heading, "max-w-[20ch]")}>
        <Words text={title} />
      </h2>
      <p data-lead className={cn(lead, "text-balance")}>
        {text}
      </p>
    </div>
  );
}

const Supported = ({ yes, name }: { yes: boolean; name: string }) => (
  <td
    role="cell"
    className="flex items-center gap-1.5 text-sm md:table-cell md:px-4 md:py-3.5 md:text-center"
  >
    {yes ? (
      <CheckIcon
        aria-hidden="true"
        data-pop
        strokeWidth={3}
        className="size-5 shrink-0 text-reply md:mx-auto"
      />
    ) : (
      <MinusIcon
        aria-hidden="true"
        className="size-5 shrink-0 text-muted-foreground md:mx-auto"
      />
    )}
    <span aria-hidden="true" className="text-muted-foreground md:hidden">
      {name}
    </span>
    <span className="sr-only">{yes ? "Yes" : "No"}</span>
  </td>
);

export default function Page() {
  return (
    <Frame>
      <Motion>
        <section className="overflow-hidden bg-background">
          <div className="hero shell flex flex-col items-center pt-14 text-center sm:pt-20">
            <h1 className="wide max-w-[22ch] text-[2.5rem] leading-[1.02] font-extrabold sm:text-6xl lg:text-[4.25rem]">
              <Words text="Answer your coding agents from anywhere" />
            </h1>
            <p className="mt-6 max-w-[54ch] text-lg text-balance leading-7 text-muted-foreground sm:text-xl sm:leading-8">
              Coding agents stop and wait for you. Matka brings their questions
              to your browser and phone, and takes your answer back to the
              terminal.
            </p>
            <div className="mt-8 flex w-full max-w-md flex-col gap-3 sm:w-auto sm:max-w-none sm:flex-row sm:items-center">
              <Start size="lg" />
              <Copy
                text={SETUP_PROMPT}
                label="Copy setup prompt for your agent"
                variant="outline"
                size="lg"
              />
            </div>
            <div className="mt-5 w-full max-w-md text-left sm:max-w-sm">
              <Commands text={INSTALL} />
            </div>
          </div>
          <div className="hero-stage shell mt-12 pb-20 sm:pb-24">
            <Stage />
          </div>
        </section>

        <div
          aria-hidden
          className="wide overflow-hidden border-t border-border py-8 text-[3.25rem] leading-none whitespace-nowrap text-strong/80 select-none sm:py-12 sm:text-[6rem]"
        >
          {[false, true].map((back) => (
            <p
              key={String(back)}
              data-back={back || undefined}
              className="names w-max py-1"
            >
              {[0, 1].map((copy) =>
                agents
                  .flatMap(({ rows }) => rows.map(([name]) => name))
                  .toSorted((a, b) => (back ? b.localeCompare(a) : 0))
                  .map((name, index) => (
                    <span
                      key={name + String(copy)}
                      className={cn(
                        "mr-[0.6em]",
                        (index + copy + Number(back) * 2) % 4 === 0 &&
                          "text-ask",
                      )}
                    >
                      {name}
                    </span>
                  )),
              )}
            </p>
          ))}
        </div>

        <section id="features" className="scroll-mt-16 border-t border-border">
          <div className={section}>
            <SectionHead
              title="Leave the desk while your agents work"
              text="Follow them, unblock them and give them new work, without going back to the terminal they run in."
            />
            <Features />
          </div>
        </section>

        <section
          id="setup"
          className="scroll-mt-16 border-y border-border bg-well"
        >
          <div
            className={cn(section, "grid items-start gap-12 lg:grid-cols-12")}
          >
            <div data-head className="lg:sticky lg:top-28 lg:col-span-5">
              <h2 className={heading}>
                <Words text="Your agent can set it up" />
              </h2>
              <p data-lead className={lead}>
                Paste one prompt and approve the machine in your browser. Or run
                the four commands yourself.
              </p>
              <Link
                href="/docs/setup"
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "mt-8",
                )}
              >
                Read the setup guide
              </Link>
            </div>
            <div data-rows className="min-w-0 lg:col-span-7">
              <div data-row>
                <TwoWays prompt={SETUP_PROMPT} commands={commands} />
              </div>
            </div>
          </div>
        </section>

        <section id="privacy" className={section}>
          <SectionHead
            title="You choose how far each session goes"
            text="Every session starts untracked. You turn on each step yourself, for one session at a time."
          />
          <Levels />
          <p className="mt-12 md:text-center">
            <Link href="/docs/privacy" className={textLink}>
              See exactly what is sent
            </Link>
          </p>
        </section>

        <section id="agents" className="scroll-mt-16 border-t border-border">
          <div className={section}>
            <SectionHead
              title="Works with the agents you run"
              text="All seven can be followed, and started from elsewhere. What you can answer from elsewhere depends on the agent."
            />
            <table
              data-rows
              role="table"
              className="mx-auto mt-14 block w-full max-w-4xl text-left md:table"
            >
              <thead role="rowgroup" className="max-md:sr-only">
                <tr role="row" className="border-b border-strong">
                  {["Agent", ...abilities].map((name) => (
                    <th
                      key={name}
                      role="columnheader"
                      scope="col"
                      className="px-4 py-3 font-semibold not-first:w-44 not-first:text-center first:pl-0"
                    >
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              {agents.map(({ title, note, rows }) => (
                <tbody
                  key={title}
                  role="rowgroup"
                  className="block md:table-row-group"
                >
                  <tr role="row" className="block md:table-row">
                    <th
                      role="rowheader"
                      scope="rowgroup"
                      colSpan={4}
                      className="block pt-10 pb-4 font-normal md:table-cell"
                    >
                      <span className="wide block text-xl">{title}</span>
                      <span className="mt-1 block leading-6 text-muted-foreground">
                        {note}
                      </span>
                    </th>
                  </tr>
                  {rows.map(([name, can]) => (
                    <tr
                      key={name}
                      data-row
                      role="row"
                      className="flex flex-wrap gap-x-5 gap-y-1.5 border-t border-border py-4 md:table-row md:py-0"
                    >
                      <th
                        role="rowheader"
                        scope="row"
                        translate="no"
                        className="w-full text-lg font-semibold md:w-auto md:py-3.5"
                      >
                        {name}
                      </th>
                      {can.map((yes, index) => (
                        <Supported
                          key={index}
                          yes={yes}
                          name={abilities[index] ?? ""}
                        />
                      ))}
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
            <p className="mx-auto mt-8 max-w-4xl leading-6 text-muted-foreground">
              Tested on Linux only so far.{" "}
              <Link href="/docs/agents" className={textLink}>
                What to know about each agent
              </Link>
            </p>
          </div>
        </section>

        <section id="questions" className="border-t border-border">
          <div className={cn(section, "max-w-4xl")}>
            <div data-head>
              <h2 className={cn(heading, "text-center")}>
                <Words text="Before you install it" />
              </h2>
            </div>
            <div data-rows className="mt-12 border-b border-border">
              {questions.map(([question, answer]) => (
                <details
                  key={question}
                  data-row
                  name="questions"
                  className="more more-end border-t border-border"
                >
                  <summary className="min-h-16 py-4 text-lg font-semibold hover:text-ask">
                    {question}
                  </summary>
                  <p className="max-w-[68ch] pb-6 text-lg leading-7 text-muted-foreground">
                    {answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="relative bg-ask text-background selection:bg-background selection:text-ask">
          <div className="climbs absolute right-[8%] bottom-[calc(100%-5px)] w-28 overflow-hidden sm:w-40">
            <Napping className="w-full" />
          </div>
          <div aria-hidden className="band drifts" />
          <div
            data-head
            className="shell flex flex-col items-center py-16 text-center sm:py-24"
          >
            <h2 className={cn(heading, "max-w-[18ch]")}>
              <Words text="Stop waiting next to a terminal" />
            </h2>
            <p
              data-lead
              className="mt-5 max-w-[48ch] text-lg leading-7 font-medium"
            >
              Install the command line where your agents run, and the Android
              app on your phone.
            </p>
            <div data-lead className="mt-8 flex flex-wrap justify-center gap-3">
              <Link
                href="/docs/install"
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "bg-background text-foreground hover:bg-well focus-visible:outline-background active:bg-well",
                )}
              >
                Install Matka
              </Link>
              <Link
                href="/downloads"
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "border-2 border-background text-background hover:bg-background hover:text-foreground focus-visible:outline-background",
                )}
              >
                <DownloadIcon data-icon="inline-start" aria-hidden />
                Get the phone app
              </Link>
            </div>
          </div>
        </section>
      </Motion>
    </Frame>
  );
}
