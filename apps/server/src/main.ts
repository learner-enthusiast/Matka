import { loadEnvFile } from "node:process";
import { resolve } from "node:path";
import { startServer } from "./bootstrap.ts";

const rootEnv = resolve(import.meta.dirname, "../../../.env");
try {
  loadEnvFile(rootEnv);
} catch (error) {
  const code =
    error && typeof error === "object" && "code" in error
      ? error.code
      : undefined;
  if (code !== "ENOENT") throw error;
}

await startServer(process.env);
