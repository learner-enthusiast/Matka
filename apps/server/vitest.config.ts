import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    setupFiles: ["./test/vitest.setup.ts"],
    testTimeout: 20_000,
    // Hooks create and remove databases, which waits for the disk.
    hookTimeout: 60_000,
  },
});
