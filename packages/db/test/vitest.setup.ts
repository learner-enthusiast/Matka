import { loadEnvFile } from "node:process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const rootEnv = resolve(
  fileURLToPath(new URL("../../../.env", import.meta.url)),
);
try {
  loadEnvFile(rootEnv);
} catch {
  /* optional in CI */
}
