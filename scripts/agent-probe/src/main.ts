import { parseArgs } from "node:util";
import { agents } from "./events.ts";
import { inspect, MAX_INPUT_BYTES, type Rejection } from "./inspect.ts";
import { appendReport, createReportDirectory, readKey } from "./report.ts";

/**
 * Development-only hook. It never writes to stdout or stderr and always exits
 * 0, which both agents define as "no decision", whatever goes wrong.
 *
 *   main.ts --init DIR
 *   main.ts --agent claude_code|codex --event NAME --report DIR
 */
const INPUT_DEADLINE_MS = 1_000;

type Input = { text: string } | { rejected: Rejection };

async function readInput(): Promise<Input> {
  const chunks: Buffer[] = [];
  let size = 0;
  const deadline = new Promise<Input>((resolve) => {
    setTimeout(() => {
      resolve({ rejected: "timeout" });
    }, INPUT_DEADLINE_MS);
  });
  const input = (async (): Promise<Input> => {
    for await (const chunk of process.stdin) {
      const bytes: unknown = chunk;
      if (!Buffer.isBuffer(bytes)) continue;
      size += bytes.length;
      if (size > MAX_INPUT_BYTES) return { rejected: "too_large" };
      chunks.push(bytes);
    }
    return { text: Buffer.concat(chunks).toString("utf8") };
  })();
  return Promise.race([input, deadline]);
}

const { values } = parseArgs({
  options: {
    init: { type: "string" },
    agent: { type: "string" },
    event: { type: "string" },
    report: { type: "string" },
  },
  strict: false,
});

if (typeof values.init === "string") {
  createReportDirectory(values.init);
} else {
  try {
    const agent = agents.find((name) => name === values.agent);
    const { event, report } = values;
    if (agent && typeof event === "string" && typeof report === "string") {
      const key = readKey(report);
      const input = await readInput();
      appendReport(
        report,
        "rejected" in input
          ? { at: new Date().toISOString(), agent, event, ...input }
          : inspect(input.text, { agent, event, key }),
      );
    }
  } catch {
    // Reporting is best effort. The agent must never notice a failure.
  }
  // Do not wait for a stdin that stays open.
  process.exit(0);
}
