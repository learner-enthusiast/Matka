// Speaks the Agent Client Protocol like a real agent, with a script instead
// of a model. ACP_DIALECT is how that agent describes a command.
import { appendFileSync } from "node:fs";
import { createInterface } from "node:readline";

const dialect = process.env.ACP_DIALECT;
const SESSION = process.env.ACP_SESSION;
const log = (entry) =>
  appendFileSync(process.env.ACP_LOG, JSON.stringify(entry) + "\n");
const send = (message) =>
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");
const update = (body) =>
  send({
    method: "session/update",
    params: { sessionId: SESSION, update: body },
  });
const models =
  dialect === "cursor"
    ? ["auto[]", "grok-4.6[effort=medium,fast=false]"]
    : ["auto", "other"];
const offered = process.env.ACP_BARE
  ? {}
  : {
      modes: {
        currentModeId: "agent",
        availableModes: [{ id: "agent" }, { id: "https://acp.example#plan" }],
      },
      models: {
        currentModelId: models[0],
        availableModels: models.map((modelId) => ({ modelId })),
      },
    };
let serial = 0;
const waiting = new Map();
const ask = (params) =>
  new Promise((resolve) => {
    const id = `q${String(++serial)}`;
    waiting.set(id, resolve);
    send({ id, method: "session/request_permission", params });
  });

/** As the real programs sent it. See docs/agent-capabilities.md. */
const describe = (command) =>
  ({
    grok: { title: `Execute \`${command}\``, rawInput: { command } },
    cursor: { title: `\`${command}\`` },
    copilot: { title: command, rawInput: { command, commands: ["x"] } },
    antigravity: { title: command, rawInput: { CommandLine: command } },
    gemini: { title: command, content: [], locations: [] },
  })[dialect];

async function turn(text) {
  const [verb, ...rest] = text.split(" ");
  const command = rest.join(" ");
  if (verb === "hang") return new Promise((resolve) => (turn.stop = resolve));
  if (verb !== "run" && verb !== "vague") {
    update({
      sessionUpdate: "agent_message_chunk",
      content: { type: "text", text: `heard ${text}\u001b]0;title\u0007\n` },
    });
    return "end_turn";
  }
  const toolCallId = `call\n${String(++serial)}`;
  const shown = {
    ...{ toolCallId, kind: "execute", status: "pending" },
    ...(verb === "vague" ? { title: "Something" } : describe(command)),
  };
  // Cursor names the command only here.
  update({
    ...{ sessionUpdate: "tool_call", ...shown },
    ...(dialect === "cursor" && verb === "run"
      ? { rawInput: { command } }
      : {}),
  });
  const { outcome } = await ask({
    sessionId: SESSION,
    toolCall: shown,
    options: [
      { optionId: "always", name: "Always", kind: "allow_always" },
      { optionId: "once", name: "Once", kind: "allow_once" },
      { optionId: "no", name: "No", kind: "reject_once" },
    ],
  });
  log({ command, outcome });
  if (outcome.outcome === "cancelled") return "cancelled";
  const ran = outcome.optionId === "once";
  update({
    ...{ sessionUpdate: "tool_call_update", toolCallId },
    status: ran ? "completed" : "failed",
  });
  return "end_turn";
}

log({ args: process.argv.slice(2), hosted: process.env.MATKA_HOSTED });
createInterface({ input: process.stdin })
  .on("line", async (line) => {
    const { id, method, params, result } = JSON.parse(line);
    if (!method) {
      waiting.get(id)?.(result);
      return;
    }
    if (method === "session/cancel") {
      turn.stop?.("cancelled");
      return;
    }
    if (method === "initialize") send({ id, result: { protocolVersion: 1 } });
    else if (method === "session/new" && process.env.ACP_LOCKED)
      send({ id, error: { code: -32000, message: "Sign in first" } });
    else if (method === "session/new")
      send({ id, result: { sessionId: SESSION, ...offered } });
    else if (method === "session/load") {
      log({ load: params.sessionId, cwd: params.cwd });
      await turn("the past");
      send({ id, result: offered });
    } else if (["session/set_mode", "session/set_model"].includes(method)) {
      log({ set: params.modeId ?? params.modelId });
      send({ id, result: {} });
    } else if (method === "session/prompt") {
      const [{ text }] = params.prompt;
      log({ prompt: text });
      send({ id, result: { stopReason: await turn(text) } });
    } else send({ id, error: { code: -32601, message: "Method not found" } });
  })
  .on("close", () => process.exit(0));
