import { z } from "zod";

const postgresUrl = z
  .string()
  .min(1)
  .refine(
    (value) =>
      value.startsWith("postgresql://") || value.startsWith("postgres://"),
    "DATABASE_URL must be a PostgreSQL connection URL",
  );

const schema = z.object({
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
});

export function parseConfig(env: unknown) {
  return schema.safeParse(env);
}

export type ServerConfig = z.infer<typeof schema>;
