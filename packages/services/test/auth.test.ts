import { models } from "@matka/db";
import { afterEach, expect, it, vi } from "vitest";
import { AuthService } from "../src/auth.service.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

it("asks the database once who somebody is, but verifies every token", async () => {
  const find = vi
    .spyOn(models, "findUserIdByClerkId")
    .mockImplementation((_, id) => Promise.resolve("own-" + id));
  const verify = vi.fn((token: string) =>
    Promise.resolve(token === "expired" ? undefined : token),
  );
  // Never used: what asks it is replaced above.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  const db = Object.create(null) as ConstructorParameters<
    typeof AuthService
  >[0];
  const auth = new AuthService(db, { verify });
  const human = (name: string) => ({ kind: "human", userId: "own-" + name });
  for (const name of ["ana", "ana", "ben", "ana"])
    expect(await auth.authenticateHuman(name)).toEqual(human(name));
  expect(find).toHaveBeenCalledTimes(2);
  expect(verify).toHaveBeenCalledTimes(4);
  expect(await auth.authenticateHuman("expired")).toEqual({
    kind: "anonymous",
  });
});
