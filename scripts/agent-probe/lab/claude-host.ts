import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { JsonProcess, REAL, until, type Bench, type Json } from "./bench.ts";

export const events = [
  ...["SessionStart", "UserPromptSubmit", "UserPromptExpansion"],
  ...["PreToolUse", "PermissionRequest", "PostToolUse", "PostToolUseFailure"],
  ...["Notification", "SubagentStart", "SubagentStop", "Stop", "StopFailure"],
  ...["Interrupt", "SessionEnd", "PreSkillShellCommand"],
];

export type ClaudeOptions = {
  project?: string;
  args?: string[];
  timeout?: number;
  hookFields?: Record<string, Json>;
  settings?: Json;
  host?: boolean;
  env?: Json;
};

/** A real `claude` process. Settings go through --settings, so nothing user-scoped is needed. */
export class ClaudeHost extends JsonProcess {
  readonly bench: Bench;
  constructor(bench: Bench, modelUrl: string, options: ClaudeOptions = {}) {
    const hooks = Object.fromEntries(
      events.map((event) => {
        const [command, ...args] = bench.hook(event);
        const handler = {
          type: "command",
          command,
          args,
          ...options.hookFields?.[event],
        };
        return [event, [{ hooks: [handler] }]];
      }),
    );
    const settings = join(bench.root, "settings.json");
    writeFileSync(settings, JSON.stringify({ hooks, ...options.settings }));
    super(
      "claude",
      [
        ...["-p", "--input-format", "stream-json"],
        ...["--output-format", "stream-json", "--verbose"],
        ...["--settings", settings],
        ...(options.host === false
          ? []
          : ["--permission-prompt-tool", "stdio"]),
        ...(options.args ?? []),
      ],
      options.project ?? bench.project,
      {
        ...(REAL
          ? {}
          : {
              ANTHROPIC_BASE_URL: modelUrl,
              ANTHROPIC_API_KEY: "synthetic",
            }),
        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
        ENABLE_TOOL_SEARCH: "false",
        ...options.env,
      },
    );
    this.bench = bench;
  }
  prompt(text: string) {
    this.send({
      type: "user",
      message: { role: "user", content: text },
      parent_tool_use_id: null,
    });
  }
  results = () => this.messages.filter(({ type }) => type === "result");
  async turn(text: string): Promise<Json> {
    const before = this.results().length;
    this.prompt(text);
    await until("turn " + text, () => this.results().length > before, 30_000);
    return this.results().at(-1) ?? {};
  }
  interrupt() {
    this.send({
      type: "control_request",
      request_id: "interrupt",
      request: { subtype: "interrupt" },
    });
  }
  asked = () =>
    this.messages.find(
      (message) =>
        message["type"] === "control_request" &&
        (message["request"] as Json)["subtype"] === "can_use_tool",
    );
  reply(behavior: "allow" | "deny") {
    const ask = this.asked();
    if (!ask) throw new Error("Nothing to answer");
    this.send({
      type: "control_response",
      response: {
        subtype: "success",
        request_id: ask["request_id"],
        response:
          behavior === "allow"
            ? { behavior, updatedInput: (ask["request"] as Json)["input"] }
            : { behavior, message: "Denied in lab" },
      },
    });
  }
}
