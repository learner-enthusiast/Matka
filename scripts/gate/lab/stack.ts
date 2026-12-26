import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { readdirSync, statSync } from "node:fs";
import { connect, createServer, type AddressInfo } from "node:net";
import { join, resolve } from "node:path";
import { connectDatabase, runMigrations, type DatabaseHandle } from "@matka/db";
import { until } from "./world-client.ts";

const repo = resolve(import.meta.dirname, "../../..");
export const API = "http://127.0.0.1:4000";
export const WEB = "http://localhost:3001";
const docker = (...args: string[]) =>
  execFileSync("docker", args, { encoding: "utf8" }).trim();

async function freePort(): Promise<number> {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  await new Promise((done) => server.close(done));
  return port;
}
async function assertFree(port: number) {
  const probe = createServer().listen(port, "127.0.0.1");
  await once(probe, "listening");
  await new Promise((done) => probe.close(done));
}

/** An older build would prove something about code that is no longer there. */
function assertBuilt() {
  const newest = (path: string): number =>
    readdirSync(path, { recursive: true, withFileTypes: true })
      .filter((file) => file.isFile() && !/\.test\./u.test(file.name))
      .reduce(
        (latest, { parentPath, name }) =>
          Math.max(latest, statSync(join(parentPath, name)).mtimeMs),
        0,
      );
  for (const [built, ...sources] of [
    ["apps/web/.next/BUILD_ID", "apps/web/app", "packages/client/src"],
    ["apps/server/dist", "apps/server/src"],
    ["apps/cli/dist", "apps/cli/src"],
    ["packages/services/dist", "packages/services/src"],
    ["packages/protocol/dist", "packages/protocol/src"],
  ] as const) {
    const path = join(repo, built);
    const at = statSync(path).isFile() ? statSync(path).mtimeMs : newest(path);
    if (sources.some((source) => newest(join(repo, source)) > at))
      throw new Error(`${built} is older than its sources. Run pnpm build.`);
  }
}

/**
 * The real server and dashboard, with a PostgreSQL container of its own. Every
 * resource carries the run's name, and only those are ever removed.
 */
export class Stack {
  readonly container: string;
  private url = "";
  /** With an image of the worker, everything passes Redis and two of them. */
  private readonly image = process.env["LAB_WORKER_IMAGE"];
  private redisUrl = "";
  private server: ChildProcess | undefined;
  private web: ChildProcess | undefined;
  readonly logs: string[] = [];
  readonly webLogs: string[] = [];
  database!: DatabaseHandle;
  /** Whether the server admits the phone app. */
  native = false;
  /** Whether the server offers MCP. */
  mcp = false;

  constructor(run: string) {
    this.container = `matka-lab-${run}`;
  }
  async start() {
    assertBuilt();
    await assertFree(4000);
    await assertFree(3001);
    const port = await freePort();
    const password = randomBytes(12).toString("hex");
    if (this.image)
      docker("network", "create", "--label", this.label, this.container);
    docker(
      ...["run", "-d", "--name", this.container],
      ...(this.image ? ["--network", this.container] : []),
      ...["--label", this.label],
      ...["-p", `127.0.0.1:${String(port)}:5432`, "--memory", "1g"],
      ...["-e", `POSTGRES_PASSWORD=${password}`, "postgres:17"],
    );
    this.url = `postgresql://postgres:${password}@127.0.0.1:${String(port)}/postgres`;
    await this.databaseReady();
    await runMigrations(this.url);
    await this.connect();
    if (this.image) await this.startWorkers(this.image, password);
    await this.startServer();
    this.web = spawn(
      process.execPath,
      [
        ...[join(repo, "apps/web/node_modules/next/dist/bin/next"), "start"],
        ...["-H", "localhost", "-p", "3001"],
      ],
      { cwd: join(repo, "apps/web"), stdio: ["ignore", "pipe", "pipe"] },
    );
    for (const stream of [this.web.stdout, this.web.stderr])
      stream?.on("data", (chunk) => this.webLogs.push(String(chunk)));
    await until(
      "dashboard",
      async () => (await fetch(WEB).catch(() => undefined))?.ok ?? false,
      40_000,
    );
  }
  private get label() {
    return `matka.lab=${this.container}`;
  }
  private async startWorkers(image: string, password: string) {
    const port = await freePort();
    const start = (name: string, ...args: string[]) =>
      docker(
        ...["run", "-d", "--name", `${this.container}-${name}`],
        ...["--label", this.label, "--network", this.container],
        ...["--network-alias", name, ...args],
      );
    start(
      ...(["redis", "-p", `127.0.0.1:${String(port)}:6379`] as const),
      ...["--memory", "512m", "redis:7.4", "redis-server"],
      ...["--requirepass", password, "--maxmemory-policy", "noeviction"],
    );
    this.redisUrl = `redis://:${password}@127.0.0.1:${String(port)}`;
    const inside = `postgresql://postgres:${password}@${this.container}:5432/postgres`;
    for (const name of ["worker-1", "worker-2"])
      start(
        ...([name, "--memory", "256m", "--read-only"] as const),
        ...["--cap-drop", "ALL", "-e", `DATABASE_URL=${inside}`],
        ...["-e", `REDIS_URL=redis://:${password}@redis:6379`, image],
      );
  }
  /** What the workers wrote, and how many batches they stored. */
  workerLogs(): string {
    if (!this.image) return "";
    return ["worker-1", "worker-2"]
      .map((name) => docker("logs", `${this.container}-${name}`))
      .join("\n");
  }
  async databaseReady() {
    await until(
      "postgres",
      () => {
        try {
          // By TCP: the image's first start listens only on its socket.
          docker(
            ...["exec", this.container, "pg_isready", "-U", "postgres"],
            ...["-h", "127.0.0.1"],
          );
          return true;
        } catch {
          return false;
        }
      },
      40_000,
    );
  }
  private async connect() {
    this.database = await connectDatabase({
      ...{ connectionString: this.url, maxRetries: 10, retryDelayMs: 300 },
    });
    // The lab stops the container on purpose.
    this.database.pool.on("error", () => undefined);
  }
  async startServer() {
    const child = spawn(process.execPath, ["apps/server/dist/main.js"], {
      cwd: repo,
      env: {
        ...process.env,
        ...{ DATABASE_URL: this.url, PORT: "4000", LOG_LEVEL: "debug" },
        ...(this.redisUrl ? { REDIS_URL: this.redisUrl } : {}),
        ...{ MATKA_WEB_ORIGIN: WEB, MATKA_ALLOWED_WEB_ORIGINS: WEB },
        MATKA_DEVICE_POLL_INTERVAL_SECONDS: "1",
        MATKA_NATIVE_CLIENTS: String(this.native),
        ...(this.mcp ? { MATKA_MCP_URL: API + "/mcp" } : {}),
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    this.server = child;
    for (const stream of [child.stdout, child.stderr])
      stream.on("data", (chunk) => this.logs.push(String(chunk)));
    await until(
      "server",
      async () => {
        if (child.exitCode !== null) throw new Error(this.logs.join(""));
        return (
          (await fetch(API + "/health").catch(() => undefined))?.ok ?? false
        );
      },
      20_000,
    );
  }
  async stopServer(signal: NodeJS.Signals = "SIGTERM") {
    const { server } = this;
    if (!server || server.exitCode !== null) return;
    const exit = once(server, "exit");
    server.kill(signal);
    await exit;
  }
  stopDatabase() {
    docker("kill", this.container);
  }
  async startDatabase() {
    docker("start", this.container);
    await this.databaseReady();
  }
  /** What the machines see instead of a network. */
  async bridge(directory: string) {
    const server = createServer((from) => {
      const to = connect(4000, "127.0.0.1");
      const end = () => {
        from.destroy();
        to.destroy();
      };
      for (const side of [from, to]) side.on("error", end).on("close", end);
      from.pipe(to).pipe(from);
    }).listen(join(directory, "server.sock"));
    await once(server, "listening");
    return server;
  }
  async close(): Promise<Record<string, unknown>> {
    await this.stopServer().catch(() => undefined);
    this.web?.kill("SIGTERM");
    await (this.database as DatabaseHandle | undefined)
      ?.close()
      .catch(() => undefined);
    const mine = ["-a", "-q", "--filter", `label=${this.label}`];
    const created = docker("ps", ...mine)
      .split("\n")
      .filter(Boolean);
    if (created.length) docker("rm", "-f", "-v", ...created);
    if (this.image) docker("network", "rm", this.container);
    const left = docker("ps", ...mine);
    return { container: this.container, removed: left === "" };
  }
}
