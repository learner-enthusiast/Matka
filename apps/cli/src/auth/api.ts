import {
  apiErrorSchema,
  deviceMeResponseSchema,
  logoutResponseSchema,
  paths,
  pollResponseSchema,
  startResponseSchema,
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
  constructor(failure: ApiFailure) {
    super(failure);
    this.failure = failure;
  }
}

const MAX_RESPONSE = 65_536;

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
      throw new ApiError(response.status >= 500 ? "unavailable" : "unexpected");
    }
    const failure = apiErrorSchema.safeParse(body).data?.error;
    if (failure === "unauthorized" && response.status === 401)
      throw new ApiError("unauthorized");
    if (failure === "rate_limited") throw new ApiError("rate_limited");
    if (response.status >= 500) throw new ApiError("unavailable");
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
    logout: (token: string) =>
      call(paths.logout, logoutResponseSchema, { token }),
  };
}
export type Api = ReturnType<typeof createApi>;
