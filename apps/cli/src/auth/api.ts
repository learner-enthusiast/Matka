import {
  apiErrorSchema,
  deviceMeResponseSchema,
  endRunResponseSchema,
  ingestResponseSchema,
  logoutResponseSchema,
  renewResponseSchema,
  type RenewRequest,
  paths,
  pollResponseSchema,
  receivedMessagesSchema,
  registerResponseSchema,
  remoteResponseSchema,
  reportResponseSchema,
  startResponseSchema,
  type EndRunRequest,
  type IngestRequest,
  type RegisterRequest,
  type RemoteRequest,
  type ReportRequest,
  type StartRequest,
} from "@matka/protocol";
import type { z } from "zod";

export type ApiFailure =
  | "unreachable"
  | "unauthorized"
  | "redirected"
  | "rate_limited"
  | "unavailable"
  | "unexpected";

/** Carries a category only. Response bodies and causes are never retained. */
export class ApiError extends Error {
  readonly failure: ApiFailure;
  /** The server understood the request and refused what it contained. */
  readonly rejected: boolean;
  /** How long the server asked to wait. */
  readonly retryAfterMs: number | undefined;
  constructor(
    failure: ApiFailure,
    details: { rejected?: boolean; retryAfterMs?: number | undefined } = {},
  ) {
    super(failure);
    this.failure = failure;
    this.rejected = details.rejected ?? false;
    this.retryAfterMs = details.retryAfterMs;
  }
}

const MAX_RESPONSE = 65_536;

const MAX_RETRY_AFTER_MS = 3_600_000;

/** Seconds or an HTTP date. Bounded, so a bad value cannot stop delivery. */
function retryAfter(response: Response): number | undefined {
  const value = response.headers.get("retry-after");
  if (!value) return undefined;
  const ms = /^\d+$/u.test(value)
    ? Number(value) * 1000
    : Date.parse(value) - Date.now();
  return ms > 0 ? Math.min(ms, MAX_RETRY_AFTER_MS) : undefined;
}

async function readBounded(response: Response): Promise<string> {
  const decoder = new TextDecoder();
  let text = "";
  for await (const chunk of response.body ?? []) {
    text += decoder.decode(chunk, { stream: true });
    if (text.length > MAX_RESPONSE) throw new ApiError("unexpected");
  }
  return text + decoder.decode();
}

export function createApi(
  server: string,
  { request = fetch, timeoutMs = 10_000 } = {},
) {
  async function call<T>(
    path: string,
    schema: z.ZodType<T>,
    init: { body?: object; token?: string; signal?: AbortSignal; get?: true },
  ): Promise<T> {
    const timeout = AbortSignal.timeout(timeoutMs);
    let response: Response;
    let text: string;
    try {
      response = await request(new URL(path, server), {
        method: init.get ? "GET" : "POST",
        // Never follow: a redirect could carry a secret to another origin.
        redirect: "manual",
        signal: init.signal ? AbortSignal.any([timeout, init.signal]) : timeout,
        headers: {
          Accept: "application/json",
          ...(init.body ? { "Content-Type": "application/json" } : {}),
          ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
        },
        ...(init.body ? { body: JSON.stringify(init.body) } : {}),
      });
      if (
        response.type === "opaqueredirect" ||
        (response.status >= 300 && response.status < 400)
      ) {
        await response.body?.cancel();
        throw new ApiError("redirected");
      }
      text = await readBounded(response);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError("unreachable");
    }
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      throw new ApiError(
        response.status >= 500 ? "unavailable" : "unexpected",
        { retryAfterMs: retryAfter(response) },
      );
    }
    const failure = apiErrorSchema.safeParse(body).data?.error;
    if (failure === "unauthorized" && response.status === 401)
      throw new ApiError("unauthorized");
    const wait = { retryAfterMs: retryAfter(response) };
    if (failure === "rate_limited") throw new ApiError("rate_limited", wait);
    if (response.status >= 500) throw new ApiError("unavailable", wait);
    if (failure === "invalid_request" || failure === "payload_too_large")
      throw new ApiError("unexpected", { rejected: true });
    const parsed = schema.safeParse(body);
    if (failure || !parsed.success) throw new ApiError("unexpected");
    return parsed.data;
  }

  return {
    start: (body: StartRequest, signal: AbortSignal) =>
      call(paths.start, startResponseSchema, { body, signal }),
    // No caller signal: once sent, a poll may redeem the approval, so its
    // answer must be seen even if the user cancels.
    poll: (deviceCode: string) =>
      call(paths.poll, pollResponseSchema, { body: { deviceCode } }),
    me: (token: string, signal?: AbortSignal) =>
      call(paths.me, deviceMeResponseSchema, {
        get: true,
        token,
        ...(signal ? { signal } : {}),
      }),
    ingest: (token: string, body: IngestRequest, signal: AbortSignal) =>
      call(paths.events, ingestResponseSchema, { token, body, signal }),
    endRun: (token: string, body: EndRunRequest, signal: AbortSignal) =>
      call(paths.endRun, endRunResponseSchema, { token, body, signal }),
    remote: (token: string, body: RemoteRequest, signal: AbortSignal) =>
      call(paths.remote, remoteResponseSchema, { token, body, signal }),
    register: (token: string, body: RegisterRequest, signal: AbortSignal) =>
      call(paths.interventions, registerResponseSchema, {
        ...{ token, body, signal },
      }),
    report: (token: string, body: ReportRequest, signal: AbortSignal) =>
      call(paths.report, reportResponseSchema, { token, body, signal }),
    messages: (token: string, runId: string, signal: AbortSignal) =>
      call(paths.messages, receivedMessagesSchema, {
        ...{ token, signal, body: { v: 1, runId } },
      }),
    renew: (token: string, body: RenewRequest) =>
      call(paths.renew, renewResponseSchema, { token, body }),
    logout: (token: string) =>
      call(paths.logout, logoutResponseSchema, { token }),
  };
}
export type Api = ReturnType<typeof createApi>;
