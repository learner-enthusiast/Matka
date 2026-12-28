import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { loadEnvFile } from "node:process";

/**
 * Builds the phone app as a standalone release for the emulator.
 *
 *   ANDROID_HOME=… node lab/phone-app.ts <file.apk>
 *
 * Gradle installs whatever is missing into ANDROID_HOME, so name a copy that is
 * only for the lab and not the SDK that you work with.
 *
 * It differs from the product in one thing: it may use plain HTTP to the
 * phone's own loopback address, which `adb reverse` connects to this computer.
 */
const repo = resolve(import.meta.dirname, "../../..");
const mobile = join(repo, "apps/mobile");
const android = join(mobile, "android");
const target = process.argv[2];
if (!target) throw new Error("Name the file to write");
if (existsSync(android)) throw new Error(`${android} exists. Remove it first.`);
loadEnvFile(join(repo, ".env"));
const key = process.env["CLERK_PUBLISHABLE_KEY"] ?? "";
// Nothing secret may be anywhere near a bundler.
const rest = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) => !/CLERK|MATKA|DATABASE|POSTGRES/u.test(name),
  ),
);
const env = {
  ...rest,
  ...{ CI: "1", EXPO_NO_TELEMETRY: "1", NODE_ENV: "production" },
  EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: key,
  EXPO_PUBLIC_MATKA_API_URL: "http://127.0.0.1:4000",
};
const run = (cwd: string, file: string, ...args: string[]) =>
  execFileSync(file, args, { cwd, env, stdio: "inherit" });

try {
  run(
    mobile,
    "corepack",
    ...["pnpm", "exec", "expo", "prebuild", "-p", "android", "--no-install"],
  );
  const main = join(android, "app/src/main");
  mkdirSync(join(main, "res/xml"), { recursive: true });
  writeFileSync(
    join(main, "res/xml/lab_network.xml"),
    `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">127.0.0.1</domain>
  </domain-config>
</network-security-config>
`,
  );
  const manifest = join(main, "AndroidManifest.xml");
  writeFileSync(
    manifest,
    readFileSync(manifest, "utf8").replace(
      "<application ",
      '<application android:networkSecurityConfig="@xml/lab_network" ',
    ),
  );
  run(
    android,
    "./gradlew",
    ...["assembleRelease", "--no-daemon", "--max-workers=4", "--console=plain"],
    "-PreactNativeArchitectures=x86_64",
  );
  copyFileSync(
    join(android, "app/build/outputs/apk/release/app-release.apk"),
    target,
  );
} finally {
  rmSync(android, { recursive: true, force: true });
}
