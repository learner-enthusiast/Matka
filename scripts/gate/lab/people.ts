import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { existsSync, readdirSync } from "node:fs";
import { createClerkClient } from "@clerk/backend";
import {
  chromium,
  type Browser,
  type BrowserContext,
  type Page,
  type Request,
} from "playwright-core";
import { WEB } from "./stack.ts";

/** Chromium from Playwright's cache, never the person's own browser. */
function chromiumPath(): string {
  const cache = join(homedir(), ".cache/ms-playwright");
  const found = readdirSync(cache)
    .filter((name) => /^chromium-\d+$/u.test(name))
    .sort()
    .map((name) => join(cache, name, "chrome-linux64/chrome"))
    .filter(existsSync)
    .at(-1);
  if (!found) throw new Error("Playwright's Chromium is not installed");
  return found;
}
export const launchBrowser = (): Promise<Browser> =>
  chromium.launch({ executablePath: chromiumPath(), headless: true });

const clerk = () =>
  createClerkClient({
    secretKey: process.env["CLERK_SECRET_KEY"] ?? "",
    telemetry: { disabled: true },
  });

export type Person = {
  name: string;
  userId: string;
  email: string;
  password: string;
  context: BrowserContext;
  page: Page;
  errors: string[];
  /** Finished and failed requests. Without queries, which hold tokens. */
  trouble: string[];
  waiting: () => Promise<string[]>;
};

/**
 * A user of the Clerk development instance, made for this run. The address is
 * one of Clerk's documented test addresses, so no mail is ever sent.
 */
export async function createPerson(
  browser: Browser,
  name: string,
  run: string,
): Promise<Person> {
  const email = `matka-lab-${run}-${name}+clerk_test@example.com`;
  const password = "Mt!" + randomUUID();
  const { id } = await clerk().users.createUser({
    ...{ emailAddress: [email], password },
  });
  const context = await browser.newContext({
    viewport: { width: 1000, height: 800 },
    colorScheme: "dark",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message.slice(0, 200)));
  const trouble: string[] = [];
  const open = new Map<Request, number>();
  /** Clerk and the API. Pages of the dashboard are cut off by each visit. */
  const relevant = (request: Request) =>
    /clerk|:4000/u.test(new URL(request.url()).host);
  const where = (request: Request) => {
    const { host, pathname } = new URL(request.url());
    return `${request.method()} ${host}${pathname}`;
  };
  /** What the page waits for right now. */
  const waiting = async () => {
    const token = page.evaluate(async () => {
      const { Clerk } = window as unknown as {
        Clerk: { session: { getToken: () => Promise<string> } };
      };
      const began = performance.now();
      const what = await Clerk.session.getToken().then(
        (value) => (value ? "arrived" : "missing"),
        (error: unknown) => String(error).slice(0, 200),
      );
      return `${what} after ${String(Math.round(performance.now() - began))} ms`;
    });
    const late = new Promise<string>((resolve) =>
      setTimeout(resolve, 5_000, "not within 5 seconds"),
    );
    return [
      `A new token: ${await Promise.race([token, late]).catch(String)}`,
      ...[...open]
        .filter(([request]) => relevant(request))
        .map(
          ([request, began]) =>
            `Still open: ${where(request)} since ${new Date(began).toISOString()}`,
        ),
    ];
  };
  const note = (request: Request, what: string) => {
    const began = open.get(request) ?? Date.now();
    open.delete(request);
    if (relevant(request))
      trouble.push(
        `${new Date().toISOString()} ${where(request)} ${what} after ${String(Date.now() - began)} ms`,
      );
  };
  context.on("request", (request) => open.set(request, Date.now()));
  context.on("requestfinished", (request) => {
    note(request, "finished");
  });
  context.on("requestfailed", (request) => {
    note(request, request.failure()?.errorText ?? "failed");
  });
  return {
    ...{ name, userId: id, email, password, context, page, errors },
    ...{ trouble, waiting },
  };
}
export const deletePerson = async ({ userId }: Person) => {
  await clerk().users.deleteUser(userId);
};

/** Signs in on Clerk's own form, as a person does. */
export async function signIn(person: Person, path: string, page = person.page) {
  await page.goto(WEB + path);
  await fillIn(person, page, () => page.waitForURL(WEB + path));
}
/** Fills in the form that is open. `arrived` waits for what comes after it. */
export async function fillIn(
  person: Person,
  page: Page,
  arrived: () => Promise<unknown>,
) {
  await page.locator("input[name=identifier]").fill(person.email);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.locator("input[name=password]:visible").fill(person.password);
  // Clerk refuses a code that is typed before it was asked to send one.
  const sent = page
    .waitForResponse((response) => /prepare_\w+_factor/u.test(response.url()))
    .catch(() => undefined);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  const code = page.locator("input[autocomplete=one-time-code]");
  const done = arrived().then(() => true);
  const inTime = await Promise.race([
    done,
    code
      .first()
      .waitFor()
      .then(() => false),
  ]);
  if (inTime) return;
  await sent;
  // Clerk's documented code for test addresses.
  await code.first().pressSequentially("424242");
  await done;
}
