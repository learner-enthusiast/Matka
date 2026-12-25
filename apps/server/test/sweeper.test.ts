import type { Logger } from "@matka/logger";
import { expect, it, vi } from "vitest";
import { startSweeper } from "../src/realtime/sweeper.ts";

it("goes on after a failure, never overlaps, and stops", async () => {
  const warn = vi.fn();
  let running = 0;
  let most = 0;
  let calls = 0;
  const sweeper = startSweeper(
    {
      expireDue: async () => {
        most = Math.max(most, ++running);
        await new Promise((resolve) => setTimeout(resolve, 5));
        running--;
        if (++calls === 1) throw new Error("the database is away");
      },
    } as unknown as Parameters<typeof startSweeper>[0],
    { warn } as unknown as Logger,
    1,
  );
  await vi.waitFor(() => {
    expect(calls).toBeGreaterThan(3);
  });
  await sweeper.stop();
  const after = calls;
  await new Promise((resolve) => setTimeout(resolve, 30));
  expect(calls).toBe(after);
  expect(most).toBe(1);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(warn.mock.calls)).not.toContain("the database is away");
});
