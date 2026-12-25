import { loadEnvFile } from "node:process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "drizzle-kit";

const packageDir = dirname(fileURLToPath(import.meta.url));
const rootEnv = resolve(packageDir, "../../.env");
try {
  loadEnvFile(rootEnv);
} catch {
  /* optional for CI generate-from-schema only */
}

const url = process.env["DATABASE_URL"];
if (!url?.trim()) {
  throw new Error(
    "DATABASE_URL is required. Set it in the repository root .env before running Drizzle Kit.",
  );
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./drizzle",
  dbCredentials: { url },
  strict: true,
});
