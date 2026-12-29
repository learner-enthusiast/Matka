import { createServer, type ServerResponse } from "node:http";
import { once } from "node:events";
import { appendFileSync, existsSync } from "node:fs";
import { join } from "node:path";

/** Only there when a server outside takes part. */
const bridge = join(process.env["LAB_ROOT"] ?? "/nowhere", "bridge");

/** Each API has its own place for how hard the model should think. */
function effortOf(body: Record<string, unknown>): string | undefined {
  const effort = (key: string) =>
    (body[key] as { effort?: unknown } | null | undefined)?.effort;
  const found =
    effort("output_config") ?? effort("reasoning") ?? body["reasoning_effort"];
  return typeof found === "string" ? found : undefined;
}

/** What the scripted model does next. No real model is ever contacted. */
export type Step =
  | { text: string }
  | { tool: string; input: Record<string, unknown>; namespace?: string }
  | { hang: true }
  /** The API refuses the request. */
  | { error: true };
export type ModelRequest = {
  at: number;
  api: "messages" | "responses" | "contents";
  tools: string[];
  /** The newest `LAB:name` marker and how many tool results follow it. */
  marker: string | undefined;
  /** The message that contains the marker, as JSON. */
  prompt: string;
  results: number;
  raw: string;
};
type Json = Record<string, unknown>;
const list = (value: unknown): Json[] =>
  Array.isArray(value) ? (value as Json[]) : [];
/** What Google's API calls a tool result. */
const isAnswer = (part: Json) => part["functionResponse"] !== undefined;
/** A step as Google's API sends it, whole or as the only event of a stream. */
function answerAsGoogle(response: ServerResponse, step: Step, stream: boolean) {
  const part =
    "tool" in step
      ? { functionCall: { name: step.tool, args: step.input } }
      : { text: "text" in step ? step.text : "working" };
  const body = JSON.stringify({
    candidates: [
      {
        ...{ index: 0, content: { role: "model", parts: [part] } },
        ...("hang" in step ? {} : { finishReason: "STOP" }),
      },
    ],
    usageMetadata: {
      ...{ promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 },
    },
  });
  response.writeHead(200, {
    "content-type": stream ? "text/event-stream" : "application/json",
  });
  response.write(stream ? `data: ${body}\n\n` : body);
  if (!("hang" in step)) response.end();
}
function sse(response: ServerResponse, events: Json[]) {
  for (const event of events)
    response.write(
      `event: ${String(event["type"])}\ndata: ${JSON.stringify(event)}\n\n`,
    );
}

export async function startModel(script: (request: ModelRequest) => Step) {
  const requests: ModelRequest[] = [];
  let serial = 0;
  const server = createServer((request, response) => {
    void (async () => {
      let raw = "";
      for await (const chunk of request) raw += String(chunk);
      const path = (request.url ?? "").split("?")[0] ?? "";
      const api = path.endsWith("/messages")
        ? "messages"
        : path.endsWith("/responses")
          ? "responses"
          : /:(?:streamG|g)enerateContent$/u.test(path)
            ? "contents"
            : undefined;
      if (!api || request.method !== "POST") {
        response.writeHead(path.endsWith("/count_tokens") ? 200 : 404, {
          "content-type": "application/json",
        });
        response.end(
          path.endsWith("/count_tokens") ? '{"input_tokens":1}' : "{}",
        );
        return;
      }
      const body = JSON.parse(raw) as Json;
      const items = list(
        body[
          { messages: "messages", responses: "input", contents: "contents" }[
            api
          ]
        ],
      );
      const find = (item: Json) =>
        [...JSON.stringify(item).matchAll(/LAB:(\w+)/gu)].at(-1)?.[1];
      const isResult = (item: Json) =>
        api === "messages"
          ? list(item["content"]).some((part) => part["type"] === "tool_result")
          : api === "contents"
            ? list(item["parts"]).some(isAnswer)
            : String(item["type"]).endsWith("_output");
      const prompts = items.map((item) =>
        // Codex gives a subagent its task as a message between agents.
        (item["role"] === "user" || item["type"] === "agent_message") &&
        !isResult(item)
          ? find(item)
          : undefined,
      );
      const position = prompts.reduce(
        (found, marker, index) => (marker ? index : found),
        -1,
      );
      const name = body["model"] ?? /models\/([^:]+)/u.exec(path)?.[1];
      if (existsSync(bridge) && typeof name === "string")
        appendFileSync(
          join(bridge, "models"),
          [name, effortOf(body)].filter(Boolean).join(" ") + "\n",
        );
      const seen: ModelRequest = {
        at: Date.now(),
        api,
        tools: list(body["tools"]).flatMap((tool) =>
          api === "contents"
            ? list(tool["functionDeclarations"]).map(({ name }) => String(name))
            : [String(tool["name"] ?? tool["type"])],
        ),
        marker: prompts[position],
        prompt: JSON.stringify(items[position] ?? ""),
        results: items.slice(position + 1).filter(isResult).length,
        raw,
      };
      requests.push(seen);
      const step = script(seen);
      if ("error" in step) {
        response.writeHead(400, { "content-type": "application/json" });
        response.end(
          '{"type":"error","error":{"type":"invalid_request_error","message":"lab"}}',
        );
        return;
      }
      if (api === "contents") {
        answerAsGoogle(response, step, path.includes(":stream"));
        return;
      }
      const id = `lab_${String(++serial)}`;
      response.writeHead(200, { "content-type": "text/event-stream" });
      if (api === "messages") {
        const block =
          "tool" in step
            ? {
                type: "tool_use",
                id: `toolu_${id}`,
                name: step.tool,
                input: {},
              }
            : { type: "text", text: "" };
        sse(response, [
          {
            type: "message_start",
            message: {
              id: `msg_${id}`,
              type: "message",
              role: "assistant",
              model: body["model"],
              content: [],
              stop_reason: null,
              stop_sequence: null,
              usage: { input_tokens: 1, output_tokens: 1 },
            },
          },
          { type: "content_block_start", index: 0, content_block: block },
        ]);
        if ("hang" in step) {
          sse(response, [
            {
              type: "content_block_delta",
              index: 0,
              delta: { type: "text_delta", text: "working" },
            },
          ]);
          return;
        }
        sse(response, [
          {
            type: "content_block_delta",
            index: 0,
            delta:
              "tool" in step
                ? {
                    type: "input_json_delta",
                    partial_json: JSON.stringify(step.input),
                  }
                : { type: "text_delta", text: step.text },
          },
          { type: "content_block_stop", index: 0 },
          {
            type: "message_delta",
            delta: {
              stop_reason: "tool" in step ? "tool_use" : "end_turn",
              stop_sequence: null,
            },
            usage: { output_tokens: 1 },
          },
          { type: "message_stop" },
        ]);
      } else {
        sse(response, [{ type: "response.created", response: { id } }]);
        if ("hang" in step) return;
        const item =
          "tool" in step
            ? {
                type: "function_call",
                id: `fc_${id}`,
                call_id: `call_${id}`,
                name: step.tool,
                ...(step.namespace ? { namespace: step.namespace } : {}),
                arguments: JSON.stringify(step.input),
              }
            : {
                type: "message",
                id: `msg_${id}`,
                role: "assistant",
                content: [{ type: "output_text", text: step.text }],
              };
        sse(response, [
          { type: "response.output_item.done", output_index: 0, item },
          {
            type: "response.completed",
            response: {
              id,
              usage: {
                input_tokens: 1,
                input_tokens_details: null,
                output_tokens: 1,
                output_tokens_details: null,
                total_tokens: 2,
              },
            },
          },
        ]);
      }
      response.end();
    })().catch(() => response.destroy());
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No port");
  return {
    requests,
    url: `http://127.0.0.1:${String(address.port)}`,
    close() {
      server.closeAllConnections();
      server.close();
    },
  };
}
