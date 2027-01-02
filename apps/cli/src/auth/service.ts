import metadata from "../../package.json" with { type: "json" };
import { setTimeout as delay } from "node:timers/promises";
import {
  DEVICE_ACTIVATE_PATH,
  DEVICES_PATH,
  parseTrustedOrigin,
  type PollResponse,
} from "@matka/protocol";
import type { Result } from "../commands/registry.ts";
import { ApiError, createApi, type Api, type ApiFailure } from "./api.ts";
import { openBrowser } from "./browser.ts";
import { Store, StorageError, type Credentials } from "./store.ts";

export type Pairing = {
  userCode: string;
  verificationUri: string;
  /** Local deadline in epoch milliseconds. */
  deadline: number;
  phase: "waiting" | "retrying" | "verifying";
};
export type LoginOptions = {
  server?: string | undefined;
  open?: boolean;
  machineName: string;
  os: string;
  cliVersion: string;
  signal: AbortSignal;
  onPairing?: ((pairing: Pairing) => void) | undefined;
};
export type AuthDeps = {
  store?: Store;
  env?: NodeJS.ProcessEnv;
  api?: (server: string) => Api;
  sleep?: (ms: number, signal: AbortSignal) => Promise<unknown>;
  open?: (url: string) => void;
};

/** This computer in the repository. The published package names the real one. */
const DEFAULT_SERVER = metadata.defaultServer;
const MAX_INTERVAL = 60;

const ok = (message: string): Result => ({ code: 0, message, kind: "success" });
const info = (message: string): Result => ({ code: 0, message, kind: "info" });
const warn = (message: string): Result => ({
  code: 1,
  message,
  kind: "warning",
});
const error = (message: string): Result => ({ code: 1, message });
const cancelled = () => warn("Pairing cancelled. This machine is not paired.");

const reasons: Record<ApiFailure, string> = {
  unreachable: "could not be reached",
  unauthorized: "rejected this machine",
  redirected: "tried to redirect the request, which Matka refuses",
  rate_limited: "is limiting requests. Wait a minute and try again",
  unavailable: "is not ready to authenticate machines",
  unexpected: "sent a response this version of Matka does not understand",
};
const serverProblem = (server: string, failure: ApiFailure) =>
  `${server} ${reasons[failure]}.`;
const failureOf = (cause: unknown): ApiFailure => {
  if (cause instanceof ApiError) return cause.failure;
  throw cause;
};

/** Only an activation page on a secure or loopback origin is ever shown. */
function activationPage(value: string) {
  const url = new URL(value);
  const origin = parseTrustedOrigin(url.origin);
  return origin && value === origin + DEVICE_ACTIVATE_PATH
    ? { origin, href: value }
    : undefined;
}

export function createAuthService(deps: AuthDeps = {}) {
  const store = deps.store ?? new Store();
  const env = deps.env ?? process.env;
  const apiFor = deps.api ?? ((server: string) => createApi(server));
  const sleep =
    deps.sleep ??
    ((ms: number, signal: AbortSignal) => delay(ms, undefined, { signal }));
  const open = deps.open ?? openBrowser;

  /** Turns storage failures into their own display-safe message. */
  async function guarded(action: () => Promise<Result>): Promise<Result> {
    try {
      return await action();
    } catch (cause) {
      if (cause instanceof StorageError) return error(cause.message);
      throw cause;
    }
  }

  async function tryRevoke(server: string, token: string): Promise<boolean> {
    try {
      await apiFor(server).logout(token);
      return true;
    } catch (cause) {
      // Already invalid is as good as revoked.
      return failureOf(cause) === "unauthorized";
    }
  }
  const unconfirmed = (webOrigin: string) =>
    `Revocation could not be confirmed. Revoke this machine at ${webOrigin}${DEVICES_PATH}`;

  async function login(options: LoginOptions): Promise<Result> {
    const { signal } = options;
    const existing = await store.readCredentials();
    if (existing)
      return error(
        `This machine already has a credential for ${existing.server}. Run logout before pairing again.`,
      );
    const config = await store.ensureConfig();
    const requested =
      options.server ??
      (env["MATKA_SERVER_URL"] || (config.server ?? DEFAULT_SERVER));
    const server = parseTrustedOrigin(requested);
    if (!server)
      return error(
        "The server must be an HTTPS origin such as https://matka.example. Plain HTTP is allowed only for loopback addresses.",
      );
    const api = apiFor(server);

    let started;
    try {
      started = await api.start(
        {
          machineId: config.machineId,
          machineName: options.machineName.slice(0, 100) || "unnamed machine",
          os: options.os,
          cliVersion: options.cliVersion,
        },
        signal,
      );
    } catch (cause) {
      if (signal.aborted) return cancelled();
      return error(serverProblem(server, failureOf(cause)));
    }
    const page = activationPage(started.verificationUri);
    if (!page) return error(serverProblem(server, "unexpected"));

    const deadline = Date.now() + started.expiresIn * 1000;
    const show = (phase: Pairing["phase"]) => {
      if (!signal.aborted)
        options.onPairing?.({
          userCode: started.userCode,
          verificationUri: page.href,
          deadline,
          phase,
        });
    };
    show("waiting");
    if (options.open) open(page.href);

    const result = await waitForDecision(
      api,
      started.deviceCode,
      started.interval,
      deadline,
      signal,
      show,
    );
    if (result === "cancelled") return cancelled();
    switch (result.status) {
      case "success":
        break;
      case "denied":
        return error("The request was denied in the browser.");
      case "cancelled":
        return error("The request was cancelled. Run login to try again.");
      case "already_consumed":
        return error(
          "The approval was used, but its credential never arrived here. Run login to pair again. That replaces the lost credential.",
        );
      default:
        return error("The code expired. Run login to get a new one.");
    }

    const credentials: Credentials = {
      version: 1,
      server,
      webOrigin: page.origin,
      token: result.token,
      deviceId: result.device.id,
      expiresAt: result.tokenExpiresAt,
    };
    return finish(api, credentials, { ...config, server }, signal, show);
  }

  /** Persists a new credential, then proves that it works. */
  async function finish(
    api: Api,
    credentials: Credentials,
    config: Parameters<Store["saveConfig"]>[0],
    signal: AbortSignal,
    show: (phase: Pairing["phase"]) => void,
  ): Promise<Result> {
    const { server, token, webOrigin } = credentials;
    async function undo(message: string) {
      const revoked = await tryRevoke(server, token);
      return `${message} ${revoked ? "The new credential was revoked." : unconfirmed(webOrigin)}`;
    }
    try {
      // Another terminal may have finished pairing in the meantime.
      if (await store.readCredentials())
        throw new StorageError("Another login finished first.");
      await store.saveConfig(config);
      await store.saveCredentials(credentials);
    } catch (cause) {
      const reason =
        cause instanceof StorageError
          ? cause.message
          : "The credential could not be saved.";
      return error(await undo(reason + " This machine is not paired."));
    }
    show("verifying");
    try {
      const { device } = await api.me(token, signal);
      if (!signal.aborted)
        return ok(`Paired ${device.name} with ${server}. Access verified.`);
    } catch (cause) {
      const failure = failureOf(cause);
      if (!signal.aborted && failure !== "unauthorized")
        return warn(
          `The credential was saved but not verified: ${serverProblem(server, failure)} Run status to check again.`,
        );
      if (!signal.aborted) {
        await store.clearCredentials();
        return error(
          "The new credential was rejected. Run login to try again.",
        );
      }
    }
    await store.clearCredentials();
    return warn(await undo("Pairing cancelled."));
  }

  async function waitForDecision(
    api: Api,
    deviceCode: string,
    initialInterval: number,
    deadline: number,
    signal: AbortSignal,
    show: (phase: Pairing["phase"]) => void,
  ): Promise<PollResponse | "cancelled"> {
    let interval = initialInterval;
    for (;;) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) return { status: "expired" };
      try {
        await sleep(Math.min(interval * 1000, remaining), signal);
      } catch (cause) {
        if (!signal.aborted) throw cause;
      }
      if (signal.aborted) return "cancelled";
      if (Date.now() >= deadline) return { status: "expired" };
      let result: PollResponse;
      try {
        result = await pollOrCancel(api, deviceCode, signal);
      } catch (cause) {
        if (signal.aborted) return "cancelled";
        const failure = failureOf(cause);
        if (failure === "unexpected" || failure === "redirected") throw cause;
        // Temporary trouble: back off, but never past the server's deadline.
        interval = Math.min(interval * 2, MAX_INTERVAL);
        show("retrying");
        continue;
      }
      // Checked before cancellation, so a credential is never dropped here.
      if (result.status === "success") return result;
      if (signal.aborted) return "cancelled";
      if (result.status !== "pending" && result.status !== "slow_down")
        return result;
      interval =
        result.status === "slow_down"
          ? Math.max(interval, result.interval)
          : interval;
      show("waiting");
    }
  }

  /**
   * Cancelling returns at once. If the poll already in flight still wins a
   * credential, it is revoked in the background instead of being abandoned.
   */
  async function pollOrCancel(
    api: Api,
    deviceCode: string,
    signal: AbortSignal,
  ): Promise<PollResponse> {
    const poll = api.poll(deviceCode).then(async (result) => {
      if (signal.aborted && result.status === "success")
        await api.logout(result.token);
      return result;
    });
    let stop: (() => void) | undefined;
    const aborted = new Promise<never>((_resolve, reject) => {
      stop = () => {
        reject(new Error("cancelled"));
      };
      signal.addEventListener("abort", stop, { once: true });
    });
    try {
      return await Promise.race([poll, aborted]);
    } finally {
      poll.catch(() => undefined);
      if (stop) signal.removeEventListener("abort", stop);
    }
  }

  async function status(signal: AbortSignal): Promise<Result> {
    const credentials = await store.readCredentials();
    const override = env["MATKA_SERVER_URL"];
    if (!credentials) {
      const configured = override ?? (await store.readConfig())?.server;
      const server = configured && parseTrustedOrigin(configured);
      return info(
        `Not paired${server ? ` (server ${server})` : ""}. Run login to pair this machine.`,
      );
    }
    const { server, token, expiresAt } = credentials;
    if (override && parseTrustedOrigin(override) !== server)
      return error(
        `Paired with ${server}, but MATKA_SERVER_URL names a different server. Unset it, or run logout before pairing elsewhere.`,
      );
    try {
      const { device, credentialExpiresAt } = await apiFor(server).me(
        token,
        signal,
      );
      return ok(
        `Paired as ${device.name} with ${server}. Verified now. Access ends ${credentialExpiresAt.slice(0, 10)}.`,
      );
    } catch (cause) {
      const failure = failureOf(cause);
      if (failure !== "unauthorized")
        return warn(
          `Paired with ${server}, but not verified: ${serverProblem(server, failure)}`,
        );
      const why =
        Date.parse(expiresAt) <= Date.now()
          ? "has expired"
          : "was revoked or is no longer valid";
      return error(
        `The credential for ${server} ${why}. Run logout, then login to pair again.`,
      );
    }
  }

  async function logout(): Promise<Result> {
    const credentials = await store.readCredentials();
    if (!credentials) return info("This machine is not paired.");
    const revoked = await tryRevoke(credentials.server, credentials.token);
    await store.clearCredentials();
    return revoked
      ? ok(`Logged out of ${credentials.server}. The credential is revoked.`)
      : warn(
          `The local credential was removed. ${unconfirmed(credentials.webOrigin)}`,
        );
  }

  return {
    login: (options: LoginOptions) =>
      guarded(async () => {
        try {
          return await login(options);
        } catch (cause) {
          if (cause instanceof ApiError)
            return error(
              `Pairing stopped. The server ${reasons[cause.failure]}.`,
            );
          throw cause;
        }
      }),
    status: (signal: AbortSignal) => guarded(() => status(signal)),
    logout: () => guarded(logout),
  };
}
export type AuthService = ReturnType<typeof createAuthService>;
