import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const projects = JSON.parse(
  execFileSync("pnpm", ["-r", "list", "--depth", "-1", "--json"], {
    encoding: "utf8",
  }),
);
for (const app of ["cli", "desktop", "mobile", "web", "server", "worker"]) {
  const name = "@matka/" + app;
  const dir = "apps/" + app;
  const pkg = JSON.parse(readFileSync(dir + "/package.json", "utf8"));
  if (pkg.name !== name || !projects.some((project) => project.name === name))
    throw Error("Workspace missing: " + name);
  for (const task of ["lint", "test", "typecheck", "build"])
    if (!pkg.scripts[task]) throw Error(name + " missing " + task);
  const { compilerOptions } = JSON.parse(
    execFileSync("pnpm", ["--dir", dir, "exec", "tsc", "--showConfig"], {
      encoding: "utf8",
    }),
  );
  for (const flag of [
    "strict",
    "noUncheckedIndexedAccess",
    "exactOptionalPropertyTypes",
    "noImplicitOverride",
    "noImplicitReturns",
    "noFallthroughCasesInSwitch",
  ])
    if (!compilerOptions[flag]) throw Error(name + " missing " + flag);
  console.log("Verified", name);
}
