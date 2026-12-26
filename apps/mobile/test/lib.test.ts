import * as SecureStore from "expo-secure-store";
import type { TimelineEvent } from "@matka/protocol";
import { strictFetch, within } from "../src/lib/api";
import { readConfig } from "../src/lib/config";
import { Timeline } from "../src/lib/timeline";
import { event } from "./helpers";

const key = "pk_test_ZXhhbXBsZS5jbGVyay5hY2NvdW50cy5kZXYk";
describe("configuration", () => {
  test("accepts HTTPS and the phone's own loopback address", () => {
    expect(readConfig(key, "https://matka.example")).toMatchObject({
      trpcUrl: "https://matka.example/trpc",
      streamUrl: "https://matka.example/v1/stream",
    });
    expect(readConfig(key, undefined)).toMatchObject({
      origin: "http://127.0.0.1:4000",
    });
  });
  test.each([
    ["no key", undefined, "https://matka.example"],
    ["a secret key", "sk_test_abc", "https://matka.example"],
    ["plain HTTP in a network", key, "http://192.168.1.5:4000"],
    ["plain HTTP to the emulator's host", key, "http://10.0.2.2:4000"],
    ["a path", key, "https://matka.example/api"],
    ["credentials", key, "https://a:b@matka.example"],
    ["nonsense", key, "matka"],
  ])("refuses %s without repeating it", (_label, clerk, url) => {
    const result = readConfig(clerk, url);
    expect(typeof result).toBe("string");
    expect(result).not.toContain("sk_test_abc");
  });
});

test("a token goes nowhere else, and never with cookies", async () => {
  const fetch = jest.fn().mockResolvedValue({});
  global.fetch = fetch as typeof global.fetch;
  await strictFetch("https://matka.example", { redirect: "follow" });
  expect(fetch).toHaveBeenCalledWith("https://matka.example", {
    ...{ redirect: "error", credentials: "omit" },
  });
});

test("waiting for a token ends", async () => {
  jest.useFakeTimers();
  try {
    const waiting = within(50, new Promise(() => undefined));
    const outcome = expect(waiting).rejects.toThrow("Timed out");
    jest.advanceTimersByTime(60);
    await outcome;
  } finally {
    jest.useRealTimers();
  }
  await expect(within(50, Promise.resolve(1))).resolves.toBe(1);
});

describe("stored tokens", () => {
  const { stored } = SecureStore as unknown as { stored: Map<string, string> };
  test("all of them can be erased, and none comes back", async () => {
    const { eraseTokens, tokenCache } = jest.requireActual<
      typeof import("../src/lib/token-cache")
    >("../src/lib/token-cache");
    await Promise.all([
      tokenCache.saveToken("client", "one"),
      tokenCache.saveToken("other", "two"),
    ]);
    expect(await tokenCache.getToken("client")).toBe("one");
    await tokenCache.clearToken("other");
    expect(stored.has("other")).toBe(false);
    const late = eraseTokens();
    // Clerk may still save what it just received.
    await Promise.all([late, tokenCache.saveToken("client", "three")]);
    expect([...stored]).toEqual([]);
    expect(await tokenCache.getToken("client")).toBeNull();
  });
});

describe("timeline", () => {
  /** Like the server: newest first, by sequence, with the last one as cursor. */
  const server = (size: number) => {
    const all: TimelineEvent[] = [];
    const cursors: (string | undefined)[] = [];
    return {
      cursors,
      add: (count: number) => {
        for (let i = 0; i < count; i++) all.unshift(event(all.length + 1));
      },
      load: (cursor: string | undefined) => {
        cursors.push(cursor);
        const from = cursor
          ? all.findIndex(({ seq }) => Number(seq) < Number(cursor))
          : 0;
        const items = from < 0 ? [] : all.slice(from, from + size);
        const last = items.at(-1);
        return Promise.resolve({
          items,
          nextCursor: last && Number(last.seq) > 1 ? last.seq : null,
        });
      },
    };
  };
  const numbers = (timeline: Timeline) =>
    timeline.items.map(({ seq }) => Number(seq));
  const down = (from: number) =>
    Array.from({ length: from }, (_, i) => from - i);

  test("joins new, old and missed events without gaps or repeats", async () => {
    const { add, load, cursors } = server(5);
    const timeline = new Timeline();
    await timeline.readNew(load);
    expect(numbers(timeline)).toEqual([]);
    add(12);
    await timeline.readNew(load);
    expect(numbers(timeline)).toEqual([12, 11, 10, 9, 8]);
    await timeline.readOlder(load);
    await timeline.readOlder(load);
    expect(numbers(timeline)).toEqual(down(12));
    expect(timeline.more).toBe(false);
    // More than a page happened while the phone was away.
    add(13);
    await timeline.readNew(load);
    expect(numbers(timeline)).toEqual(down(25));
    // Old pages are not read again.
    cursors.length = 0;
    add(1);
    await timeline.readNew(load);
    expect(cursors).toEqual([undefined]);
    expect(numbers(timeline)).toEqual(down(26));
  });
  test("a failure in the middle changes nothing", async () => {
    const { add, load } = server(5);
    const timeline = new Timeline();
    add(3);
    await timeline.readNew(load);
    add(20);
    let calls = 0;
    await expect(
      timeline.readNew((cursor) =>
        ++calls === 2 ? Promise.reject(new Error("cut")) : load(cursor),
      ),
    ).rejects.toThrow("cut");
    expect(numbers(timeline)).toEqual([3, 2, 1]);
    await timeline.readNew(load);
    expect(numbers(timeline)).toEqual(down(23));
  });
  test("reading both ways at once keeps the order", async () => {
    const { add, load } = server(4);
    const timeline = new Timeline();
    add(10);
    await timeline.readNew(load);
    add(2);
    await Promise.all([timeline.readNew(load), timeline.readOlder(load)]);
    expect(numbers(timeline)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
  });
});
