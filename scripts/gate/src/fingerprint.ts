import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/** Identifies the code under test, including changes that are not committed. */
export function fingerprint(root: string) {
  const files = execFileSync(
    "git",
    [
      "ls-files",
      "-co",
      "--exclude-standard",
      "-z",
      "--",
      "apps",
      "packages",
      "scripts",
      "pnpm-lock.yaml",
    ],
    { cwd: root, encoding: "utf8", maxBuffer: 32 * 1_048_576 },
  );
  const hash = createHash("sha256");
  for (const name of [...new Set(files.split("\0"))].filter(Boolean).sort()) {
    const path = join(root, name);
    const content = statSync(path, { throwIfNoEntry: false })?.isFile()
      ? readFileSync(path)
      : "";
    hash
      .update(name + "\0")
      .update(createHash("sha256").update(content).digest());
  }
  return hash.digest("hex").slice(0, 16);
}
