import type {
  AgentStatus,
  LifecycleEvent,
  Observation,
  ShownState,
} from "@matka/protocol";
import type { Conversation } from "../runtime/runs.ts";
import { shellsOf } from "./ancestor.ts";

const LOOK_MS = 1_000;
/** Looks in a row at which an announced command had not started. */
const LOOKS = 3;
/** For the hook that reports the end of the same turn. */
const SETTLE_MS = 3_000;

type Watched = {
  /** What ran before the first of the open commands. */
  before: ReadonlySet<number>;
  /** Commands that were announced and did not finish. */
  open: Map<string, Conversation>;
  looks: number;
};
type Options = {
  /** Undefined unless the session is known and open. */
  status: (one: Conversation) => AgentStatus | undefined;
  report: (one: Conversation, event: LifecycleEvent) => void;
  shells?: typeof shellsOf;
  lookMs?: number;
  settleMs?: number;
};
const keyOf = ({ agent, sessionId, profile }: Conversation) =>
  JSON.stringify([agent, profile, sessionId]);

/**
 * Finds out that an agent waits for its person, where none of its hooks says
 * so. It only reads: nothing here can answer a question or hold up an agent.
 */
export class Questions {
  private readonly options: Options;
  private readonly lookMs: number;
  private readonly settleMs: number;
  private readonly programs = new Map<number, Watched>();
  private readonly shown = new Map<
    string,
    { at: number; idle?: NodeJS.Timeout }
  >();
  private timer: NodeJS.Timeout | undefined;
  private isStopped = false;
  constructor(options: Options) {
    this.options = options;
    this.lookMs = options.lookMs ?? LOOK_MS;
    this.settleMs = options.settleMs ?? SETTLE_MS;
  }

  /** What the agent shows now. It repeats itself, and may arrive late. */
  state(one: Conversation, state: ShownState, at: number) {
    const key = keyOf(one);
    const before = this.shown.get(key);
    const status = this.options.status(one);
    if (status === undefined) {
      clearTimeout(before?.idle);
      this.shown.delete(key);
      return;
    }
    if (before && at < before.at) return;
    clearTimeout(before?.idle);
    const next: { at: number; idle?: NodeJS.Timeout } = { at };
    this.shown.set(key, next);
    if (state === "asking") {
      if (status !== "waiting_for_input")
        this.options.report(one, {
          type: "permission.requested",
          tool: "other",
        });
    } else if (state === "working") {
      if (status === "waiting_for_input")
        this.options.report(one, { type: "permission.answered" });
    } else if (status === "working" || status === "waiting_for_input") {
      // A turn that ended by itself is reported at the same time by a hook.
      next.idle = setTimeout(() => {
        const now = this.options.status(one);
        if (now === "working" || now === "waiting_for_input")
          this.options.report(one, { type: "turn.interrupted" });
      }, this.settleMs);
      next.idle.unref();
    }
  }

  /**
   * To be awaited before the hook is answered, because the command cannot
   * start before that.
   */
  async announced(one: Conversation, call: string, pid: number) {
    const known = this.programs.get(pid);
    if (known) {
      known.open.set(call, one);
      known.looks = 0;
      return;
    }
    const before = await (this.options.shells ?? shellsOf)(pid);
    if (!before || this.isStopped) return;
    const { open } = this.programs.get(pid) ?? { open: new Map() };
    open.set(call, one);
    this.programs.set(pid, { before: new Set(before), open, looks: 0 });
    this.schedule();
  }

  /** Whatever else the session reports can settle its commands. */
  seen({ event, toolCallId, ...one }: Observation) {
    if (!event) return;
    const isOver = /^(?:session|turn|prompt)\./u.test(event.type);
    if (!isOver && event.type !== "tool.finished") return;
    const key = keyOf(one);
    for (const [pid, { open }] of this.programs) {
      for (const [call, of] of open)
        if (keyOf(of) === key && (isOver || call === toolCallId))
          open.delete(call);
      if (!open.size) this.programs.delete(pid);
    }
  }

  stop() {
    this.isStopped = true;
    clearTimeout(this.timer);
    for (const { idle } of this.shown.values()) clearTimeout(idle);
    this.programs.clear();
  }

  private schedule() {
    if (this.timer || this.isStopped || !this.programs.size) return;
    this.timer = setTimeout(() => {
      void this.look().finally(() => {
        this.timer = undefined;
        this.schedule();
      });
    }, this.lookMs);
    this.timer.unref();
  }

  private async look() {
    for (const [pid, program] of [...this.programs]) {
      const shells = await (this.options.shells ?? shellsOf)(pid);
      if (!shells) {
        this.programs.delete(pid);
        continue;
      }
      // Its end can have been reported meanwhile.
      const one = [...program.open.values()].at(-1);
      if (!one) continue;
      const running = shells.filter((id) => !program.before.has(id));
      const status = this.options.status(one);
      if (running.length >= program.open.size) {
        program.looks = 0;
        if (status === "waiting_for_input")
          this.options.report(one, { type: "permission.answered" });
      } else if (++program.looks >= LOOKS && status === "working")
        this.options.report(one, {
          type: "permission.requested",
          tool: "Shell",
        });
    }
  }
}
