import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

export const docker = (...args: string[]) =>
  execFileSync("docker", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

/** A container of our own. Only this one is ever removed. */
export async function startPostgres(run: string) {
  const name = `matka-gate-${run}`;
  const password = randomBytes(16).toString("hex");
  docker(
    ...["run", "-d", "--name", name, "--label", `matka.gate=${name}`],
    ...[
      "-p",
      "127.0.0.1::5432",
      "--memory",
      "2g",
      "--tmpfs",
      "/var/lib/postgresql/data",
    ],
    ...["-e", `POSTGRES_PASSWORD=${password}`, "postgres:17"],
    ...["-c", "max_connections=300"],
  );
  const remove = () => {
    docker("rm", "-f", "-v", name);
    return {
      name,
      removed:
        docker("ps", "-a", "-q", "--filter", `label=matka.gate=${name}`) === "",
    };
  };
  try {
    const address = docker("port", name, "5432/tcp").split("\n")[0] ?? "";
    for (let attempt = 0; ; attempt++) {
      try {
        docker("exec", name, "pg_isready", "-U", "postgres", "-h", "127.0.0.1");
        break;
      } catch (error) {
        if (attempt > 60) throw error;
        await sleep(500);
      }
    }
    return {
      url: `postgresql://postgres:${password}@${address}/postgres`,
      remove,
    };
  } catch (error) {
    remove();
    throw error;
  }
}
