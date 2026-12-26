import { AppError } from "@matka/core";
import { mcpScopeList, type McpScope } from "@matka/protocol";
import type { ConnectionPrincipal, McpService } from "@matka/services/auth";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { expect, test, vi } from "vitest";
import { createMcpEndpoint, toolNames } from "../src/index.ts";

// The real endpoint and the official client. The services are stand-ins.
const resource = "https://mcp.test/mcp";
const all = mcpScopeList;
const id = "6b0c4a52-7a5d-4b0e-9c62-0e8a6f0f5b11";

async function connect(service: Partial<McpService>, scopes: McpScope[] = all) {
  const observer = { onTool: vi.fn(), onError: vi.fn() };
  const endpoint = createMcpEndpoint({
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    service: service as McpService,
    ...{ resource, issuer: "https://issuer.test" },
  });
  const by: ConnectionPrincipal = {
    ...{ kind: "connection", connectionId: id, userId: id, name: "Helper" },
    ...{ scopes, expiresAt: new Date(), requestId: "trace-1" },
  };
  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(resource), {
      fetch: (input, init) =>
        endpoint.handle(new Request(input, init), by, observer),
    }),
  );
  return { client, observer };
}

test("offers only the tools that the connection's scopes allow", async () => {
  const names = async (scopes: McpScope[]) => {
    const { client } = await connect({}, scopes);
    return (await client.listTools()).tools.map(({ name }) => name).sort();
  };
  expect(await names(all)).toEqual([...toolNames].sort());
  expect(await names(["matka:connection:read"])).toEqual(["get_connection"]);
  expect(await names(["matka:inputs:deny"])).toEqual(["deny_input"]);
  // Reading a request gives no way to answer it.
  expect(await names(["matka:inputs:read"])).toEqual([
    "get_pending_input",
    "list_pending_inputs",
  ]);
});

test("tells clients which tools change something", async () => {
  const { client } = await connect({});
  const { tools } = await client.listTools();
  const reading = tools
    .filter(({ annotations }) => annotations?.readOnlyHint)
    .map(({ name }) => name);
  for (const { name, inputSchema } of tools) {
    expect([name, reading.includes(name)]).toEqual([
      name,
      /^(?:list|get)_/u.test(name),
    ]);
    expect([name, inputSchema["additionalProperties"]]).toEqual([name, false]);
  }
});

test("an unexpected failure is reported here and says nothing there", async () => {
  const devices = () => Promise.reject(new Error("canary: password=1"));
  const { client, observer } = await connect({ devices });
  const result = await client.callTool({ name: "list_devices" });
  expect(result.isError).toBe(true);
  expect(JSON.stringify(result)).not.toContain("canary");
  expect(JSON.stringify(result)).toContain("INTERNAL_ERROR");
  expect(JSON.stringify(result)).toContain("trace-1");
  expect(observer.onError).toHaveBeenCalledOnce();
  expect(observer.onTool).toHaveBeenCalledWith(
    "list_devices",
    "internal_error",
  );
});

test("an expected refusal keeps its code", async () => {
  const device = () => Promise.reject(new AppError("NOT_FOUND"));
  const { client, observer } = await connect({ device });
  const result = await client.callTool({
    ...{ name: "get_device", arguments: { deviceId: id } },
  });
  expect(JSON.stringify(result)).toContain("NOT_FOUND");
  expect(observer.onError).not.toHaveBeenCalled();
});

test("fields that the contract does not name never leave the server", async () => {
  const device = () =>
    Promise.resolve({
      ...{
        id,
        name: "one",
        os: "Linux",
        lastSeenAt: null,
        connected: false,
        revoked: false,
      },
      machineSecret: "canary",
    });
  const { client } = await connect({ device });
  const result = await client.callTool({
    ...{ name: "get_device", arguments: { deviceId: id } },
  });
  expect(result.structuredContent).toMatchObject({ name: "one" });
  expect(JSON.stringify(result)).not.toContain("canary");
});

test("wrong arguments never reach a service", async () => {
  const answer = vi.fn();
  const { client } = await connect({ answer });
  const target = { inputId: id, sessionId: id };
  for (const [name, args] of [
    ["approve_input", { inputId: id }],
    ["approve_input", { ...target, sourceRunId: id }],
    ["approve_input", { ...target, inputId: "1; DROP TABLE users" }],
    ["reply_to_input", target],
    ["reply_to_input", { ...target, text: "a", answers: ["b"] }],
    ["reply_to_input", { ...target, text: "/matka untrack" }],
  ] as const) {
    const result = await client.callTool({ name, arguments: args });
    expect([name, result.isError]).toEqual([name, true]);
  }
  expect(answer).not.toHaveBeenCalled();
});
