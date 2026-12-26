import { createHash, randomBytes } from "node:crypto";
import { accountKey } from "../sync/account.ts";
import { ApiError, type Api } from "./api.ts";
import type { Credentials, Store } from "./store.ts";

/** The server decides exactly when. Asking earlier would only be refused. */
const RENEW_BEFORE_MS = 30 * 86_400_000;
const CHECK_MS = 3_600_000;

type Options = {
  store: Pick<Store, "readCredentials" | "saveCredentials">;
  api: (server: string) => Pick<Api, "renew">;
  /** Connects again with the new credential. */
  renewed: () => void;
  checkMs?: number | undefined;
};

/**
 * Replaces this machine's credential long before it ends, so pairing is needed
 * once and shared sessions go on. The new secret is made here and stored
 * before the server hears of it. Whatever breaks in between, one of the two
 * works, and repeating the request has no further effect.
 */
export class Renewal {
  private readonly options: Options;
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<void> | undefined;
  constructor(options: Options) {
    this.options = options;
  }
  start() {
    this.timer ??= setInterval(() => {
      void this.check();
    }, this.options.checkMs ?? CHECK_MS).unref();
  }
  stop() {
    clearInterval(this.timer);
  }
  /** Never throws. Whatever failed is tried again later. */
  check(): Promise<void> {
    this.running ??= this.renew()
      .catch(() => undefined)
      .finally(() => {
        this.running = undefined;
      });
    return this.running;
  }

  private async renew() {
    const { store, api, renewed } = this.options;
    const current = await store.readCredentials();
    if (!current) return;
    if (Date.parse(current.expiresAt) - Date.now() > RENEW_BEFORE_MS) return;
    const { next: known, ...credentials } = current;
    const next = known ?? "matka_dev_" + randomBytes(32).toString("base64url");
    /** Someone may have logged out or paired again meanwhile. */
    const save = async (changed: Credentials) => {
      const latest = await store.readCredentials();
      if (latest?.token !== credentials.token) return false;
      await store.saveCredentials(changed);
      return true;
    };
    if (!known && !(await save({ ...credentials, next }))) return;
    let result;
    try {
      result = await api(credentials.server).renew(credentials.token, {
        digest: createHash("sha256").update(next).digest("hex"),
      });
    } catch (error) {
      // This one will never be accepted. The next attempt makes another.
      if (error instanceof ApiError && error.rejected) await save(credentials);
      return;
    }
    if (result.status !== "renewed") return;
    const saved = await save({
      ...credentials,
      ...{ token: next, expiresAt: result.expiresAt },
      // Everything stored for this pairing stays valid.
      pairing: accountKey(credentials),
    });
    if (saved) renewed();
  }
}
