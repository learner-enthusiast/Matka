import type { DatabaseHandle } from "@matka/db";
import type { ConnectionView } from "@matka/protocol";
import { createClient } from "@matka/trpc/client";
import type { Browser } from "playwright-core";
import { startPostgres } from "../src/postgres.ts";
import type { Coordinator } from "./coordinator.ts";
import {
  createPerson,
  deletePerson,
  fillIn,
  launchBrowser,
  signIn,
  type Person,
} from "./people.ts";
import { API, Stack } from "./stack.ts";
import { sleep } from "./world-client.ts";

type Api = ReturnType<typeof createClient>;
export type Someone = {
  name: string;
  api: Api;
  /** Connects an agent the way its setup steps say. */
  connect: (agent: Coordinator, connection: ConnectionView) => Promise<void>;
  /** The same, but the person declines. Only where somebody asks. */
  refuse?: Someone["connect"];
};
/** The server under test, and people who can use it. */
export type Site = {
  real: string;
  simulated: string;
  database: DatabaseHandle;
  person: (name: string) => Promise<Someone>;
  bridge: Stack["bridge"];
  logs: () => string;
  restart: () => Promise<void>;
  close: () => Promise<Record<string, unknown>>;
};
const url = API + "/mcp";

/** The shipped server, with people of the Clerk development instance. */
export async function clerkSite(run: string): Promise<Site> {
  const stack = new Stack(run);
  stack.mcp = true;
  let browser: Browser | undefined;
  const people: Person[] = [];
  const connections: (() => Promise<unknown>)[] = [];
  const close = async () => {
    // Each one has a client at Clerk, which must not stay.
    const removed = await Promise.allSettled(connections.map((end) => end()));
    await browser?.close();
    const users = await Promise.allSettled(people.map(deletePerson));
    return {
      ...(await stack.close()),
      connections: removed.map(({ status }) => status),
      testUsers: users.map(({ status }) => status),
    };
  };
  try {
    await stack.start();
    browser = await launchBrowser();
  } catch (error) {
    await close();
    throw error;
  }
  const opened = browser;
  return {
    real: "Clerk development accounts and OAuth sign-in by the agents, the compiled server",
    simulated: "the model's words. The machines are namespaces of one computer",
    database: stack.database,
    async person(name) {
      const person = await createPerson(opened, name, run);
      people.push(person);
      await signIn(person, "/agents");
      const { page } = person;
      const api = createClient(API + "/trpc", () =>
        page.evaluate(() => {
          const { Clerk } = window as unknown as {
            Clerk: { session: { getToken: () => Promise<string> } };
          };
          return Clerk.session.getToken();
        }),
      );
      connections.push(async () => {
        for (const { id, state } of (await api.connections.list.query()).items)
          if (state === "active")
            await api.connections.revoke.mutate({ connectionId: id });
      });
      const answer =
        (button: "Allow" | "Deny"): Someone["connect"] =>
        async (agent, { oauthClientId: clientId, scopes }) => {
          await agent.configure({ url, scopes, clientId });
          await agent.signIn(async (address) => {
            const tab = await person.context.newPage();
            tab.setDefaultTimeout(30_000);
            await tab.goto(address).catch(() => undefined);
            const choice = tab.getByRole("button", {
              name: button,
              exact: true,
            });
            const form = tab.locator("input[name=identifier]");
            await choice.or(form).first().waitFor();
            // A development instance does not know the dashboard's sign-in on
            // its own pages, so it asks for one the first time.
            if (await form.isVisible())
              await fillIn(person, tab, () => choice.waitFor());
            await choice.click();
            await tab
              .waitForURL(/\/callback/u, { timeout: 20_000 })
              .catch(() => undefined);
            await tab.close();
          });
        };
      return { name, api, connect: answer("Allow"), refuse: answer("Deny") };
    },
    bridge: (directory) => stack.bridge(directory),
    logs: () => stack.logs.join(""),
    async restart() {
      await stack.stopServer();
      await stack.startServer();
    },
    close,
  };
}

/** The same server code with a test identity, for when Clerk is not ready. */
export async function standInSite(run: string): Promise<Site> {
  const postgres = await startPostgres(run);
  process.env["MATKA_TEST_DATABASE_URL"] = postgres.url;
  // The address is read when this loads.
  const { buildHarness, disposableDatabase } =
    await import("../../../apps/server/test/helpers/harness.ts");
  const { database, cleanup } = await disposableDatabase();
  const harness = buildHarness(database, { pollIntervalSeconds: 1 });
  let server = await harness.listen({}, 4_000);
  return {
    real: "the server's code over HTTP in the lab's own process",
    simulated:
      "who people are, and OAuth: the agents got a token from the lab. The model's words. The machines are namespaces of one computer",
    database,
    person: (name) =>
      Promise.resolve({
        ...{ name, api: harness.human(name) },
        connect: (agent, { oauthClientId: clientId, scopes }) =>
          agent.configure({
            ...{ url, scopes, clientId },
            token: harness.oauth.token({ subject: name, clientId, scopes }),
          }),
      }),
    bridge: (directory) => new Stack(run).bridge(directory),
    logs: () => harness.logs.lines.join("\n"),
    async restart() {
      await server.close();
      server = await harness.listen({}, 4_000);
      // A new process would have forgotten how often each agent has asked for
      // something. This is still the old one, so its minute has to pass.
      await sleep(60_000);
    },
    async close() {
      await server.close();
      await cleanup();
      return postgres.remove();
    },
  };
}
