import { randomBytes } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { docker } from "./postgres.ts";

/** Like the database: a container of our own, which is removed at the end. */
export async function startRedis(run: string) {
  const name = `matka-gate-${run}-redis`;
  const password = randomBytes(16).toString("hex");
  docker(
    ...["run", "-d", "--name", name, "--label", `matka.gate=${name}`],
    ...["-p", "127.0.0.1::6379", "--memory", "512m", "--tmpfs", "/data"],
    ...["redis:7.4", "redis-server", "--requirepass", password],
    // As in production: it writes everything down and never drops anything.
    ...["--appendonly", "yes", "--maxmemory-policy", "noeviction"],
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
    const address = docker("port", name, "6379/tcp").split("\n")[0] ?? "";
    for (let attempt = 0; ; attempt++) {
      // It refuses to say more without the password, but it does answer.
      if (docker("exec", name, "redis-cli", "ping").includes("NOAUTH")) break;
      if (attempt > 60) throw new Error("Redis did not start");
      await sleep(250);
    }
    return { url: `redis://:${password}@${address}/0`, remove };
  } catch (error) {
    remove();
    throw error;
  }
}
