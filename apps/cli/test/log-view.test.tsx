import { randomUUID } from "node:crypto";
import { cleanup, render } from "ink-testing-library";
import { afterEach, expect, onTestFinished, test, vi } from "vitest";
import { LogStore } from "../src/logs/store.ts";
import { LogView } from "../src/ui/log-view.tsx";
import { temporaryHome } from "./helpers.ts";

afterEach(cleanup);

test("the view follows one run, stands still on request, and closes", async () => {
  const home = temporaryHome();
  const store = new LogStore(home);
  onTestFinished(() => {
    store.close();
  });
  const [run, other] = [randomUUID(), randomUUID()];
  for (const id of [run, other]) {
    store.keep(id, { columns: 80, rows: 24 });
    store.claim(id, "r", process.pid);
  }
  const print = (id: string, text: string) => {
    store.append(id, "r", { text, received: text.length, generation: 1 });
  };
  print(run, "draft\r\u001b[Kfirst line\r\n");
  print(other, "other run\r\n");
  const onClose = vi.fn();
  const { lastFrame, stdin } = render(
    <LogView run={run} home={home} onClose={onClose} />,
  );
  const shows = (text: string) =>
    vi.waitFor(
      () => {
        expect(lastFrame()).toContain(text);
      },
      { timeout: 5_000 },
    );
  await shows("first line");
  await shows("Nothing is sent.");
  expect(lastFrame()).not.toMatch(/draft|other run/u);

  stdin.write(" ");
  await shows("Paused");
  print(run, "second line\r\n");
  await new Promise((resolve) => setTimeout(resolve, 900));
  expect(lastFrame()).not.toContain("second line");
  stdin.write(" ");
  await shows("second line");
  await shows("Following");

  expect(onClose).not.toHaveBeenCalled();
  stdin.write("q");
  await vi.waitFor(() => {
    expect(onClose).toHaveBeenCalledOnce();
  });
});
