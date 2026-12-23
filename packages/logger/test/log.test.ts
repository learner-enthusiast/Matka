import { it, expect, vi } from "vitest";
import { log } from "../src/index.ts";
it("allows only valid port metadata", () => {
  const write = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  try {
    const metadata = { port: 4000, token: "secret" };
    log("listening", metadata);
    log("listener failed", { ...metadata, port: NaN });
    expect(write.mock.calls.map(([line]) => line)).toEqual([
      '{"event":"listening","port":4000}' + "\n",
      '{"event":"listener failed"}' + "\n",
    ]);
  } finally {
    write.mockRestore();
  }
});
