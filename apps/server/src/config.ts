import { z } from "zod";
import { logLevels } from "@matka/logger";
import { parseTrustedOrigin } from "@matka/protocol";
import { redisUrlSchema } from "@matka/queue";

const postgresUrl = z
  .string()
  .min(1)
  .refine(
    (value) =>
      value.startsWith("postgresql://") || value.startsWith("postgres://"),
    "DATABASE_URL must be a PostgreSQL connection URL",
  );

const base = z.object({
  NODE_ENV: z.string().optional(),
  HOST: z.ipv4().default("127.0.0.1"),
  PORT: z
    .string()
    .regex(/^(0|[1-9]\d{0,4})$/)
    .default("4000")
    .transform(Number)
    .pipe(z.int().max(65535)),
  DATABASE_URL: postgresUrl,
  DB_MAX_RETRIES: z.coerce.number().int().min(1).max(20).default(5),
  DB_RETRY_DELAY_MS: z.coerce.number().int().min(0).max(60_000).default(2000),
  LOG_LEVEL: z.enum(logLevels).default("info"),
  /**
   * The queue between machines and apps/worker. Without it, this process
   * stores everything itself, which only development allows.
   */
  REDIS_URL: redisUrlSchema.optional(),
});

/** Both names for the local web app. Clerk works with the first. */
export const LOCAL_WEB_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
] as const;
const integer = (min: number, max: number, fallback: number) =>
  z
    .string()
    .regex(/^\d{1,6}$/)
    .default(String(fallback))
    .transform(Number)
    .pipe(z.int().min(min).max(max));

/** Accepts 32 or more random bytes as hex, base64 or base64url. */
function decodePepper(value: string): Buffer | undefined {
  const bytes = /^(?:[0-9a-f]{2})+$/iu.test(value)
    ? Buffer.from(value, "hex")
    : /^[A-Za-z0-9+/_-]+={0,2}$/u.test(value)
      ? Buffer.from(value, "base64")
      : undefined;
  // Repetitive input is a placeholder, not the output of a random generator.
  return bytes && bytes.length >= 32 && new Set(bytes).size >= 16
    ? bytes
    : undefined;
}

export const MCP_PATH = "/mcp";
/** Only the canonical spelling, because tokens are compared with it. */
function parseMcpUrl(value: string, allowLoopbackHttp: boolean) {
  if (!value.endsWith(MCP_PATH)) return undefined;
  const origin = value.slice(0, -MCP_PATH.length);
  return parseTrustedOrigin(origin, { allowLoopbackHttp }) === origin
    ? value
    : undefined;
}

/** Clerk publishable keys encode the instance's Frontend API hostname. */
function clerkIssuer(publishableKey: string): string | undefined {
  const encoded = /^pk_(?:test|live)_([A-Za-z0-9+/_-]+={0,2})$/u.exec(
    publishableKey,
  )?.[1];
  const host = encoded && Buffer.from(encoded, "base64").toString("utf8");
  return host && /^[a-z0-9.-]+\.[a-z]+\$$/u.test(host)
    ? "https://" + host.slice(0, -1)
    : undefined;
}

function authSchema(production: boolean) {
  const origin = z.string().transform((value, context) => {
    const parsed = parseTrustedOrigin(value, {
      allowLoopbackHttp: !production,
    });
    if (parsed) return parsed;
    context.addIssue({ code: "custom", message: "Untrusted web origin" });
    return z.NEVER;
  });
  return z
    .object({
      CLERK_PUBLISHABLE_KEY: z.string(),
      CLERK_SECRET_KEY: z.string().regex(/^sk_(?:test|live)_\S+$/u),
      CLERK_JWT_KEY: z.string().optional(),
      MATKA_WEB_ORIGIN: production
        ? origin
        : origin.default(LOCAL_WEB_ORIGINS[0]),
      MATKA_ALLOWED_WEB_ORIGINS: z
        .string()
        .default(production ? "" : LOCAL_WEB_ORIGINS.join(","))
        .transform((list) =>
          list
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
        )
        .pipe(z.array(origin)),
      /** The phone app. Its session tokens name no web origin. */
      MATKA_NATIVE_CLIENTS: z
        .enum(["true", "false"])
        .default("false")
        .transform((value) => value === "true"),
      MATKA_DEVICE_CODE_PEPPER: z.string().transform((value, context) => {
        const pepper = decodePepper(value);
        if (pepper) return pepper;
        context.addIssue({ code: "custom", message: "Weak pepper" });
        return z.NEVER;
      }),
      // The public address of the MCP endpoint. Tokens must be made for it.
      MATKA_MCP_URL: z
        .string()
        .transform((value, context) => {
          const url = parseMcpUrl(value, !production);
          if (url) return url;
          context.addIssue({ code: "custom", message: "Invalid MCP address" });
          return z.NEVER;
        })
        .optional(),
      MATKA_DEVICE_AUTH_TTL_SECONDS: integer(60, 1800, 600),
      MATKA_DEVICE_POLL_INTERVAL_SECONDS: integer(1, 30, 5),
      MATKA_DEVICE_TOKEN_TTL_DAYS: integer(1, 365, 90),
    })
    .transform((value, context) => {
      const issuer = clerkIssuer(value.CLERK_PUBLISHABLE_KEY);
      const mode = value.CLERK_PUBLISHABLE_KEY.split("_")[1];
      if (!issuer || value.CLERK_SECRET_KEY.split("_")[1] !== mode) {
        context.addIssue({ code: "custom", message: "Clerk keys mismatch" });
        return z.NEVER;
      }
      return {
        clerk: {
          publishableKey: value.CLERK_PUBLISHABLE_KEY,
          secretKey: value.CLERK_SECRET_KEY,
          // Environment files commonly store PEM newlines as \n.
          jwtKey: value.CLERK_JWT_KEY?.replaceAll("\\n", "\n"),
          issuer,
        },
        mcpUrl: value.MATKA_MCP_URL,
        nativeClients: value.MATKA_NATIVE_CLIENTS,
        webOrigins: [
          ...new Set([
            value.MATKA_WEB_ORIGIN,
            ...value.MATKA_ALLOWED_WEB_ORIGINS,
          ]),
        ],
        device: {
          webOrigin: value.MATKA_WEB_ORIGIN,
          pepper: value.MATKA_DEVICE_CODE_PEPPER,
          ttlSeconds: value.MATKA_DEVICE_AUTH_TTL_SECONDS,
          pollIntervalSeconds: value.MATKA_DEVICE_POLL_INTERVAL_SECONDS,
          tokenTtlDays: value.MATKA_DEVICE_TOKEN_TTL_DAYS,
        },
      };
    });
}
export type AuthConfig = z.output<ReturnType<typeof authSchema>>;

// Any one of these signals an intent to enable authentication.
const secrets = [
  "CLERK_PUBLISHABLE_KEY",
  "CLERK_SECRET_KEY",
  "CLERK_JWT_KEY",
  "MATKA_DEVICE_CODE_PEPPER",
] as const;

/**
 * Authentication is all or nothing. Outside production it may be left out
 * entirely, and then every protected route refuses requests. A partial setup is
 * always an error, and production always requires a complete one.
 */
const schema = z
  .looseObject({})
  .transform((env) =>
    // An empty value copied from .env.example means "not set".
    Object.fromEntries(
      Object.entries(env).filter(
        ([key, value]) => value !== "" || key in base.shape,
      ),
    ),
  )
  .transform((env, context) => {
    const server = base.safeParse(env);
    const production = env["NODE_ENV"] === "production";
    const wanted = production || secrets.some((key) => env[key] !== undefined);
    const auth = wanted ? authSchema(production).safeParse(env) : undefined;
    const queued = !production || server.data?.REDIS_URL !== undefined;
    if (!server.success || auth?.success === false || !queued) {
      context.addIssue({ code: "custom", message: "Invalid configuration" });
      return z.NEVER;
    }
    return { ...server.data, auth: auth?.data };
  });

export function parseConfig(env: unknown) {
  return schema.safeParse(env);
}

export type ServerConfig = z.output<typeof schema>;
