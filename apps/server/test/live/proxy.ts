/**
 * The documented settings for nginx, tried with the real one:
 *
 *   node apps/server/test/live/proxy.ts
 *
 * nginx ends TLS with a certificate of an authority that exists only here. A
 * real daemon and the client of the web page connect through it, stay quiet
 * for longer than its limit, lose it, and come back. PostgreSQL has to be
 * there, as for the tests. The container is made for this run.
 */
import { equal, ok } from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import tls from "node:tls";
import { listen } from "@matka/client";
import { paths } from "@matka/protocol";
import { until } from "../helpers/device.ts";
import { buildHarness, disposableDatabase } from "../helpers/harness.ts";
import { linkSocket } from "../helpers/link.ts";
import { bash, machine, spoken } from "../helpers/machine.ts";
import { testAuthority } from "../helpers/tls.ts";

const QUIET_MS = 75_000;
const name = `matka-proxy-${randomBytes(3).toString("hex")}`;
const docker = (...args: string[]) =>
  execFileSync("docker", args, { encoding: "utf8", stdio: "pipe" }).trim();
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const say = (text: string) => {
  console.log("✓", text);
};

const directory = mkdtempSync(join(tmpdir(), "matka-proxy-"));
const authority = testAuthority();
tls.setDefaultCACertificates([
  ...tls.getCACertificates("default"),
  authority.ca,
]);
const { database, cleanup } = await disposableDatabase();
const harness = buildHarness(database);
const server = await harness.listen();
const reserved = createServer().listen(0, "127.0.0.1");
await once(reserved, "listening");
const { port } = reserved.address() as AddressInfo;
reserved.close();
const origin = `https://127.0.0.1:${String(port)}`;
const { key, cert } = authority.issue("IP:127.0.0.1");
writeFileSync(join(directory, "key.pem"), key);
writeFileSync(join(directory, "cert.pem"), cert);
writeFileSync(
  join(directory, "default.conf"),
  `map $http_upgrade $connection_upgrade { default upgrade; '' close; }
server {
  listen 443 ssl;
  ssl_certificate /etc/nginx/cert.pem;
  ssl_certificate_key /etc/nginx/key.pem;
  location / {
    proxy_pass http://host.docker.internal:${String(server.port)};
    proxy_http_version 1.1;
    proxy_set_header Host $http_host;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_read_timeout 60s;
    proxy_next_upstream off;
  }
}
`,
);
docker(
  ...["create", "--name", name, "--label", "matka.lab=proxy"],
  ...["-p", `127.0.0.1:${String(port)}:443`, "--memory", "128m"],
  ...["--add-host", "host.docker.internal:host-gateway"],
  "nginx:1.29-alpine",
);
for (const [from, to] of [
  ["cert.pem", "/etc/nginx/cert.pem"],
  ["key.pem", "/etc/nginx/key.pem"],
  ["default.conf", "/etc/nginx/conf.d/default.conf"],
] as const)
  docker("cp", join(directory, from), `${name}:${to}`);
docker("start", name);
const abort = new AbortController();
const { signal } = abort;
let one: Awaited<ReturnType<typeof machine>> | undefined;
let failed = false;
try {
  await until(
    () =>
      fetch(`${origin}/health`).then(
        ({ status }) => status === 200,
        () => false,
      ),
    "nginx",
    20_000,
  );
  const refused = await linkSocket(origin, "matka_dev_" + "x".repeat(43), {
    ca: authority.ca,
  });
  equal(refused.refused(), 401);
  equal(refused.upgraded(), false);
  say("a wrong credential gets 401 and no upgrade");

  const daemon = await machine(harness, origin, "alice");
  one = daemon;
  await until(() => server.sockets.size() === 1, "the daemon", 15_000);
  say("a daemon connects through nginx with TLS");

  const states: string[] = [];
  const signals: string[] = [];
  const { done } = listen({
    url: origin + paths.live,
    getToken: () => Promise.resolve("human.alice"),
    onSignal: ({ type }) => signals.push(type),
    onState: (state) => states.push(state),
    signal,
  });
  await until(() => signals.includes("ready"), "the page", 15_000);
  say("a page connects through nginx with TLS");

  const answer = async () => {
    const session = await daemon.session();
    const waiting = daemon.ask("claude_code", session, bash("echo proxied"));
    const person = harness.human("alice");
    const question = await until(
      async () =>
        (await person.interventions.list.query({ scope: "open" })).items[0],
      "the question",
      15_000,
    );
    await person.interventions.decide.mutate({
      ...{ id: question.id, sessionId: question.sessionId },
      decision: { kind: "permission", action: "approve" },
    });
    equal(spoken(await waiting)?.behavior, "allow");
  };
  await answer();
  say("an answer reaches the waiting hook");

  const before = { upgrades: 0, states: states.length };
  server.onUpgrade(() => before.upgrades++);
  await pause(QUIET_MS);
  equal(before.upgrades, 0);
  equal(states.length, before.states);
  say(`both stay connected for ${String(QUIET_MS / 1_000)} quiet seconds`);

  const readies = signals.filter((type) => type === "ready").length;
  docker("restart", "-t", "0", name);
  await until(
    () =>
      server.sockets.size() === 1 &&
      signals.filter((type) => type === "ready").length > readies,
    "both to come back",
    30_000,
  );
  await answer();
  say("after nginx was killed, both come back, and the next answer arrives");

  const log = docker("logs", name);
  ok(log.includes(paths.live));
  ok(!log.includes("matka_dev_") && !log.includes("human.alice"));
  say("no token is in the log of nginx");
  abort.abort();
  await done;
} catch (error) {
  failed = true;
  console.error(error);
} finally {
  abort.abort();
  await one?.stop();
  docker("rm", "-f", "-v", name);
  await server.close();
  await cleanup();
  authority.remove();
  rmSync(directory, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
