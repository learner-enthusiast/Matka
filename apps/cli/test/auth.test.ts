import { randomUUID } from "node:crypto";
import {
  chmod,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { createServer, type RequestListener } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { createApi } from "../src/auth/api.ts";
import {
  createAuthService,
  type AuthDeps,
  type Pairing,
} from "../src/auth/service.ts";
import { Store } from "../src/auth/store.ts";

const TOKEN = "matka_dev_" + "t".repeat(43);
const DEVICE_CODE = "matka_dc_" + "d".repeat(43);
const cleanups: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

type Reply = [status: number, body: unknown, headers?: Record<string, string>];
type Seen = { path: string; authorization: string | undefined };

/** A real loopback HTTP server that replays scripted answers per path. */
async function serve(script: Record<string, Reply[]>) {
  const seen: Seen[] = [];
  const handler: RequestListener = (request, response) => {
    const path = request.url ?? "";
    seen.push({ path, authorization: request.headers.authorization });
    const replies = script[path] ?? [];
    const reply = replies.length > 1 ? replies.shift() : replies[0];
    const [status, body, headers] = reply ?? [404, {}];
    request.resume();
    response.writeHead(status, {
      "content-type": "application/json",
      ...headers,
    });
    response.end(JSON.stringify(body));
  };
  const server = createServer(handler);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const close = () =>
    new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
      server.closeAllConnections();
    });
  cleanups.push(close);
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no port");
  const { port } = address;
  return { origin: `http://127.0.0.1:${String(port)}`, seen, close };
}

async function temporary() {
  const parent = await mkdtemp(join(tmpdir(), "matka-cli-"));
  cleanups.push(() => rm(parent, { recursive: true, force: true }));
  return { parent, directory: join(parent, "state") };
}

const device = {
  id: randomUUID(),
  machineId: randomUUID(),
  name: "workstation",
  os: "Linux",
  cliVersion: "0.1.0",
  lastSeenAt: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  revokedAt: null,
};
const startReply = (patch = {}): Reply => [
  201,
  {
    userCode: "BCDF-GHJK",
    deviceCode: DEVICE_CODE,
    verificationUri: "http://127.0.0.1:3000/device/activate",
    expiresAt: "2030-01-01T00:00:00.000Z",
    expiresIn: 600,
    interval: 5,
    ...patch,
  },
];
const success: Reply = [
  200,
  {
    status: "success",
    token: TOKEN,
    tokenExpiresAt: "2030-01-01T00:00:00.000Z",
    device,
  },
];
const me: Reply = [
  200,
  { device, credentialExpiresAt: "2030-01-01T00:00:00.000Z" },
];
const pending: Reply = [202, { status: "pending", interval: 5 }];
const unauthorized: Reply = [401, { error: "unauthorized" }];
const revoked: Reply = [200, { status: "revoked" }];

async function setup(script: Record<string, Reply[]>, deps: AuthDeps = {}) {
  const server = await serve(script);
  const { parent, directory } = await temporary();
  const store = new Store(directory);
  const waits: number[] = [];
  const service = createAuthService({
    store,
    env: {},
    sleep: (ms) => {
      waits.push(ms / 1000);
      return Promise.resolve();
    },
    ...deps,
  });
  const controller = new AbortController();
  const shown: Pairing[] = [];
  const login = (options = {}) =>
    service.login({
      server: server.origin,
      machineName: "workstation",
      os: "Linux",
      cliVersion: "0.1.0",
      signal: controller.signal,
      onPairing: (pairing) => shown.push(pairing),
      ...options,
    });
  const paths = () => server.seen.map(({ path }) => path);
  return {
    ...server,
    controller,
    directory,
    login,
    parent,
    paths,
    service,
    shown,
    store,
    waits,
  };
}
const START = "/v1/device-auth/start";
const POLL = "/v1/device-auth/poll";
const ME = "/v1/device/me";
const LOGOUT = "/v1/device/logout";

test("login backs off as told, stores privately, verifies and logs out", async () => {
  const open = vi.fn();
  const t = await setup(
    {
      [START]: [startReply()],
      [POLL]: [
        pending,
        [429, { status: "slow_down", interval: 10 }],
        [500, "oops"],
        success,
      ],
      [ME]: [me],
      [LOGOUT]: [revoked],
    },
    { open },
  );
  const result = await t.login({ open: true });
  expect(result).toMatchObject({ code: 0, kind: "success" });
  expect(result.message).toContain("Access verified");
  expect(t.waits).toEqual([5, 5, 10, 20]);
  expect(open).toHaveBeenCalledWith("http://127.0.0.1:3000/device/activate");
  expect(t.shown[0]).toMatchObject({ userCode: "BCDF-GHJK" });
  expect(t.shown.map(({ phase }) => phase)).toContain("retrying");
  expect(t.shown.at(-1)?.phase).toBe("verifying");

  expect((await stat(t.directory)).mode & 0o777).toBe(0o700);
  const files = await readdir(t.directory);
  expect(files.sort()).toEqual(["config.json", "credentials.json"]);
  for (const file of files)
    expect((await stat(join(t.directory, file))).mode & 0o777).toBe(0o600);
  const config = await readFile(join(t.directory, "config.json"), "utf8");
  const stored = await readFile(join(t.directory, "credentials.json"), "utf8");
  expect(config).not.toContain(TOKEN);
  expect(config + stored).not.toContain(DEVICE_CODE);

  // A second login must not replace the account behind the user's back.
  const before = t.seen.length;
  expect((await t.login()).message).toContain("Run logout");
  expect(t.seen).toHaveLength(before);

  expect((await t.service.status(t.controller.signal)).kind).toBe("success");
  expect(await t.service.logout()).toMatchObject({ code: 0, kind: "success" });
  expect(t.seen.at(-1)).toEqual({
    path: LOGOUT,
    authorization: `Bearer ${TOKEN}`,
  });
  expect(await t.store.readCredentials()).toBeUndefined();
  // The installation ID survives logout.
  const machineId = (await t.store.readConfig())?.machineId ?? "missing";
  expect(config).toContain(machineId);
  expect(JSON.stringify([result, t.shown])).not.toMatch(/matka_d/u);
});

test.each([
  [[403, { status: "denied" }], /denied/u],
  [[410, { status: "expired" }], /expired/u],
  [[410, { status: "cancelled" }], /cancelled/u],
  [[409, { status: "already_consumed" }], /never arrived/u],
  [[400, { error: "invalid_request" }], /does not understand/u],
] as [Reply, RegExp][])("login ends on %j", async (reply, message) => {
  const t = await setup({ [START]: [startReply()], [POLL]: [reply] });
  const result = await t.login();
  expect(result.code).toBe(1);
  expect(result.message).toMatch(message);
  expect(t.paths()).toEqual([START, POLL]);
  expect(await t.store.readCredentials()).toBeUndefined();
});

test("login gives up at the deadline while the server is unavailable", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    const t = await setup(
      { [START]: [startReply({ expiresIn: 60 })], [POLL]: [[503, {}]] },
      {
        sleep: (ms) => {
          vi.setSystemTime(Date.now() + ms);
          return Promise.resolve();
        },
      },
    );
    expect((await t.login()).message).toContain("expired");
    expect(t.paths().filter((path) => path === POLL)).toHaveLength(3);
  } finally {
    vi.useRealTimers();
  }
});

test("cancelling stops polling at once", async () => {
  const t = await setup(
    { [START]: [startReply()], [POLL]: [pending] },
    {
      sleep: (_ms, signal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => {
            reject(new Error("aborted"));
          });
        }),
    },
  );
  const login = t.login();
  await vi.waitFor(() => {
    expect(t.shown).toHaveLength(1);
  });
  t.controller.abort();
  expect((await login).message).toContain("cancelled");
  expect(t.paths()).toEqual([START]);
});

test("a credential won while cancelling is revoked, not abandoned", async () => {
  const t = await setup({
    [START]: [startReply()],
    [POLL]: [success],
    [LOGOUT]: [revoked],
  });
  const api = createApi(t.origin);
  const service = createAuthService({
    store: t.store,
    env: {},
    sleep: () => Promise.resolve(),
    api: () => ({
      ...api,
      poll: (code) => {
        const answer = api.poll(code);
        t.controller.abort();
        return answer;
      },
    }),
  });
  const result = await service.login({
    server: t.origin,
    machineName: "workstation",
    os: "Linux",
    cliVersion: "0.1.0",
    signal: t.controller.signal,
  });
  expect(result.message).toContain("cancelled");
  await vi.waitFor(() => {
    expect(t.paths()).toContain(LOGOUT);
  });
  expect(await t.store.readCredentials()).toBeUndefined();
});

test.each([
  [revoked, /new credential was revoked/u],
  [[500, {}], /could not be confirmed.*127\.0\.0\.1:3000\/devices/u],
] as [Reply, RegExp][])(
  "a failed save self-revokes and never reports success (%j)",
  async (reply, message) => {
    const t = await setup({
      [START]: [startReply()],
      [POLL]: [success],
      [LOGOUT]: [reply],
    });
    vi.spyOn(t.store, "saveCredentials").mockRejectedValue(new Error("disk"));
    const result = await t.login();
    expect(result.code).toBe(1);
    expect(result.message).toMatch(message);
    expect(t.paths()).not.toContain(ME);
  },
);

test("saved but unverified access is reported as such", async () => {
  const t = await setup({
    [START]: [startReply()],
    [POLL]: [success],
    [ME]: [[503, {}], unauthorized],
  });
  const result = await t.login();
  expect(result).toMatchObject({ code: 1, kind: "warning" });
  expect(result.message).toContain("not verified");
  const status = await t.service.status(t.controller.signal);
  expect(status.message).toMatch(/revoked or is no longer valid/u);
});

test("offline logout clears locally but does not claim revocation", async () => {
  const t = await setup({
    [START]: [startReply()],
    [POLL]: [success],
    [ME]: [me],
  });
  await t.login();
  await t.close();
  const status = await t.service.status(t.controller.signal);
  expect(status.message).toContain("could not be reached");
  const result = await t.service.logout();
  expect(result).toMatchObject({ code: 1, kind: "warning" });
  expect(result.message).toContain("could not be confirmed");
  expect(result.message).toContain("http://127.0.0.1:3000/devices");
  expect(await t.store.readCredentials()).toBeUndefined();
  expect((await t.service.logout()).message).toContain("not paired");
});

test("credentials never follow a redirect or a changed server setting", async () => {
  const target = await serve({ [ME]: [me] });
  const t = await setup({
    [START]: [startReply()],
    [POLL]: [success],
    [ME]: [me, [307, {}, { location: target.origin + ME }]],
  });
  await t.login();
  expect((await t.service.status(t.controller.signal)).message).toContain(
    "redirect",
  );
  const count = t.seen.length;
  const elsewhere = createAuthService({
    store: t.store,
    env: { MATKA_SERVER_URL: target.origin },
  });
  expect((await elsewhere.status(t.controller.signal)).message).toContain(
    "different server",
  );
  expect(t.seen).toHaveLength(count);
  expect(target.seen).toEqual([]);
});

test.each([
  "http://matka.example",
  "https://user:secret@matka.example",
  "https://matka.example/path",
  "file:///etc/passwd",
  "matka.example",
])("refuses the server URL %s without echoing it", async (server) => {
  const t = await setup({});
  const result = await t.login({ server });
  expect(result.message).toContain("must be an HTTPS origin");
  expect(result.message).not.toContain("secret");
});

test.each([
  "http://evil.example/device/activate",
  "https://matka.example/other",
  "https://matka.example/device/activate?code=1",
  "javascript:alert(1)",
])("refuses to show the activation page %s", async (verificationUri) => {
  const open = vi.fn();
  const t = await setup(
    { [START]: [startReply({ verificationUri })] },
    { open },
  );
  expect((await t.login({ open: true })).code).toBe(1);
  expect(t.shown).toEqual([]);
  expect(open).not.toHaveBeenCalled();
});

test.skipIf(process.platform === "win32")(
  "refuses storage that other users can reach",
  async () => {
    const t = await setup({});
    await mkdir(t.directory, { mode: 0o700 });
    await chmod(t.directory, 0o755);
    expect((await t.login()).message).toContain("chmod 700");
    await chmod(t.directory, 0o700);

    const file = join(t.directory, "credentials.json");
    await writeFile(file, TOKEN, { mode: 0o600 });
    await chmod(file, 0o644);
    expect((await t.login()).message).toContain("chmod 600");
    await chmod(file, 0o600);
    const corrupt = await t.service.status(t.controller.signal);
    expect(corrupt.message).toContain("could not be read safely");
    expect(corrupt.message).not.toContain(TOKEN);

    await rm(file);
    await symlink("/etc/hostname", file);
    expect((await t.login()).message).toContain("could not be read safely");
    const link = join(t.parent, "link");
    await symlink(t.directory, link);
    const linked = createAuthService({ store: new Store(link), env: {} });
    expect((await linked.logout()).message).toContain("not a real directory");
    expect(t.seen).toEqual([]);
  },
);
