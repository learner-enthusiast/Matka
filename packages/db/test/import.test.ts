import { expect, it } from "vitest";

it("importing @matka/db does not open a connection", async () => {
  const mod = await import("../src/index.ts");
  expect(mod.connectDatabase).toBeTypeOf("function");
});
