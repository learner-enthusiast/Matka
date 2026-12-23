import { z } from "zod";
const schema = z.object({
  HOST: z.ipv4().default("127.0.0.1"),
  PORT: z
    .string()
    .regex(/^(0|[1-9]\d{0,4})$/)
    .default("4000")
    .transform(Number)
    .pipe(z.int().max(65535)),
});
export function parseConfig(env: unknown) {
  return schema.safeParse(env);
}
