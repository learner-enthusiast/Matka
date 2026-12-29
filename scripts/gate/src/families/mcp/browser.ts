import type { ConnectionView, McpScope, MessageView } from "@matka/protocol";
import { MCP_RESOURCE } from "../../../../../apps/server/test/helpers/mcp.ts";
import { mcpScopes } from "@matka/protocol";
import fc from "fast-check";
import type { Page } from "playwright-core";
import { check, same, type Family } from "../../family.ts";
import { browserPage } from "../web.ts";
import {
  allScopes,
  everything,
  nothing,
  toolsFor,
  world,
  type Access,
} from "./world.ts";

const optional = allScopes.filter((one) => one !== "matka:connection:read");
const name = fc.oneof(
  fc
    .string({ unit: "grapheme", minLength: 1, maxLength: 40 })
    .filter(
      (text) =>
        text.trim() === text &&
        text !== "" &&
        text.length <= 80 &&
        !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(text),
    ),
  fc.constantFrom(
    ...["<img src=x onerror=alert(1)>", "x".repeat(80), "Planner", "مساعد"],
  ),
);
const access = fc.record({
  all: fc.constantFrom(false, false, false, true),
  device: fc.constantFrom("no", "now", "later"),
  session: fc.boolean(),
});
const create = fc.record({
  kind: fc.constant("create"),
  name,
  client: fc.constantFrom("claude_code", "codex", "other"),
  days: fc.constantFrom(7, 30, 90, 365),
  scopes: fc.subarray(optional),
  access,
  keyboard: fc.boolean(),
});
const change = fc.record({
  kind: fc.constant("change"),
  name,
  from: fc.subarray(optional),
  to: fc.subarray(optional),
  access,
  /** What happens elsewhere before this page saves. */
  meanwhile: fc.constantFrom(
    ...["nothing", "nothing", "nothing", "revoked", "provider down", "offline"],
  ),
});
const revoke = fc.record({
  kind: fc.constant("revoke"),
  names: fc.uniqueArray(name, { minLength: 1, maxLength: 3 }),
  which: fc.nat({ max: 2 }),
  sure: fc.constantFrom(true, true, false),
  already: fc.boolean(),
});
const inbox = fc.record({
  kind: fc.constant("inbox"),
  texts: fc.array(
    fc.oneof(
      fc
        .string({ unit: "grapheme", minLength: 1, maxLength: 60 })
        .filter(
          (text) =>
            text.trim() !== "" &&
            !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(text) &&
            !/^\s*[$/]matka/iu.test(text),
        ),
      fc.constantFrom(
        ...["<script>window.hit=1</script>", "two\n  lines", "x".repeat(500)],
      ),
    ),
    { minLength: 1, maxLength: 3 },
  ),
  fetched: fc.integer({ min: 0, max: 3 }),
  stop: fc.boolean(),
});
const layout = fc.record({
  kind: fc.constant("agents-layout"),
  width: fc.integer({ min: 320, max: 1_400 }),
  name,
  client: fc.constantFrom("claude_code", "codex", "other"),
  view: fc.constantFrom("list", "new", "change", "revoke"),
  scopes: fc.subarray(optional),
});
type Choice = { all: boolean; device: string; session: boolean };

export const mcpBrowser: Family = {
  id: "mcp-browser",
  title: "The page for connected agents and mailboxes in Chromium",
  minimum: 1_500,
  environment:
    "The dashboard's own components and styles in Chromium, the server over real HTTP with PostgreSQL, and the official MCP client to see what a change really did. Next.js and Clerk are left out here and covered by the live lab.",
  database: true,
  async open() {
    const site = await browserPage();
    const the = await world(undefined, site.home);
    await site.start(the.server.origin);
    const { page } = site;
    const { harness } = the;
    const { oauth } = harness;
    const sessionOf = new Map<string, string>();
    const person = async () => {
      const { owner, machines } = the.person();
      const [machine] = machines;
      if (!machine) throw new Error("No machine");
      let runId = sessionOf.get(owner);
      if (!runId) {
        runId = await machine.run();
        sessionOf.set(owner, runId);
      }
      return { owner, machine, runId, api: harness.human(owner) };
    };
    const agentsPage = async (owner: string) => {
      await site.show(`human.${owner}`, { agents: true });
      await page.getByRole("button", { name: "Connect an agent" }).waitFor();
    };
    const accessOf = (
      { all, device, session }: Choice,
      deviceId: string,
      runId: string,
    ): Access => ({
      allDevices: all,
      devices:
        device === "no" ? [] : [{ deviceId, futureRuns: device === "later" }],
      sessionIds: session ? [runId] : [],
    });
    const set = (label: string | RegExp, on: boolean, within: Scope) =>
      within
        .getByRole("checkbox", {
          name: label,
          exact: typeof label === "string",
        })
        .setChecked(on);
    /** Everything in the form, from any state. */
    const fill = async (
      form: Scope,
      scopes: readonly string[],
      choice: Choice,
    ) => {
      for (const one of optional)
        await set(mcpScopes[one], scopes.includes(one), form);
      same(
        await form.getByText(/run commands without asking you/u).count(),
        scopes.includes("matka:inputs:approve") ? 1 : 0,
        "The warning about approving",
      );
      same(
        await form.getByText(/start agents without asking you/u).count(),
        scopes.includes("matka:agents:start") ? 1 : 0,
        "The warning about starting",
      );
      await form.getByRole("radio", { name: "Only what I choose" }).check();
      await set(/^All sessions shared so far/u, choice.device !== "no", form);
      if (choice.device !== "no")
        await set(/^Also sessions/u, choice.device === "later", form);
      await set(/^Claude/u, choice.session, form);
      if (choice.all)
        await form.getByRole("radio", { name: /^Everything I share/u }).check();
    };
    /** What a client that signs in now can do. */
    const verify = async (
      owner: string,
      view: ConnectionView | undefined,
      scopes: readonly string[],
      wanted: Access,
      runId: string,
    ) => {
      check(view, "There is no connection");
      const own = ["matka:connection:read", ...scopes].sort();
      same([...view.scopes].sort(), own, "Stored scopes");
      same(view.access, wanted, "Stored access");
      same(
        [
          ...([...oauth.applications.values()].find(
            ({ clientId }) => clientId === view.oauthClientId,
          )?.scopes ?? []),
        ].sort(),
        own,
        "Scopes at the provider",
      );
      const { client, call } = await the.signIn(
        oauth.token({
          ...{ subject: owner, clientId: view.oauthClientId },
          scopes: allScopes,
        }),
      );
      const { tools } = await client.listTools();
      same(tools.map((one) => one.name).sort(), toolsFor(own), "Tools");
      if (own.includes("matka:sessions:read")) {
        const { error } = await call("get_session", { sessionId: runId });
        const reached =
          wanted.allDevices ||
          wanted.devices.length > 0 ||
          wanted.sessionIds.length > 0;
        same(error, reached ? undefined : "NOT_FOUND", "The session");
      }
    };
    const card = (title: string) =>
      page.getByRole("listitem").filter({
        has: page.getByRole("heading", { name: title, exact: true }),
      });

    const oracles: Record<string, (input: never) => Promise<void>> = {
      async create(input: {
        name: string;
        client: ConnectionView["clientKind"];
        days: number;
        scopes: McpScope[];
        access: Choice;
        keyboard: boolean;
      }) {
        const { owner, machine, runId, api } = await person();
        await agentsPage(owner);
        const { items: before } = await api.connections.list.query();
        await page.getByRole("button", { name: "Connect an agent" }).click();
        const form = page.getByRole("form", { name: "Connect an agent" });
        await form.getByRole("textbox", { name: "Name" }).fill(input.name);
        await form.getByLabel("Program").selectOption(input.client);
        await form.getByLabel("Ends after").selectOption(String(input.days));
        await fill(form, input.scopes, input.access);
        const button = form.getByRole("button", { name: "Create connection" });
        if (input.keyboard) {
          await button.focus();
          await page.keyboard.press("Enter");
        } else await button.click();
        await card(input.name).waitFor();
        const { items } = await api.connections.list.query();
        same(items.length, before.length + 1, "Connections");
        const view = items.find(({ id }) => !before.some((o) => o.id === id));
        same([view?.name, view?.clientKind], [input.name, input.client], "It");
        const lasts =
          Date.parse(view?.expiresAt ?? "") - Date.parse(view?.createdAt ?? "");
        same(Math.round(lasts / 86_400_000), input.days, "Days");
        await verify(
          ...([owner, view, input.scopes] as const),
          accessOf(input.access, machine.deviceId, runId),
          runId,
        );
        // The way to connect it is there, for exactly this connection.
        const steps = await card(input.name).locator("pre").allTextContents();
        const text = steps.join("\n");
        for (const part of [view?.oauthClientId ?? "?", MCP_RESOURCE])
          check(text.includes(part), "The steps lack " + part);
        for (const one of optional)
          same(text.includes(one), input.scopes.includes(one), one);
      },

      async change({
        name: title,
        from,
        to,
        access: choice,
        meanwhile,
      }: {
        name: string;
        from: McpScope[];
        to: McpScope[];
        access: Choice;
        meanwhile: string;
      }) {
        const { owner, machine, runId, api } = await person();
        const old = await the.create(owner, {
          ...{ name: title, access: nothing },
          scopes: ["matka:connection:read", ...from],
        });
        await agentsPage(owner);
        await page
          .getByRole("button", {
            name: `Change access of ${title}`,
            exact: true,
          })
          .click();
        const form = page.getByRole("form", {
          ...{ name: `Access of ${title}`, exact: true },
        });
        for (const one of optional)
          same(
            await form
              .getByRole("checkbox", { name: mcpScopes[one], exact: true })
              .isChecked(),
            from.includes(one),
            "Shown at first: " + one,
          );
        await fill(form, to, choice);
        const connectionId = old.id;
        if (meanwhile === "revoked")
          await api.connections.revoke.mutate({ connectionId });
        const { clients } = oauth;
        const update = clients.update.bind(clients);
        if (meanwhile === "provider down")
          clients.update = () => Promise.reject(new Error("canary-down"));
        const route = "**/trpc/connections.update**";
        if (meanwhile === "offline")
          await page.route(route, (one) => one.abort());
        await form.getByRole("button", { name: "Save access" }).click();
        const wanted = accessOf(choice, machine.deviceId, runId);
        const find = async () =>
          (await api.connections.list.query()).items.find(
            ({ id }) => id === connectionId,
          );
        if (meanwhile === "nothing") {
          const wider = to.some((one) => !from.includes(one));
          await card(title)
            .getByText(wider ? /connect it again/u : /^Saved\. It counts/u)
            .waitFor();
          await verify(owner, await find(), to, wanted, runId);
          return;
        }
        if (meanwhile === "revoked") {
          await card(title).waitFor({ state: "detached" });
          same((await find())?.state, "revoked", "The state");
          return;
        }
        if (meanwhile === "provider down") {
          await card(title)
            .getByText(/sign-in provider did not accept/u)
            .waitFor();
          clients.update = update;
          check(
            !(await page.locator("#content").innerText()).includes("canary"),
            "The provider's words are shown",
          );
        } else {
          await form.waitFor();
          await card(title)
            .getByText(/Cannot reach the Matka/u)
            .waitFor();
          same((await find())?.scopes.length, from.length + 1, "Not saved");
          await page.unroute(route);
        }
        // What was chosen is still there, and saving again repairs it.
        await form.getByRole("button", { name: "Save access" }).click();
        await card(title)
          .getByText(/^Saved/u)
          .waitFor();
        await verify(owner, await find(), to, wanted, runId);
      },

      async revoke({
        names,
        which,
        sure,
        already,
      }: {
        names: string[];
        which: number;
        sure: boolean;
        already: boolean;
      }) {
        const { owner, api } = await person();
        const all = [];
        for (const title of names) {
          const one = await the.agent(owner, { name: title });
          all.push(one);
        }
        const target = all[which % all.length];
        if (!target) return;
        const title = target.connection.name;
        await agentsPage(owner);
        await card(title)
          .getByRole("button", { name: `Revoke ${title}`, exact: true })
          .click();
        same(
          await page.evaluate(() => document.activeElement?.textContent),
          "Keep connection",
          "Focus",
        );
        if (already && sure)
          await api.connections.revoke.mutate({
            connectionId: target.connection.id,
          });
        await card(title)
          .getByRole("button", {
            ...{
              name: sure ? "Revoke access" : "Keep connection",
              exact: true,
            },
          })
          .click();
        if (sure) await card(title).waitFor({ state: "detached" });
        else
          await card(title)
            .getByRole("button", { name: `Revoke ${title}`, exact: true })
            .waitFor();
        for (const one of all) {
          const inside = await one.call("get_connection").then(
            ({ error }) => error === undefined,
            () => false,
          );
          same(
            inside,
            one !== target || !sure,
            "Access of " + one.connection.name,
          );
        }
      },

      async inbox({
        texts,
        fetched,
        stop,
      }: {
        texts: string[];
        fetched: number;
        stop: boolean;
      }) {
        const { owner, machine } = await person();
        const runId = await machine.run();
        const agent = await the.agent(owner, { name: "Planner" });
        const reader = await the.agent(owner);
        await site.show(`human.${owner}`, { session: runId });
        const box = page.getByRole("region", {
          name: "Messages from connected agents",
        });
        await box.getByRole("button", { name: "Allow messages" }).click();
        await box.getByRole("button", { name: "Stop messages" }).waitFor();
        for (const [index, text] of texts.entries())
          same(
            (
              await agent.call<{ message: MessageView }>("send_message", {
                ...{ sessionId: runId, text, idempotencyKey: String(index) },
              })
            ).data?.message.text,
            text,
            "Sent",
          );
        // They appear by themselves, newest first, as text only.
        const items = box.getByRole("listitem");
        await items.nth(texts.length - 1).waitFor();
        const shown = await items
          .locator("p:first-of-type")
          .evaluateAll((all) => all.map((one) => one.textContent));
        same(shown, [...texts].reverse(), "Shown text");
        if (fetched) {
          await reader.call("receive_messages", { sessionId: runId });
          await items
            .getByText(/^Fetched for the session\./u)
            .nth(texts.length - 1)
            .waitFor();
        } else if (stop) {
          await box.getByRole("button", { name: "Stop messages" }).click();
          await items
            .getByText(/^Withdrawn before/u)
            .nth(texts.length - 1)
            .waitFor();
        } else
          same(
            await items.getByText(/Nobody has read it/u).count(),
            texts.length,
            "Never shown as read",
          );
        await machine.end(runId);
      },

      async "agents-layout"({
        width,
        name: title,
        client,
        view,
        scopes,
      }: {
        width: number;
        name: string;
        client: ConnectionView["clientKind"];
        view: string;
        scopes: McpScope[];
      }) {
        const { owner } = await person();
        await the.create(owner, {
          ...{ name: title, clientKind: client, access: everything },
          scopes: ["matka:connection:read", ...scopes],
        });
        await page.setViewportSize({ width, height: 900 });
        await agentsPage(owner);
        if (view === "new")
          await page.getByRole("button", { name: "Connect an agent" }).click();
        else if (view !== "list")
          await card(title)
            .getByRole("button", {
              name:
                view === "change"
                  ? `Change access of ${title}`
                  : `Revoke ${title}`,
              exact: true,
            })
            .click();
        await site.fits(page.locator("#content"));
        await site.accessible();
        await page.setViewportSize({ width: 1_000, height: 900 });
      },
    };
    return {
      // A long name made the page scroll sideways when it was revoked.
      examples: (["list", "change", "revoke"] as const).map((view) => ({
        ...{ kind: "agents-layout" as const, width: 320, view },
        ...{ name: "x".repeat(80), client: "claude_code" as const, scopes: [] },
      })),
      scenarios: fc.oneof(
        { weight: 4, arbitrary: create },
        { weight: 4, arbitrary: change },
        { weight: 2, arbitrary: revoke },
        { weight: 3, arbitrary: inbox },
        { weight: 2, arbitrary: layout },
      ),
      async run(scenario) {
        const { owner } = await the.advance(1, 10);
        await site.guarded(async () =>
          oracles[scenario.kind]?.(scenario as never),
        );
        await the.tidy(owner);
      },
      async close() {
        await site.close();
        await the.close();
      },
    };
  },
};
type Scope = Pick<Page, "getByRole" | "getByText" | "getByLabel" | "locator">;
