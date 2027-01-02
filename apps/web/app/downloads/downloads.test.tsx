// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import Downloads from "./page";

vi.hoisted(() => {
  window.matchMedia = (media) => ({
    ...{ media, matches: false, onchange: null },
    ...{ addListener: vi.fn(), removeListener: vi.fn() },
    ...{ addEventListener: vi.fn(), removeEventListener: vi.fn() },
    dispatchEvent: () => false,
  });
  window.ResizeObserver = class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const release = (
  version: string,
  date: string,
  file = `matka-v${version}.apk`,
) => ({
  ...{ tag_name: `v${version}`, draft: false, published_at: date },
  ...{ html_url: `https://github.com/r/${version}`, body: "- Faster inbox" },
  target_commitish: "b136cc9".padEnd(40, "0"),
  assets: [
    {
      ...{ name: file, size: 41_000_000, digest: `sha256:${version}` },
      browser_download_url: `https://github.com/d/${file}`,
    },
  ],
});
const npm = {
  "dist-tags": { latest: "0.1.1" },
  versions: { "0.0.0-stage": {}, "0.1.0": {}, "0.1.1": {} },
  time: { "0.1.0": "2027-01-02T10:00:00Z", "0.1.1": "2027-01-03T10:00:00Z" },
};
function answers(github: unknown) {
  vi.stubGlobal("fetch", (url: string) =>
    Promise.resolve(
      url.includes("npmjs")
        ? Response.json(npm)
        : github
          ? Response.json(github)
          : new Response("", { status: 403 }),
    ),
  );
}

test("offers the newest app and lists every version, newest first", async () => {
  answers([
    release("0.1.0", "2027-01-04T10:00:00Z"),
    release("0.2.0", "2027-01-05T10:00:00Z"),
    release("0.3.0", "2027-01-06T10:00:00Z", "only-a-bundle.aab"),
  ]);
  render(await Downloads());
  expect(
    screen
      .getByRole("button", { name: "Download for Android" })
      .getAttribute("href"),
  ).toBe("https://github.com/d/matka-v0.2.0.apk");
  expect(
    screen
      .getAllByRole("heading", { level: 3 })
      .map(({ textContent }) => textContent),
  ).toEqual([
    "Android app 0.2.0",
    "Android app 0.1.0",
    "Command line 0.1.1",
    "Command line 0.1.0",
  ]);
  expect(screen.getByText("Broken")).toBeDefined();
  expect(
    screen.getAllByRole("img", {
      name: "Download version 0.1.0 on your phone",
    }),
  ).toHaveLength(1);
  expect(
    screen.getAllByRole("link", { name: "b136cc9" })[0]?.getAttribute("href"),
  ).toMatch(/\/commit\/b136cc90+$/u);
});

test("still offers the command line when GitHub does not answer", async () => {
  answers(undefined);
  render(await Downloads());
  expect(screen.getByText(/could not be loaded from GitHub/u)).toBeDefined();
  expect(screen.getByText("npm install -g matka-cli")).toBeDefined();
});
