import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type Server } from "node:http";
import { z } from "zod";
import type { Asked } from "./questions.ts";

/**
 * Some agents take their own question tool away from whoever hosts them. This
 * gives them one: a server for the Model Context Protocol with a single tool,
 * on this computer only, that lives as long as the agent.
 */
/** Not `ask_user`: Gemini hides every tool of that name when it is hosted. */
export const ASK_TOOL = "ask_the_user";
const MAX_BYTES = 256 * 1024;
/** An agent that waits hears this often that somebody is still asked. */
const PULSE_MS = 15_000;
/** Cursor gives up after 60 seconds. It is told to ask again before that. */
const PAUSE_MS = 50_000;
/** And has this long to do so. Meanwhile the person can still answer. */
const AGAIN_MS = 30_000;
const PAUSED = `The user has not answered yet and still sees the question. Call ${ASK_TOOL} again now with exactly the same questions to go on waiting. Do nothing else until then.`;

const callSchema = z.looseObject({
  name: z.literal(ASK_TOOL),
  arguments: z.looseObject({
    questions: z
      .array(
        z.looseObject({
          question: z.string().min(1),
          options: z
            .array(
              z.looseObject({
                label: z.string().min(1),
                description: z.string().optional(),
              }),
            )
            .max(8)
            .default([]),
          multiple: z.boolean().default(false),
        }),
      )
      .min(1)
      .max(4),
  }),
  _meta: z
    .looseObject({ progressToken: z.union([z.string(), z.number()]) })
    .optional()
    .catch(undefined),
});
const messageSchema = z.looseObject({
  id: z.union([z.string(), z.number()]).optional(),
  method: z.string(),
  params: z.looseObject({}).optional(),
});

const tool = {
  name: ASK_TOOL,
  description:
    "Ask the user one to four questions and wait for the answers. Use it whenever you need a decision, a preference or a missing detail, instead of guessing or ending your turn with a question. Offer options where you can. The user may also answer in their own words.",
  annotations: { readOnlyHint: true, openWorldHint: false },
  inputSchema: {
    type: "object",
    properties: {
      questions: {
        ...{ type: "array", minItems: 1, maxItems: 4 },
        items: {
          type: "object",
          properties: {
            question: { type: "string", description: "The whole question" },
            options: {
              ...{ type: "array", maxItems: 8 },
              items: {
                type: "object",
                properties: {
                  label: { type: "string" },
                  description: { type: "string" },
                },
                required: ["label"],
              },
            },
            multiple: {
              type: "boolean",
              description: "More than one option may be chosen",
            },
          },
          required: ["question"],
        },
      },
    },
    required: ["questions"],
  },
};

export type AskTool = {
  /** Cannot be guessed, so no other tool passes for this one. */
  name: string;
  /** For the agent's list of servers. */
  entry: object;
  close: () => void;
};

type Open = {
  key: string;
  answer: Promise<string>;
  gone: AbortController;
  /** Set while no call waits for it. */
  left?: NodeJS.Timeout | undefined;
};

/**
 * `ask` returns what `reply` made of the answers, or nothing if there are
 * none. `late` gets an answer that the agent did not come back for.
 */
export async function startAskTool(
  ask: (asked: Asked, gone: AbortSignal) => Promise<unknown>,
  late: (text: string) => void,
  times = { pauseMs: PAUSE_MS, againMs: AGAIN_MS },
): Promise<AskTool> {
  const name = `matka_${randomBytes(4).toString("hex")}`;
  const secret = `Bearer ${randomBytes(32).toString("base64url")}`;
  const isOwn = (given: string | undefined) => {
    const [a, b] = [Buffer.from(given ?? ""), Buffer.from(secret)];
    return a.length === b.length && timingSafeEqual(a, b);
  };
  let open: Open | undefined;
  /** The same question goes on. Any other one takes its place. */
  const take = (
    questions: z.infer<typeof callSchema>["arguments"]["questions"],
  ): Open => {
    const key = JSON.stringify(questions);
    if (open?.key === key) {
      clearTimeout(open.left);
      open.left = undefined;
      return open;
    }
    open?.gone.abort();
    const gone = new AbortController();
    const answer = ask(
      {
        questions: questions.map(({ question, options, multiple }) => ({
          ...{ text: question, options, multiple },
        })),
        reply: (answers) =>
          answers &&
          JSON.stringify({
            answers: questions.map(({ question }, index) => ({
              ...{ question, answer: answers[index] ?? "" },
            })),
          }),
      },
      gone.signal,
    ).then(
      (text) => (typeof text === "string" ? text : ""),
      () => "",
    );
    const one: Open = { key, answer, gone };
    open = one;
    return one;
  };
  /** Nobody waits for it now. Perhaps the agent comes back. */
  const leave = (one: Open) => {
    one.left = setTimeout(() => {
      if (open === one) open = undefined;
      let isAnswered = false;
      void one.answer.then((text) => {
        isAnswered = text !== "";
        if (isAnswered) late(text);
      });
      setImmediate(() => {
        if (!isAnswered) one.gone.abort();
      });
    }, times.againMs).unref();
  };
  const server: Server = createServer((request, response) => {
    const end = (status: number) => {
      response.writeHead(status).end();
    };
    if (!isOwn(request.headers.authorization)) {
      end(401);
      return;
    }
    if (request.method !== "POST") {
      end(405);
      return;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    request.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BYTES) request.destroy();
      else chunks.push(chunk);
    });
    request.on("end", () => {
      let json: unknown;
      try {
        json = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        end(400);
        return;
      }
      const parsed = messageSchema.safeParse(json);
      if (!parsed.success) {
        end(400);
        return;
      }
      const { id, method, params } = parsed.data;
      if (id === undefined) {
        end(202);
        return;
      }
      const answer = (body: object) => {
        response
          .writeHead(200, { "content-type": "application/json" })
          .end(JSON.stringify({ jsonrpc: "2.0", id, ...body }));
      };
      if (method === "initialize") {
        answer({
          result: {
            protocolVersion: params?.["protocolVersion"] ?? "2025-06-18",
            capabilities: { tools: {} },
            serverInfo: { name: "matka", version: "1" },
          },
        });
        return;
      }
      if (method === "ping") {
        answer({ result: {} });
        return;
      }
      if (method === "tools/list") {
        answer({ result: { tools: [tool] } });
        return;
      }
      const call =
        method === "tools/call" ? callSchema.safeParse(params) : undefined;
      if (!call?.success) {
        answer({
          error: call
            ? { code: -32602, message: "These are no questions." }
            : { code: -32601, message: "Method not found" },
        });
        return;
      }
      const { questions } = call.data.arguments;
      const token = call.data._meta?.progressToken;
      // A stream, so that nobody takes the silence of a person for an error.
      response.writeHead(200, {
        ...{ "content-type": "text/event-stream", "cache-control": "no-store" },
      });
      const send = (message: object) =>
        response.write(
          `event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", ...message })}\n\n`,
        );
      let progress = 0;
      const pulse = () => {
        if (token === undefined) response.write(": waiting\n\n");
        else
          send({
            method: "notifications/progress",
            params: { progressToken: token, progress: ++progress },
          });
      };
      pulse();
      const pulsing = setInterval(pulse, PULSE_MS);
      const one = take(questions);
      let isOver = false;
      const finish = (text: string) => {
        if (isOver) return;
        isOver = true;
        clearInterval(pulsing);
        clearTimeout(pausing);
        send({ id, result: { content: [{ type: "text", text }] } });
        response.end();
      };
      // With progress an agent waits as long as it takes.
      const pausing = setTimeout(
        () => {
          leave(one);
          finish(PAUSED);
        },
        token === undefined ? times.pauseMs : 2 ** 31 - 1,
      );
      response.on("close", () => {
        if (isOver) return;
        isOver = true;
        clearInterval(pulsing);
        clearTimeout(pausing);
        leave(one);
      });
      void one.answer.then((text) => {
        if (isOver) return;
        if (open === one) open = undefined;
        finish(text || "The user did not answer.");
      });
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  // It must not keep the host alive.
  server.unref();
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no address");
  const { port } = address;
  return {
    name,
    entry: {
      ...{ type: "http", name, url: `http://127.0.0.1:${String(port)}/mcp` },
      headers: [{ name: "Authorization", value: secret }],
    },
    close: () => {
      clearTimeout(open?.left);
      open?.gone.abort();
      server.closeAllConnections();
      server.close();
    },
  };
}
