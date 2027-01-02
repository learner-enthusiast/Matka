import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { basename } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { adapters } from "@matka/adapters";
import {
  agentSessionIdSchema,
  type HookName,
  type InterventionDecision,
  type InterventionRequest,
  type LifecycleEvent,
  type Observation,
} from "@matka/protocol";
import { z } from "zod";
import { createDaemonClient, type DaemonClient } from "../local/client.ts";
import { profileOf } from "../runtime/history.ts";
import { Runs, type Run } from "../runtime/runs.ts";
import { captureVariables } from "../runtime/tmux.ts";
import { Acp, ACP_VERSION } from "./acp.ts";
import { ASK_TOOL, startAskTool, type AskTool } from "./ask-tool.ts";
import {
  questionIn,
  requestOf,
  restore,
  typedAnswer,
  type Asked as AgentQuestions,
} from "./questions.ts";
import { createScreen, type Screen } from "./screen.ts";
import { modeIn, modelIn, offeredSchema, settingsOf } from "./settings.ts";
import { merge, nameOf, show, toolCallSchema } from "./tools.ts";

const hostOptionsSchema = z.strictObject({
  /** The agent's own options, before those that make it speak ACP. */
  args: z.array(z.string()),
  prompt: z.string().optional(),
  resume: agentSessionIdSchema.optional(),
  /** Somebody looks at it, so a failure stays on the screen. */
  stay: z.boolean().optional(),
});
export type HostOptions = z.infer<typeof hostOptionsSchema>;

const REPORT_MS = 2_000;
/** The daemon ends these waits itself. This covers one that hangs. */
const NEXT_MS = 30_000;
const GRACE_MS = 2_000;
/** After this long without the daemon, or without consent, it asks again. */
const AGAIN_MS = 1_000;
const START_MS = 60_000;
const QUIT_MS = 3_000;

const sessionSchema = z.looseObject({ sessionId: agentSessionIdSchema });
const updateSchema = z.looseObject({
  update: z.looseObject({ sessionUpdate: z.string() }),
});
const chunkSchema = z.looseObject({
  content: z.looseObject({ type: z.literal("text"), text: z.string() }),
});
const permissionSchema = z.looseObject({
  toolCall: toolCallSchema,
  options: z.array(z.looseObject({ optionId: z.string(), kind: z.string() })),
});
const stopSchema = z.looseObject({ stopReason: z.string() });

type Answer = "approve" | "deny" | "cancelled";
/** What stands on the screen and waits for the person. */
type Asked = {
  typed: (text: string) => void;
  /** The turn was stopped, or the agent ended. */
  cancel: () => void;
};
type OpenRequest = Extract<
  InterventionRequest,
  { kind: "permission" | "question" }
>;

/** What Cursor says of a tool from a server that it was given. */
const askCallSchema = z.looseObject({
  providerIdentifier: z.string(),
  toolName: z.string(),
});
const waiting = { type: "permission.requested", tool: "other" } as const;

/** It works, but not as it was asked to. */
class Unwilling extends Error {}

/** Everything between one agent, its person and the daemon. */
class Host {
  private readonly run: Run;
  private readonly options: HostOptions;
  private readonly client: DaemonClient;
  private readonly cwd = process.cwd();
  private readonly home = homedir();
  private readonly screen: Screen;
  private readonly calls = new Map<
    string,
    z.infer<typeof toolCallSchema> & { started?: boolean }
  >();
  private readonly messages: string[] = [];
  private acp: Acp | undefined;
  private session: string | undefined;
  private profile: string | undefined;
  private ready = false;
  private working = false;
  private failed = false;
  private asked: Asked | undefined;
  private askTool: AskTool | undefined;
  private questions: Promise<unknown> = Promise.resolve();
  private reports: Promise<unknown> = Promise.resolve();
  private readonly ended = new AbortController();
  private interrupted = 0;
  private turn = 0;
  private finish: () => void = () => undefined;
  readonly finished = new Promise<void>((resolve) => {
    this.finish = resolve;
  });

  constructor(run: Run, options: HostOptions, client: DaemonClient) {
    this.run = run;
    this.options = options;
    this.client = client;
    this.screen = createScreen(process.stdin, process.stdout, {
      line: (text) => {
        this.typed(text);
      },
      interrupt: () => {
        this.interrupt();
      },
      gone: () => {
        this.finish();
      },
    });
  }
  private get adapter() {
    return adapters[this.run.agent];
  }

  // What the daemon learns

  private observation(
    hook: HookName,
    event: LifecycleEvent,
    toolCallId?: string,
  ): Observation | undefined {
    if (!this.session) return undefined;
    const project = basename(this.cwd)
      .replace(/[^\p{L}\p{N}._ -]/gu, "")
      .trim()
      .slice(0, 40);
    return {
      ...{ agent: this.run.agent, sessionId: this.session, hook, event },
      occurredAt: new Date().toISOString(),
      managedRun: this.run.id,
      ...(this.profile ? { profile: this.profile } : {}),
      ...(project ? { project } : {}),
      ...(toolCallId && toolCallId.length <= 200 ? { toolCallId } : {}),
    };
  }
  /** In order. Without a daemon the agent works all the same. */
  private report(hook: HookName, event: LifecycleEvent, toolCallId?: string) {
    const observation = this.observation(hook, event, toolCallId);
    if (!observation) return;
    this.reports = this.reports
      .then(() =>
        this.client.request(
          "observe",
          { observation, hosted: true },
          { timeoutMs: REPORT_MS },
        ),
      )
      .catch(() => undefined);
  }

  // The agent

  async start(program: string) {
    const { host } = this.adapter.launch;
    if (!host) throw new Error("This agent cannot be hosted.");
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      ...{ MATKA_RUN: this.run.id, MATKA_HOSTED: "1" },
    };
    for (const name of Object.values(captureVariables))
      Reflect.deleteProperty(env, name);
    // In a group of its own, so that it ends with all that it started.
    const settings = settingsOf(this.adapter.launch, this.options.args);
    const args = [...settings.args, ...host.args(settings.effort)];
    const child = spawn(program, args, {
      ...{ env, cwd: this.cwd, detached: true },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let problem = "";
    child.stderr.on("data", (chunk: Buffer) => {
      problem = (problem + chunk.toString("utf8")).slice(-2_000);
    });
    let code = 0;
    child.on("error", () => {
      code = 127;
      this.finish();
    });
    child.on("exit", (status) => {
      code = status ?? 1;
      this.finish();
    });
    for (const signal of ["SIGHUP", "SIGTERM"] as const)
      process.on(signal, this.finish);
    this.acp = new Acp(child.stdout, child.stdin, {
      request: (method, params) => {
        if (method === "session/request_permission")
          return this.permission(params);
        const asked = questionIn(method, params);
        return asked ? this.questionnaire(asked) : Promise.resolve(undefined);
      },
      notification: (method, params) => {
        if (method === "session/update") this.update(params);
      },
    });
    try {
      await Promise.race([
        this.open(this.acp, settings),
        this.finished.then(() => {
          throw new Error(problem.trim() || "It ended at once.");
        }),
        delay(START_MS, undefined, { ref: false }).then(() => {
          throw new Error("It did not answer.");
        }),
      ]);
      await this.finished;
    } catch (error) {
      this.failed = true;
      const reason = error instanceof Error ? error.message : "";
      const advice =
        error instanceof Unwilling
          ? ""
          : "\nStart it once without Matka in this folder, to sign in or to trust the folder.";
      this.screen.say(
        `${this.adapter.name} could not start here: ${reason}${advice}`,
      );
      if (this.options.stay) {
        this.screen.ask("Press Enter to close. ");
        await this.finished;
      }
    }
    this.ended.abort();
    this.asked?.cancel();
    this.askTool?.close();
    this.report("SessionEnd", { type: "session.ended" });
    await Promise.race([this.reports, delay(GRACE_MS)]);
    this.screen.close();
    if (child.pid !== undefined && child.exitCode === null) {
      const end = (signal: NodeJS.Signals) => {
        try {
          process.kill(-(child.pid ?? 0), signal);
        } catch {
          // It is gone.
        }
      };
      const gone = new Promise((resolve) => child.once("exit", resolve));
      end("SIGTERM");
      await Promise.race([gone, delay(GRACE_MS)]);
      end("SIGKILL");
      return this.failed ? 1 : 0;
    }
    return this.failed ? code || 1 : code;
  }

  private async open(acp: Acp, { mode, model }: ReturnType<typeof settingsOf>) {
    const { name } = this.adapter;
    const { resume, prompt } = this.options;
    this.screen.say(
      `${name}, hosted by Matka. Answer here or from your dashboard.`,
    );
    await acp.call("initialize", {
      protocolVersion: ACP_VERSION,
      clientCapabilities: {
        fs: { readTextFile: false, writeTextFile: false },
        terminal: false,
        // Without these, agents keep their questions to themselves.
        elicitation: { form: {} },
        _meta: { askUserQuestion: true },
      },
      clientInfo: { name: "matka-cli", version: "1" },
    });
    if (this.adapter.launch.host?.needsAskTool)
      this.askTool = await startAskTool(
        (asked, gone) => this.questionnaire(asked, gone),
        (text) => {
          this.send(`My answer to your question: ${text}`);
        },
      );
    const place = {
      cwd: this.cwd,
      mcpServers: this.askTool ? [this.askTool.entry] : [],
    };
    const opened = resume
      ? await acp.call("session/load", { sessionId: resume, ...place })
      : await acp.call("session/new", place);
    const sessionId = resume ?? sessionSchema.parse(opened).sessionId;
    const offered = offeredSchema.parse(opened ?? {});
    if (mode) {
      const modeId = modeIn(offered, mode);
      if (!modeId) throw new Unwilling(`It has no ${mode} mode here.`);
      await acp.call("session/set_mode", { sessionId, modeId });
    }
    if (model) {
      const modelId = modelIn(offered, model);
      if (!modelId)
        throw new Unwilling(
          `It does not offer the model ${model} when it can be answered from elsewhere.`,
        );
      if (modelId !== offered.models?.currentModelId)
        await acp.call("session/set_model", { sessionId, modelId });
    }
    this.session = sessionId;
    try {
      this.profile = profileOf(this.run.agent, {
        env: process.env,
        home: this.home,
      });
    } catch {
      // A path that nobody can use. The agent decides what it does then.
    }
    this.ready = true;
    this.report("SessionStart", {
      type: "session.started",
      source: resume ? "resume" : "startup",
    });
    this.screen.say("Type a message. Ctrl+C stops a turn, twice ends it.");
    this.screen.ask("> ");
    if (prompt) this.messages.unshift(prompt);
    if (this.messages.length) void this.work();
    void this.listen();
  }

  private update(params: unknown) {
    const parsed = updateSchema.safeParse(params);
    if (!parsed.success) return;
    const { update } = parsed.data;
    if (update.sessionUpdate === "agent_message_chunk") {
      const chunk = chunkSchema.safeParse(update);
      if (chunk.success) this.screen.stream(chunk.data.content.text);
      return;
    }
    if (!["tool_call", "tool_call_update"].includes(update.sessionUpdate))
      return;
    const call = toolCallSchema.safeParse(update);
    if (call.success) this.tool(call.data);
  }
  /** Keeps what is known of a call, and reports its start and its end. */
  private tool(now: z.infer<typeof toolCallSchema>) {
    const id = now.toolCallId;
    const known = this.calls.get(id);
    const call = merge(known, now);
    const isOver = call.status === "completed" || call.status === "failed";
    const tool = nameOf(call);
    if (this.ready && !known?.started) {
      this.report("PreToolUse", { type: "tool.started", tool }, id);
      if (call.title) this.screen.say(`- ${call.title}`);
    }
    if (isOver) {
      this.calls.delete(id);
      if (this.ready)
        this.report(
          "PostToolUse",
          {
            ...{ type: "tool.finished", tool },
            ...(call.status === "failed" ? { failed: true } : {}),
          },
          id,
        );
    } else this.calls.set(id, { ...call, started: true });
    return call;
  }

  // Questions

  /** One after another, as the person sees them. */
  private permission(params: unknown): Promise<unknown> {
    const { toolCall, options } = permissionSchema.parse(params);
    const has = (kind: string) => options.find((one) => one.kind === kind);
    const once = has("allow_once");
    // Asking the person whether the person may be asked helps nobody.
    if (
      once &&
      this.isAskTool(merge(this.calls.get(toolCall.toolCallId), toolCall))
    )
      return Promise.resolve({
        outcome: { outcome: "selected", optionId: once.optionId },
      });
    return this.inTurn(async (isOver) => {
      const call = this.tool({ ...toolCall, status: "pending" });
      const answer = isOver
        ? "cancelled"
        : await this.question(call, once !== undefined);
      // Only ever for this one time. Lasting rules are made in the agent.
      const chosen =
        answer === "approve"
          ? once
          : answer === "deny"
            ? has("reject_once")
            : undefined;
      return {
        outcome: chosen
          ? { outcome: "selected", optionId: chosen.optionId }
          : { outcome: "cancelled" },
      };
    });
  }
  /** One after another. What was asked in a turn that was stopped is over. */
  private inTurn<T>(ask: (isOver: boolean) => Promise<T>): Promise<T> {
    const turn = this.turn;
    const answered = this.questions.then(() =>
      ask(this.ended.signal.aborted || turn !== this.turn),
    );
    this.questions = answered.catch(() => undefined);
    return answered;
  }
  /** Its name has a random part, which only this agent was told. */
  private isAskTool({
    kind,
    title,
    rawInput,
  }: z.infer<typeof toolCallSchema>): boolean {
    const name = this.askTool?.name;
    if (!name || (kind && kind !== "other")) return false;
    const input = askCallSchema.safeParse(rawInput).data;
    return (
      (input?.providerIdentifier === name && input.toolName === ASK_TOOL) ||
      title === `${ASK_TOOL} (${name} MCP Server)`
    );
  }

  /** Questions of the agent itself, answered here or from elsewhere. */
  private questionnaire(
    { questions, reply }: AgentQuestions,
    gone?: AbortSignal,
  ): Promise<unknown> {
    return this.inTurn(async (isOver) => {
      if (isOver || gone?.aborted) return reply(undefined);
      this.screen.say(
        `\n${this.adapter.name} asks ${questions.length === 1 ? "a question" : `${String(questions.length)} questions`}:`,
      );
      const request = requestOf(questions);
      const given: string[] = [];
      const show = () => {
        const item = questions[given.length];
        if (!item) return;
        const options = item.options.map(
          ({ label, description }, index) =>
            `  ${String(index + 1)}. ${label}${description ? ` (${description})` : ""}`,
        );
        this.screen.say([`\n${item.text}`, ...options].join("\n"));
        this.screen.ask(
          !options.length
            ? "Your answer: "
            : item.multiple
              ? "Numbers, or your own answer: "
              : "A number, or your own answer: ",
        );
      };
      const over = new AbortController();
      const answers = await new Promise<string[] | undefined>((resolve) => {
        const cancel = () => {
          resolve(undefined);
        };
        gone?.addEventListener("abort", cancel);
        this.asked = {
          cancel,
          typed: (text) => {
            const item = questions[given.length];
            if (!item || !text.trim()) return;
            given.push(typedAnswer(item, text));
            if (given.length === questions.length) resolve(given);
            else show();
          },
        };
        show();
        if (request)
          void this.elsewhere(
            request,
            "AskUserQuestion",
            over.signal,
            (one) => {
              if (one.kind === "question")
                resolve(
                  one.answers.map((text, index) =>
                    restore(questions[index], request.questions[index], text),
                  ),
                );
            },
          );
        else this.report("PermissionRequest", waiting);
      });
      over.abort();
      this.asked = undefined;
      this.screen.say(answers ? "Answered." : "Stopped.");
      this.screen.ask("> ");
      if (answers) this.report("PostToolUse", { type: "permission.answered" });
      return reply(answers);
    });
  }

  private async question(
    call: z.infer<typeof toolCallSchema>,
    canApprove: boolean,
  ): Promise<Answer> {
    const { host } = this.adapter.launch;
    if (!host) return "cancelled";
    const { text, request } = show(call, host, {
      ...{ cwd: this.cwd, home: this.home },
    });
    this.screen.say(`\n${this.adapter.name} asks for permission:\n\n${text}\n`);
    this.screen.ask(canApprove ? "Allow once? (y/n) " : "Refuse with n: ");
    const over = new AbortController();
    const answer = await new Promise<Answer>((resolve) => {
      const give = (given: Answer) => {
        if (given !== "approve" || canApprove) resolve(given);
      };
      this.asked = {
        cancel: () => {
          resolve("cancelled");
        },
        typed: (text) => {
          const word = text.trim().toLowerCase();
          if (["y", "yes"].includes(word)) give("approve");
          else if (["n", "no"].includes(word)) give("deny");
          else this.screen.say("Type y or n.");
        },
      };
      if (!request || request.kind !== "permission") return;
      const offered = canApprove
        ? request
        : { ...request, allowed: ["deny" as const] };
      void this.elsewhere(offered, nameOf(call), over.signal, (one) => {
        if (one.kind === "permission") resolve(one.action);
      });
    });
    over.abort();
    this.asked = undefined;
    this.screen.say(
      { approve: "Allowed.", deny: "Refused.", cancelled: "Stopped." }[answer],
    );
    this.screen.ask("> ");
    if (answer !== "cancelled")
      this.report("PostToolUse", { type: "permission.answered" });
    return answer;
  }

  /**
   * Asks the daemon until somebody answered. Consent can be given while the
   * question is open, and the daemon can be started again.
   */
  private async elsewhere(
    request: OpenRequest,
    tool: string,
    over: AbortSignal,
    resolve: (decision: InterventionDecision) => void,
  ) {
    const observation = this.observation("PermissionRequest", {
      ...{ type: "permission.requested", tool },
    });
    if (!observation) return;
    await this.reports;
    let isReported = false;
    while (!over.aborted) {
      try {
        const { interventionId, waitMs } = await this.client.request(
          "ask",
          { observation, request, ...(isReported ? { again: true } : {}) },
          { timeoutMs: REPORT_MS, signal: over },
        );
        isReported = true;
        if (interventionId) {
          const { decision } = await this.client.request(
            "await",
            { interventionId },
            // Leaving tells the daemon that it was answered here.
            { timeoutMs: waitMs + GRACE_MS, signal: over },
          );
          if (decision?.kind === request.kind) {
            this.screen.say("Answered from your dashboard.");
            resolve(decision);
            await this.client
              .request("handed", { interventionId }, { timeoutMs: REPORT_MS })
              .catch(() => undefined);
            return;
          }
        }
      } catch {
        // The daemon is away for now. The person here can still answer.
      }
      await delay(AGAIN_MS, undefined, { signal: over }).catch(() => undefined);
    }
  }

  // Messages

  /** Takes messages from elsewhere while the agent has nothing to do. */
  private async listen() {
    const { ended, session } = this;
    if (!session) return;
    while (!ended.signal.aborted) {
      if (this.working) {
        await delay(100);
        continue;
      }
      try {
        await this.reports;
        const { prompt } = await this.client.request(
          "next",
          {
            ...{ agent: this.run.agent, sessionId: session },
            ...(this.profile ? { profile: this.profile } : {}),
          },
          { timeoutMs: NEXT_MS, signal: ended.signal },
        );
        if (!prompt) continue;
        this.screen.say(`From your dashboard: ${prompt.text}`);
        this.send(prompt.text);
        await this.client.request(
          "handed",
          { interventionId: prompt.id },
          { timeoutMs: REPORT_MS },
        );
      } catch {
        await delay(AGAIN_MS);
      }
    }
  }
  /** At once, or after the turn that is running. */
  private send(text: string) {
    this.messages.push(text);
    if (!this.working) void this.work();
  }
  private async work() {
    this.working = true;
    for (
      let text = this.messages.shift();
      text !== undefined && !this.ended.signal.aborted;
      text = this.messages.shift()
    ) {
      this.report("UserPromptSubmit", { type: "prompt.submitted" });
      let type: "turn.completed" | "turn.interrupted" | "turn.failed";
      try {
        const { stopReason } = stopSchema.parse(
          await this.acp?.call("session/prompt", {
            sessionId: this.session,
            prompt: [{ type: "text", text }],
          }),
        );
        type =
          stopReason === "cancelled" ? "turn.interrupted" : "turn.completed";
      } catch (error) {
        type = "turn.failed";
        if (!this.ended.signal.aborted && error instanceof Error)
          this.screen.say(`The turn failed: ${error.message}`);
      }
      this.screen.flush();
      // The end of the session says it all.
      if (this.ended.signal.aborted) break;
      this.report("Stop", { type });
    }
    this.working = false;
  }

  private typed(text: string) {
    if (this.failed) {
      this.finish();
      return;
    }
    if (!this.ready) {
      // It is sent once the agent is there.
      if (text.trim()) this.messages.push(text);
      return;
    }
    if (this.asked) {
      this.asked.typed(text);
      return;
    }
    if (text.trim()) this.send(text);
    else this.screen.ask("> ");
  }
  private interrupt() {
    const isSecond = Date.now() - this.interrupted < QUIT_MS;
    this.interrupted = Date.now();
    if (isSecond || !this.ready) {
      this.finish();
      return;
    }
    if (this.working) {
      this.turn++;
      this.messages.length = 0;
      this.acp?.notify("session/cancel", { sessionId: this.session });
      this.asked?.cancel();
    }
    this.screen.say("Press Ctrl+C again to end the agent.");
  }
}

/**
 * `matka hosted HOME RUN PROGRAM OPTIONS`, the only program in the tmux of a
 * run that Matka hosts. The agent asks Matka for permission, so a person can
 * answer here or, if the session's owner allowed that, from elsewhere.
 */
export async function runHosted(args: readonly string[]): Promise<number> {
  const [home, id, program, text = ""] = args;
  if (!home || !program || !id || !z.uuid().safeParse(id).success) return 2;
  const options = hostOptionsSchema.parse(JSON.parse(text));
  const runs = new Runs(home);
  if (!runs.running(id)) return 2;
  const own = runs.get(id);
  if (!own) return 2;
  const host = new Host(own, options, createDaemonClient(home));
  const code = await host.start(program).catch(() => 1);
  runs.ended(own, code);
  runs.close();
  process.exit(code);
}
