// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { docs, markdownOf, pathOf } from "../content";
import { Commands, TwoWays } from "./Copy";
import { Markdown } from "./docs/Markdown";
import { find } from "./docs/find";
import { idOf, searchIndex, sectionsOf } from "./docs/sections";
import { GET as llms } from "./llms.txt/route";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const clipboard = () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  return writeText;
};

test("every link between the guides leads to a page and heading", () => {
  const targets = new Set(
    docs.flatMap((doc) => [
      pathOf(doc),
      ...sectionsOf(doc.body).map(
        ({ heading }) => `${pathOf(doc)}#${idOf(heading)}`,
      ),
    ]),
  );
  const links = docs.flatMap((doc) =>
    [...markdownOf(doc).matchAll(/\]\((\/docs[^)]*)\)/gu)].map(
      ([, link]) => link ?? "",
    ),
  );
  expect(links.length).toBeGreaterThan(10);
  expect(links.filter((link) => !targets.has(link))).toEqual([]);
});

test("the search finds a command and ranks titles first", () => {
  const index = searchIndex();
  expect(find(index, "privacy")[0]?.href).toBe("/docs/privacy");
  expect(find(index, "EACCES").map(({ page }) => page)).toContain(
    "Troubleshooting",
  );
  expect(find(index, "matka-cli share yes").length).toBeGreaterThan(0);
  expect(find(index, "no-such-thing")).toEqual([]);
  expect(find(index, "")).toHaveLength(docs.length);
});

test("copies a command without the note behind it", async () => {
  const writeText = clipboard();
  render(<Commands text={"matka-cli login  # open the link\nmatka setup"} />);
  fireEvent.click(screen.getByRole("button", { name: "Copy matka-cli login" }));
  expect(writeText).toHaveBeenCalledWith("matka-cli login");
  expect(await screen.findByText("Copied")).toBeDefined();
});

test("says so when the browser does not allow copying", async () => {
  vi.stubGlobal("navigator", {});
  render(<Commands text="matka-cli login" />);
  fireEvent.click(screen.getByRole("button"));
  expect(await screen.findByText("Could not copy")).toBeDefined();
});

test("offers the agent's way first and the same task by hand", () => {
  render(<TwoWays prompt="Install it for me" commands="npm install" />);
  expect(screen.getByText("Install it for me")).toBeDefined();
  fireEvent.click(screen.getByRole("tab", { name: "By hand" }));
  expect(screen.getByText("npm install")).toBeDefined();
});

test("shows foreign Markdown without running or linking anything unsafe", () => {
  const { container } = render(
    <Markdown
      text={'<img src=x onerror="a()">\n\n[bad](javascript:alert(1))'}
    />,
  );
  expect(container.querySelector("img, a")).toBeNull();
});

test("lists every guide for agents", async () => {
  const text = await llms().text();
  for (const { slug } of docs) expect(text).toContain(`/docs/${slug}.md`);
});
