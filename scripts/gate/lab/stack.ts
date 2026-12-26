import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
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

/**
 * The real server and dashboard, with a PostgreSQL container of its own. Every
 * resource carries the run's name, and only those are ever removed.
 */
export class Stack {
  readonly container: string;
  private url = "";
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
    await assertFree(4000);
    await assertFree(3001);
    const port = await freePort();
    const password = randomBytes(12).toString("hex");
    docker(
      ...["run", "-d", "--name", this.container],
      ...["--label", `matka.lab=${this.container}`],
      ...["-p", `127.0.0.1:${String(port)}:5432`, "--memory", "1g"],
      ...["-e", `POSTGRES_PASSWORD=${password}`, "postgres:17"],
    );
    this.url = `postgresql://postgres:${password}@127.0.0.1:${String(port)}/postgres`;
    await this.databaseReady();
    await runMigrations(this.url);
    await this.connect();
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
    try {
      docker("rm", "-f", "-v", this.container);
    } catch {
      // It was never created.
    }
    const left = docker(
      ...["ps", "-a", "-q", "--filter", `label=matka.lab=${this.container}`],
    );
    return { container: this.container, removed: left === "" };
  }
}
