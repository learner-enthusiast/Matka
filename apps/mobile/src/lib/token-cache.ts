import * as SecureStore from "expo-secure-store";
import { tokenCache as clerkCache } from "@clerk/expo/token-cache";

/**
 * Clerk's own cache in the phone's encrypted store. It also notes the names it
 * used, because the store cannot list them and all of them must be erasable.
 */
const NAMES = "matka.token-names";
const names = async (): Promise<string[]> => {
  const stored = await SecureStore.getItemAsync(NAMES).catch(() => null);
  return stored ? stored.split(" ") : [];
};

let writing: Promise<unknown> = Promise.resolve();
/** One change after the other, or a name could get lost. */
const inOrder = <T>(change: () => Promise<T>): Promise<T> => {
  const next = writing.then(change, change);
  writing = next.catch(() => undefined);
  return next;
};
let closed = false;

export const tokenCache = {
  getToken: async (key: string) =>
    closed ? null : ((await clerkCache?.getToken(key)) ?? null),
  saveToken: (key: string, token: string) =>
    inOrder(async () => {
      if (closed) return;
      const known = await names();
      if (!known.includes(key))
        await SecureStore.setItemAsync(NAMES, [...known, key].join(" "));
      await clerkCache?.saveToken(key, token);
    }),
  clearToken: (key: string) => inOrder(() => SecureStore.deleteItemAsync(key)),
};

/** Erases every token. Nothing is saved afterwards until the app restarts. */
export function eraseTokens(): Promise<void> {
  closed = true;
  return inOrder(async () => {
    for (const key of await names()) await SecureStore.deleteItemAsync(key);
    await SecureStore.deleteItemAsync(NAMES);
  });
}
