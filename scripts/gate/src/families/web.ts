import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { join, resolve } from "node:path";
import { eq, schema } from "@matka/db/testing";
import { paths, type InterventionRequest } from "@matka/protocol";
import { build } from "esbuild";
import fc from "fast-check";
import type { Locator, Page } from "playwright-core";
import { device } from "../../../../apps/server/test/helpers/device.ts";
import {
  buildHarness,
  disposableDatabase,
} from "../../../../apps/server/test/helpers/harness.ts";
import { launchBrowser } from "../../lab/people.ts";
import { check, same, type Family } from "../family.ts";

const web = resolve(import.meta.dirname, "../../../../apps/web");
const entry = `
import { createRoot } from "react-dom/client";
import { createClient } from "@matka/trpc/client";
import { LiveProvider } from "./app/Live";
import { SessionsView } from "./app/sessions/Sessions";
import { SessionView } from "./app/sessions/[id]/Session";
import { AgentsView } from "./app/agents/Agents";
import { eventData } from "@matka/client";
let root;
window.gate = {
  show(origin, token, { session, agents }) {
    root?.unmount();
    root = createRoot(document.getElementById("content"));
    const api = createClient(origin + "/trpc", async () => token);
    root.render(<LiveProvider url={origin + "${paths.stream}"} getToken={async () => token}>
      {agents ? <AgentsView api={api} /> : session ? <SessionView api={api} id={session} /> : <SessionsView api={api} />}
    </LiveProvider>);
  },
  async parse(bytes, cuts) {
    const all = new Uint8Array(bytes);
    const marks = [0, ...cuts, all.length];
    const body = new ReadableStream({ start(controller) {
      for (let i = 1; i < marks.length; i++) controller.enqueue(all.slice(marks[i - 1], marks[i]));
      controller.close();
    } });
    const found = [];
    for await (const data of eventData(body)) found.push(data);
    return found;
  },
};`;
/** The page's own code and styles, without Next.js and Clerk around them. */
async function bundle() {
  const { outputFiles } = await build({
    stdin: { contents: entry, resolveDir: web, loader: "tsx" },
    ...{ bundle: true, write: false, format: "iife", jsx: "automatic" },
    define: { "process.env.NODE_ENV": '"production"', "process.env": "{}" },
    logLevel: "error",
    // Links only need to be links here, and the sign-in is passed in.
    plugins: [
      {
        name: "link",
        setup(on) {
          const parts: Record<string, string> = {
            "next/link": `import { jsx } from "react/jsx-runtime"; export default (props) => jsx("a", props);`,
            "@clerk/nextjs": `export const useAuth = () => { throw new Error("Not used here"); };`,
          };
          const filter = /^(next\/link|@clerk\/nextjs)$/;
          on.onResolve({ filter }, ({ path }) => ({ path, namespace: "part" }));
          on.onLoad({ filter: /.*/, namespace: "part" }, ({ path }) => ({
            contents: parts[path] ?? "",
            resolveDir: web,
          }));
        },
      },
    ],
  });
  const styles = join(web, ".next/static/css");
  const css = readdirSync(styles)
    .map((name) => readFileSync(join(styles, name), "utf8"))
    .join("\n");
  return `<!doctype html><html lang="en" class="dark"><head><meta charset="utf-8"><title>Matka</title><style>${css}</style></head><body><main id="content" class="p-4"></main><script>${(outputFiles[0]?.text ?? "").replaceAll("</script", "<\\/script")}</script></body></html>`;
}

const visible = (max: number) =>
  fc.oneof(
    fc.string({ minLength: 1, maxLength: max }),
    fc
      .string({ unit: "grapheme", minLength: 1, maxLength: max })
      .filter((text) => !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(text)),
    fc.constantFrom(
      "<img src=x onerror=alert(1)>",
      "</pre><script>window.hit=1</script>",
      "a\nb\n  c",
      "x".repeat(max),
      "&lt;b&gt;",
      "مرحبا",
      "日本語 テスト",
    ),
  );
const text = visible(200).filter((value) => value.trim() !== "");
const answer = fc.record({
  kind: fc.constant("answer"),
  what: fc.constantFrom(
    "permission",
    "permission",
    "deny-only",
    "question",
    "reply",
  ),
  detail: text,
  options: fc.uniqueArray(
    fc
      .string({ minLength: 1, maxLength: 20 })
      .filter((label) => label.trim() !== ""),
    { maxLength: 3 },
  ),
  action: fc.constantFrom("approve", "deny"),
  typed: fc.oneof(text, fc.constantFrom("  padded  ", "two\nlines")),
  keyboard: fc.boolean(),
  outcome: fc.constantFrom(
    "handed_off",
    "uncertain",
    "closed",
    "received",
    "none",
  ),
});
const status = fc.record({
  kind: fc.constant("status"),
  events: fc.array(
    fc.constantFrom(
      "prompt.submitted",
      "turn.completed",
      "turn.failed",
      "turn.interrupted",
    ),
    { minLength: 1, maxLength: 5 },
  ),
  end: fc.constantFrom(
    "no",
    "session",
    "unshared",
    "expired",
    "daemon_stopped",
  ),
  hoursAgo: fc.integer({ min: 0, max: 30 }),
});
const bytes = fc.record({
  kind: fc.constant("stream-bytes"),
  data: fc.array(
    fc
      .string({ unit: "grapheme", minLength: 1, maxLength: 20 })
      .filter((value) => !/[\r\n]/u.test(value) && value.trimStart() === value),
    { minLength: 1, maxLength: 5 },
  ),
  ending: fc.constantFrom("\n", "\r\n"),
  cuts: fc.array(fc.nat({ max: 200 }), { maxLength: 6 }),
});
const layout = fc.record({
  kind: fc.constant("layout"),
  width: fc.integer({ min: 320, max: 1_400 }),
  what: fc.constantFrom("permission", "question", "reply"),
  detail: text,
  confirming: fc.boolean(),
});
const second = fc.record({
  kind: fc.constant("answered-elsewhere"),
  first: fc.constantFrom("approve", "deny"),
  then: fc.constantFrom("approve", "deny"),
  how: fc.constantFrom("other-page", "machine", "expired"),
  detail: text,
});

/** One page of Chromium that shows parts of the dashboard. */
export async function browserPage() {
  const html = await bundle();
  // A real address, because browsers treat made-up responses differently.
  const site = createServer((_, response) => {
    response.setHeader("content-type", "text/html");
    response.end(html);
  }).listen(0, "127.0.0.1");
  await once(site, "listening");
  const home = `http://127.0.0.1:${String((site.address() as AddressInfo).port)}`;
  const browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: { width: 1_000, height: 900 },
  });
  const page: Page = await context.newPage();
  page.setDefaultTimeout(8_000);
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("dialog", (dialog) => {
    problems.push("A dialog opened");
    void dialog.dismiss();
  });
  const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
  const load = async () => {
    await page.setViewportSize({ width: 1_000, height: 900 });
    await page.goto(home + "/sessions");
    await page.addScriptTag({ path: axe });
  };
  let origin = "";
  /** Shows a part of the dashboard to one person. */
  const show = (
    token: string,
    part: { session?: string | undefined; agents?: boolean } = {},
  ) =>
    page.evaluate(
      ([server, bearer, what]) => {
        window.history.replaceState(null, "", "/sessions");
        (
          window as unknown as {
            gate: { show: (...args: unknown[]) => void };
          }
        ).gate.show(server, bearer, what);
      },
      [origin, token, part] as const,
    );
  const accessible = async () => {
    const violations = await page.evaluate(async () => {
      const { axe: tool } = window as unknown as {
        axe: {
          run: (options: object) => Promise<{
            violations: { id: string; nodes: { html: string }[] }[];
          }>;
        };
      };
      const { violations: all } = await tool.run({
        runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
      });
      return all.map(({ id, nodes }) =>
        `${id} ${nodes[0]?.html ?? ""}`.slice(0, 300),
      );
    });
    same(violations, [], "Accessibility");
  };

  /** Nothing scrolls sideways, and targets are large enough. */
  const fits = async (within: Locator) => {
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    check(wide <= 0, `Scrolls sideways by ${String(wide)}`);
    const small = await within
      .locator("button, input, textarea, a, summary")
      .evaluateAll(
        (all) =>
          all
            .map((item) =>
              (item.closest("label") ?? item).getBoundingClientRect(),
            )
            .filter(({ width: w, height: h }) => (w < 24 || h < 24) && h > 0)
            .length,
      );
    // Links inside a sentence are exempt from the minimum size.
    const links = await within.locator("p a").count();
    check(small <= links, "A target is smaller than 24 pixels");
  };
  return {
    ...{ home, page, load, show, accessible, fits },
    async start(server: string) {
      origin = server;
      await load();
      if (problems.length) throw new Error(problems.join("\n"));
    },
    /** The next scenario starts from a page of its own after a failure. */
    async guarded(work: () => Promise<void> | undefined) {
      try {
        await work();
        same(problems, [], "Errors in the page");
        check(
          !(await page.evaluate(() => "hit" in window)),
          "Text ran as code",
        );
      } catch (error) {
        problems.length = 0;
        await page.unrouteAll();
        await load();
        throw error;
      }
    },
    async close() {
      await browser.close();
      site.close();
    },
  };
}

export const webFamily: Family = {
  id: "web",
  title:
    "Dashboard in Chromium: live updates, answers, words and accessibility",
  minimum: 1_000,
  environment:
    "The dashboard's own components and styles in Chromium, against the server app over real HTTP and a real event stream with PostgreSQL. Next.js and Clerk are left out here and covered by the live lab.",
  database: true,
  async open() {
    const { database, cleanup } = await disposableDatabase();
    const site = await browserPage();
    const { home, page, accessible, fits } = site;
    const harness = buildHarness(database, {}, home);
    const server = await harness.listen();
    await site.start(server.origin);
    let n = 0;
    let owner = "";
    let mine!: Awaited<ReturnType<typeof device>>;
    const show = async (session?: string) => {
      await site.show(`human.${owner}`, { session });
      await page.getByText("Live", { exact: true }).waitFor();
    };
    /** Another person regularly, so lists stay short and limits are kept. */
    const prepare = async () => {
      if (n++ % 20) return;
      owner = `web${String(n)}`;
      mine = await device(harness, owner);
      await mine.remote(true);
      await show();
    };
    const requestOf = (
      what: string,
      detail: string,
      options: readonly string[] = [],
    ): InterventionRequest =>
      what === "question"
        ? {
            kind: "question",
            questions: [
              {
                text: detail,
                options: options.map((label) => ({ label })),
                multiple: false,
              },
            ],
          }
        : what === "reply"
          ? { kind: "reply" }
          : {
              kind: "permission",
              category: "shell",
              detail,
              allowed: what === "deny-only" ? ["deny"] : ["approve", "deny"],
            };
    const ask = async (
      what: string,
      detail: string,
      options?: readonly string[],
    ) => {
      const runId = await mine.run(what === "reply" ? "codex" : "claude_code");
      const { id } = await mine.ask({
        runId,
        request: requestOf(what, detail, options),
      });
      if (what === "reply")
        await page
          .locator("summary", { hasText: "can take a message" })
          .click();
      return { id, runId };
    };
    const rowOf = async (id: string) =>
      (
        await database.db
          .select()
          .from(schema.pendingInputs)
          .where(eq(schema.pendingInputs.id, id))
      )[0];
    const card = page.getByRole("article");
    const press = async (name: string, keyboard = false) => {
      const button = card.getByRole("button", { name, exact: true });
      if (keyboard) {
        await button.focus();
        await page.keyboard.press("Enter");
      } else await button.click();
    };
    const settle = async (runId: string) => {
      await mine.end(runId);
      await show();
    };
    const said: Record<string, RegExp> = {
      handed_off: /^Passed to (Claude Code|Codex)\. Follow/u,
      uncertain: /It may or may not have reached/u,
      closed: /It did not reach/u,
      received: /The machine has it/u,
      none: /^Saved\. Waiting for the machine/u,
    };
    const oracles: Record<string, (input: never) => Promise<void>> = {
      async answer({
        what,
        detail,
        options,
        action,
        typed,
        keyboard,
        outcome,
      }: {
        what: string;
        detail: string;
        options: string[];
        action: string;
        typed: string;
        keyboard: boolean;
        outcome: string;
      }) {
        const { id, runId } = await ask(what, detail, options);
        // It appears by itself, exactly as it was asked and as text only.
        await card.first().waitFor();
        same(await card.count(), 1, "Cards");
        if (what === "question")
          same(await card.locator("legend").textContent(), detail, "Question");
        else if (what !== "reply")
          same(await card.locator("pre").textContent(), detail, "Command");
        let expected: object;
        if (what === "question" || what === "reply") {
          await card.getByRole("textbox").fill(typed);
          await press(
            what === "reply" ? "Send message" : "Send answer",
            keyboard,
          );
          expected =
            what === "reply"
              ? { kind: "reply", text: typed }
              : { kind: "question", answers: [typed] };
        } else {
          const approve = action === "approve" && what !== "deny-only";
          if (what === "deny-only")
            same(
              await card.getByRole("button", { name: /Approve/u }).count(),
              0,
              "Approval",
            );
          if (approve) {
            await press("Approve…", keyboard);
            same(
              (await rowOf(id))?.status,
              "waiting",
              "Approved with one click",
            );
            await press("Approve", keyboard);
          } else await press("Deny", keyboard);
          expected = {
            kind: "permission",
            action: approve ? "approve" : "deny",
          };
        }
        await card.getByText(said["none"] ?? "").waitFor();
        const row = await rowOf(id);
        same(
          row?.answer?.metadata?.["decision"],
          expected,
          "The stored answer",
        );
        if (outcome !== "none") {
          await mine.report({ id, outcome: "received" });
          if (outcome === "closed")
            await mine.report({ id, outcome, reason: "session_moved_on" });
          else if (outcome !== "received")
            await mine.report({ id, outcome: outcome as "handed_off" });
          await card.getByText(said[outcome] ?? "").waitFor();
        }
        await settle(runId);
      },
      async "answered-elsewhere"({
        first,
        then,
        how,
        detail,
      }: {
        first: "approve" | "deny";
        then: string;
        how: string;
        detail: string;
      }) {
        const { id, runId } = await ask("permission", detail);
        await card.first().waitFor();
        // This page does not hear of what happens next.
        await page.route("**" + paths.stream, (route) => route.abort());
        await page.route("**/trpc/interventions.list**", (route) =>
          route.abort(),
        );
        if (how === "other-page")
          await harness.human(owner).interventions.decide.mutate({
            id,
            sessionId: runId,
            decision: { kind: "permission", action: first },
          });
        else if (how === "machine")
          await mine.report({
            id,
            outcome: "closed",
            reason: "answered_locally",
          });
        else
          await database.db
            .update(schema.pendingInputs)
            .set({
              createdAt: new Date(Date.now() - 60_000),
              expiresAt: new Date(Date.now() - 1_000),
            })
            .where(eq(schema.pendingInputs.id, id));
        if (await card.getByRole("button", { name: "Deny" }).count()) {
          if (then === "approve") {
            await press("Approve…");
            await press("Approve");
          } else await press("Deny");
          const words =
            how === "machine"
              ? /It was answered on the machine/u
              : how === "expired"
                ? /Nobody answered in time/u
                : first === then
                  ? /^Saved/u
                  : /only the first answer counts/u;
          await card.getByText(words).waitFor();
        }
        const row = await rowOf(id);
        same(
          row?.answer?.decision ?? null,
          how === "other-page" ? first : null,
          "The stored answer",
        );
        await page.unroute("**" + paths.stream);
        await page.unroute("**/trpc/interventions.list**");
        await settle(runId);
      },
      async status({
        events,
        end,
        hoursAgo,
      }: {
        events: string[];
        end: string;
        hoursAgo: number;
      }) {
        const id = randomUUID();
        const start = Date.now() - hoursAgo * 3_600_000;
        const at = (index: number) => new Date(start + index).toISOString();
        const words: Record<string, string> = {
          "prompt.submitted": "working",
          "turn.completed": "idle",
          "turn.failed": "failed",
          "turn.interrupted": "interrupted",
        };
        const list = [
          {
            id: randomUUID(),
            seq: "1",
            occurredAt: at(0),
            status: "idle",
            event: { type: "tracking.started" },
          },
          ...events.map((type, index) => ({
            id: randomUUID(),
            seq: String(index + 2),
            occurredAt: at(index + 1),
            status: words[type],
            event: { type },
          })),
          ...(end === "session"
            ? [
                {
                  id: randomUUID(),
                  seq: String(events.length + 2),
                  occurredAt: at(events.length + 1),
                  status: "ended",
                  event: { type: "session.ended" },
                },
              ]
            : []),
        ];
        const result = await mine.call(paths.events, {
          v: 1,
          run: { id, agent: "codex", agentSessionId: id, startedAt: at(0) },
          events: list,
        });
        same(result.http, 200, "Stored");
        if (!["no", "session"].includes(end)) await mine.end(id, end);
        const row = page
          .getByRole("region", { name: "All sessions" })
          .getByRole("listitem")
          .filter({ hasText: id.slice(-8) });
        const last = events.at(-1) === "prompt.submitted" ? "Working" : "Idle";
        const expected =
          end === "session"
            ? /Ended/u
            : end !== "no"
              ? /No longer shared/u
              : hoursAgo > 0
                ? new RegExp(
                    `Unknown\\. Last known as ${last.toLowerCase()}`,
                    "u",
                  )
                : new RegExp(last, "u");
        await row.getByText(expected).first().waitFor();
      },
      async "stream-bytes"({
        data,
        ending,
        cuts,
      }: {
        data: string[];
        ending: string;
        cuts: number[];
      }) {
        const all = [
          ...Buffer.from(
            data
              .map((item) => `data: ${item}${ending}${ending}`)
              .join(`: note${ending}`),
          ),
        ];
        const marks = cuts.map((cut) => cut % all.length).sort((a, b) => a - b);
        const found = await page.evaluate(
          ([list, at]) =>
            (
              window as unknown as {
                gate: { parse: (...args: unknown[]) => Promise<string[]> };
              }
            ).gate.parse(list, at),
          [all, marks] as const,
        );
        same(found, data, "Events");
      },
      async layout({
        width,
        what,
        detail,
        confirming,
      }: {
        width: number;
        what: string;
        detail: string;
        confirming: boolean;
      }) {
        await page.setViewportSize({ width, height: 900 });
        const { runId } = await ask(what, detail, ["First", "Second"]);
        await card.first().waitFor();
        if (what === "permission" && confirming) {
          await press("Approve…");
          same(
            await page.evaluate(() => document.activeElement?.textContent),
            "Go back",
            "Focus",
          );
        }
        await fits(card);
        await accessible();
        await page.setViewportSize({ width: 1_000, height: 900 });
        await settle(runId);
      },
    };
    return {
      examples: [
        // A long word in a question made the page scroll sideways.
        {
          ...{ kind: "layout", width: 1_280, what: "question" },
          ...{ detail: "x".repeat(200), confirming: true },
        },
      ],
      scenarios: fc.oneof(
        { weight: 5, arbitrary: answer },
        { weight: 2, arbitrary: second },
        { weight: 3, arbitrary: status },
        { weight: 2, arbitrary: bytes },
        { weight: 3, arbitrary: layout },
      ),
      async run(scenario) {
        const oracle = oracles[scenario.kind];
        if (!oracle) throw new Error("No oracle");
        await prepare();
        await site
          .guarded(() => oracle(scenario as unknown as never))
          .catch((error: unknown) => {
            n = 0;
            throw error;
          });
      },
      async close() {
        await site.close();
        await server.close();
        await cleanup();
      },
    };
  },
};
