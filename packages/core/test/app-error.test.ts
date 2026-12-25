import { expect, test } from "vitest";
import { AppError, toAppError } from "../src/index.ts";

test("keeps classified errors and wraps everything else", () => {
  const known = new AppError("DEVICE_NOT_FOUND");
  expect(toAppError(known)).toBe(known);
  expect(known).toMatchObject({
    code: "DEVICE_NOT_FOUND",
    message: "Device not found",
  });
  for (const cause of [new Error("secret"), "secret", null, undefined]) {
    const wrapped = toAppError(cause);
    expect(wrapped.code).toBe("INTERNAL_ERROR");
    expect(wrapped.message).not.toContain("secret");
    expect(wrapped.cause).toBe(cause);
  }
});
