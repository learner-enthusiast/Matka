import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { paths } from "@matka/protocol";
import {
  buildHarness,
  disposableDatabase,
  machine,
  postgresReady,
  unconfiguredApp,
  WEB_ORIGIN,
} from "./helpers/harness.ts";

const ready = await postgresReady();
const json = { "content-type": "application/json" };

/** Replaces values that differ on every run and keeps everything else. */
const stable = (text: string) =>
  text
    .replace(/matka_(dc|dev)_[\w-]{43}/gu, "<$1>")
    .replace(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gu, "<uuid>")
    .replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/gu, "<time>")
    .replace(/"[B-Z2-9]{4}-[B-Z2-9]{4}"/gu, '"<code>"');

async function describeResponse(response: Response) {
  const headers = Object.fromEntries(
    [...response.headers].filter(([name]) => name !== "x-request-id"),
  );
  // The remaining window depends on how long the test took.
  if (Number(headers["retry-after"]) > 10) headers["retry-after"] = "<wait>";
  return {
    status: response.status,
    headers,
    body: stable(await response.text()),
  };
}

// The snapshot was recorded before the layered refactor. A change here is a
// change to the public API, so review it as one.
describe.runIf(ready)("HTTP contract", () => {
  let api: ReturnType<typeof buildHarness>;
  let cleanup: () => Promise<void>;
  let token: string;
  beforeAll(async () => {
    const disposable = await disposableDatabase();
    ({ cleanup } = disposable);
    api = buildHarness(disposable.database);
    ({ token } = await api.pair("contract"));
  });
  afterAll(() => cleanup());

  const human = { authorization: "Bearer human.contract" };
  const trpc = (body: unknown, headers = {}): RequestInit => ({
    method: "POST",
    headers: { ...json, ...human, ...headers },
    body: JSON.stringify(body),
  });
  const requests: [string, string, (() => RequestInit)?][] = [
    ["health", "/health"],
    ["unknown path", "/nope"],
    ["unknown v1 path", "/v1/nope"],
    ["unknown device path", "/v1/device/nope"],
    ["wrong method", paths.start],
    [
      "start",
      paths.start,
      () => ({
        method: "POST",
        headers: json,
        body: JSON.stringify(machine()),
      }),
    ],
    [
      "start malformed",
      paths.start,
      () => ({ method: "POST", headers: json, body: "{" }),
    ],
    [
      "start without JSON type",
      paths.start,
      () => ({ method: "POST", body: "{}" }),
    ],
    [
      "start too large",
      paths.start,
      () => ({ method: "POST", headers: json, body: "x".repeat(5000) }),
    ],
    [
      "poll unknown",
      paths.poll,
      () => ({
        method: "POST",
        headers: json,
        body: JSON.stringify({ deviceCode: "matka_dc_" + "a".repeat(43) }),
      }),
    ],
    ["me anonymous", paths.me],
    ["me human token", paths.me, () => ({ headers: human })],
    ["me", paths.me, () => ({ headers: { authorization: `Bearer ${token}` } })],
    ["trpc health", "/trpc/health"],
    [
      "trpc allowed origin",
      "/trpc/health",
      () => ({ headers: { origin: WEB_ORIGIN } }),
    ],
    [
      "trpc other origin",
      "/trpc/health",
      () => ({ headers: { origin: "https://evil.example" } }),
    ],
    [
      "trpc preflight",
      "/trpc/devices.list",
      () => ({
        method: "OPTIONS",
        headers: { origin: WEB_ORIGIN, "access-control-request-method": "GET" },
      }),
    ],
    ["trpc unknown procedure", "/trpc/nope"],
    ["trpc batch", "/trpc/health,health?batch=1"],
    ["trpc anonymous", "/trpc/devices.list"],
    ["trpc list", "/trpc/devices.list", () => ({ headers: human })],
    [
      "trpc list cross-origin",
      "/trpc/devices.list",
      () => ({ headers: { ...human, origin: WEB_ORIGIN } }),
    ],
    [
      "trpc invalid input",
      "/trpc/devices.revoke",
      () => trpc({ deviceId: "x" }),
    ],
    [
      "trpc missing device",
      "/trpc/devices.revoke",
      () => trpc({ deviceId: "6b0c4a52-7a5d-4b0e-9c62-0e8a6f0f5b11" }),
    ],
    [
      "trpc invalid code",
      "/trpc/deviceAuth.lookup",
      () => trpc({ userCode: "x" }),
    ],
    [
      "trpc too large",
      "/trpc/deviceAuth.lookup",
      () => trpc({ x: "y".repeat(17_000) }),
    ],
    [
      "logout",
      paths.logout,
      () => ({ method: "POST", headers: { authorization: `Bearer ${token}` } }),
    ],
    [
      "logout again",
      paths.logout,
      () => ({ method: "POST", headers: { authorization: `Bearer ${token}` } }),
    ],
  ];
  it.each(requests)("%s", async (_name, path, init) => {
    const response = await api.app.request(path, init?.());
    expect(await describeResponse(response)).toMatchSnapshot();
  });

  it("remote answers", async () => {
    const { token } = await api.pair("answers");
    const id = "0d3c6f0e-3d0b-4a53-9a4c-5b1f6f0b7a01";
    const post = (body: unknown, authorization = `Bearer ${token}`) => ({
      method: "POST",
      headers: { ...json, authorization },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
    const question = {
      ...{ v: 1, id, runId: id, ttlSeconds: 60 },
      request: { kind: "permission", category: "shell", allowed: ["deny"] },
    };
    for (const [name, path, init] of [
      ["remote off", paths.remote, post({ v: 1, enabled: false })],
      ["remote invalid", paths.remote, post({ v: 1, enabled: "yes" })],
      ["remote human token", paths.remote, post({}, human.authorization)],
      ["ask unknown run", paths.interventions, post(question)],
      [
        "ask extra field",
        paths.interventions,
        post({ ...question, owner: "someone" }),
      ],
      ["ask too large", paths.interventions, post("x".repeat(70_000))],
      ["ask human token", paths.interventions, post(question, "Bearer x")],
      [
        "report unknown",
        paths.report,
        post({ v: 1, id, outcome: "handed_off" }),
      ],
      ["stream anonymous", paths.stream, {}],
      ["stream device token", paths.stream, { headers: post("").headers }],
      [
        "stream token in the address",
        `${paths.stream}?token=human.contract`,
        {},
      ],
      [
        "stream other origin",
        paths.stream,
        { headers: { ...human, origin: "https://evil.example" } },
      ],
    ] as const)
      expect(
        await describeResponse(await api.app.request(path, init)),
      ).toMatchSnapshot(name);
  });

  it("limits what one machine and one address may ask for", async () => {
    const paired = await api.pair("busy");
    const ask = (path: string, address: string) =>
      api.app.request(path, {
        method: "POST",
        headers: {
          ...{ ...json, "x-test-ip": address },
          authorization: `Bearer ${paired.token}`,
        },
        body: "{}",
      });
    // Changing addresses does not help a machine.
    const statuses: number[] = [];
    for (let index = 0; index < 601; index++)
      statuses.push(
        (await ask(paths.interventions, `10.0.${String(index)}`)).status,
      );
    expect(new Set(statuses.slice(0, 600))).toEqual(new Set([400]));
    expect(statuses[600]).toBe(429);
    for (let index = 0; index < 120; index++)
      await api.app.request(paths.stream, { headers: { "x-test-ip": "s" } });
    const limited = await api.app.request(paths.stream, {
      headers: { "x-test-ip": "s" },
    });
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
  }, 30_000);

  it("rate limits", async () => {
    const init = () => ({
      method: "POST",
      headers: { ...json, "x-test-ip": "a" },
      body: "{}",
    });
    for (let index = 0; index < 10; index++)
      await api.app.request(paths.start, init());
    const limited = await api.app.request(paths.start, init());
    expect(await describeResponse(limited)).toMatchSnapshot();
    const code = () =>
      api.app.request(
        "/trpc/deviceAuth.lookup",
        trpc({ userCode: "x" }, { authorization: "Bearer human.limited" }),
      );
    for (let index = 0; index < 20; index++) await code();
    expect(await describeResponse(await code())).toMatchSnapshot();
  });

  it("unexpected failures", async () => {
    const broken = await disposableDatabase();
    const app = buildHarness(broken.database);
    await broken.database.pool.query("DROP TABLE users CASCADE");
    await broken.database.pool.query("DROP TABLE device_auth_requests CASCADE");
    try {
      for (const [path, init] of [
        [
          paths.start,
          { method: "POST", headers: json, body: JSON.stringify(machine()) },
        ],
        ["/trpc/devices.list", { headers: { ...human, origin: WEB_ORIGIN } }],
      ] as const)
        expect(
          await describeResponse(await app.app.request(path, init)),
        ).toMatchSnapshot();
    } finally {
      await broken.cleanup();
    }
  });

  it.each([paths.start, paths.me, "/v1/nope", "/trpc/devices.list"])(
    "unconfigured %s",
    async (path) => {
      expect(
        await describeResponse(await unconfiguredApp().request(path)),
      ).toMatchSnapshot();
    },
  );
});
