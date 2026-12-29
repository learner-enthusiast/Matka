import type {
  CreateConnectionInput,
  McpAccess,
  McpScope,
} from "@matka/protocol";
import {
  device,
  permission,
} from "../../../../../apps/server/test/helpers/device.ts";
import {
  buildHarness,
  disposableDatabase,
} from "../../../../../apps/server/test/helpers/harness.ts";
import {
  allScopes,
  everything,
  MCP_RESOURCE,
  mcpClient,
  nothing,
} from "../../../../../apps/server/test/helpers/mcp.ts";
import { same } from "../../family.ts";

export { allScopes, device, everything, nothing, permission };
export type Device = Awaited<ReturnType<typeof device>>;
export type Harness = ReturnType<typeof buildHarness>;

/** Scopes by their last two words, which is how the tables here name them. */
export const scope = (name: string): McpScope => {
  const found = allScopes.find((one) => one === "matka:" + name);
  if (!found) throw new Error("No scope " + name);
  return found;
};
/** Written by hand from docs/mcp/api-parity.md, not taken from the product. */
export const scopeOfTool: Record<string, string> = {
  get_connection: "connection:read",
  list_devices: "devices:read",
  get_device: "devices:read",
  list_sessions: "sessions:read",
  get_session: "sessions:read",
  get_session_summary: "sessions:read",
  list_session_events: "events:read",
  list_subagents: "events:read",
  get_session_log: "logs:read",
  list_launch_targets: "agents:read",
  get_session_controls: "agents:read",
  get_launch: "agents:read",
  start_agent: "agents:start",
  resume_session: "agents:start",
  stop_agent: "agents:stop",
  run_command: "commands:run",
  list_pending_inputs: "inputs:read",
  get_pending_input: "inputs:read",
  reply_to_input: "inputs:reply",
  send_prompt: "prompts:send",
  approve_input: "inputs:approve",
  deny_input: "inputs:deny",
  escalate_to_human: "inputs:escalate",
  list_messages: "messages:read",
  get_message_status: "messages:read",
  receive_messages: "messages:read",
  send_message: "messages:write",
};
export const toolsFor = (scopes: readonly string[]) =>
  Object.keys(scopeOfTool)
    .filter((tool) => scopes.includes("matka:" + (scopeOfTool[tool] ?? "")))
    .sort();

/** Connections and the official client over HTTP, for any harness. */
export function agents(harness: Harness, origin: string) {
  // Tokens name the public address, which is not the listener's.
  const overHttp = {
    app: {
      request: (input: string | URL | Request, init?: RequestInit) =>
        fetch(
          (input instanceof Request ? input.url : String(input)).replace(
            new URL(MCP_RESOURCE).origin,
            origin,
          ),
          init,
        ),
    },
  } as unknown as Harness;
  const open: { close: () => Promise<void> }[] = [];
  const signIn = async (token: string) => {
    const client = await mcpClient(overHttp, token);
    open.push(client);
    return client;
  };
  const create = (
    owner: string,
    changes: Partial<CreateConnectionInput> = {},
  ) =>
    harness.human(owner).connections.create.mutate({
      ...{ name: "Helper", clientKind: "claude_code", expiresInDays: 90 },
      ...{ scopes: [...allScopes], access: everything, ...changes },
    });
  /** A new connection of this person, with a client that signed in. */
  const agent = async (
    owner: string,
    changes: Partial<CreateConnectionInput> = {},
  ) => {
    const connection = await create(owner, changes);
    const token = harness.oauth.token({
      ...{ subject: owner, clientId: connection.oauthClientId },
      scopes: connection.scopes,
    });
    return { ...(await signIn(token)), connection, token };
  };
  const hangUp = () => Promise.all(open.splice(0).map((one) => one.close()));
  /** After each scenario: at most 20 connections may be active. */
  const tidy = async (owner: string) => {
    await hangUp();
    const api = harness.human(owner);
    const { items } = await api.connections.list.query();
    for (const { id, state } of items)
      if (state === "active")
        await api.connections.revoke.mutate({ connectionId: id });
  };
  return { signIn, create, agent, hangUp, tidy };
}
export type Agent = Awaited<ReturnType<ReturnType<typeof agents>["agent"]>>;

/** The server behind a real listener, with a database of its own. */
export async function world(
  verifyOAuth?: Parameters<typeof buildHarness>[3],
  webOrigin?: string,
) {
  const { database, cleanup } = await disposableDatabase();
  const harness = buildHarness(database, {}, webOrigin, verifyOAuth);
  const server = await harness.listen();
  const { hangUp, ...clients } = agents(harness, server.origin);
  let people = 0;
  let used = 0;
  let current: { owner: string; machines: Device[] } | undefined;
  /**
   * People and machines have rate limits, and lists should stay short, so
   * both are changed regularly.
   */
  const advance = async (machines = 1, each = 20) => {
    if (used++ % each === 0) {
      const owner = `person${String(++people)}`;
      current = { owner, machines: [] };
      for (let n = 0; n < machines; n++) {
        const one = await device(harness, owner);
        same((await one.remote(true)).http, 200, "Remote answers");
        current.machines.push(one);
      }
    }
    return person();
  };
  /** Whoever the present scenario is about. */
  const person = () => {
    if (!current) throw new Error("Nobody is there yet");
    return current;
  };
  return {
    ...{ database, harness, server, ...clients, advance, person },
    async close() {
      await hangUp();
      await server.close();
      await cleanup();
    },
  };
}
export type World = Awaited<ReturnType<typeof world>>;

/** The message in an answer, which may come as an event stream. */
export const unwrap = (text: string) =>
  JSON.parse(text.replace(/^(?:event:.*\n|id:.*\n)*data: /u, "")) as object;

/** What a tRPC call failed with, or undefined. */
export const failure = (call: Promise<unknown>): Promise<string | undefined> =>
  call.then(
    () => undefined,
    (error: unknown) =>
      (error as { data?: { code?: string } }).data?.code ?? String(error),
  );
export type Access = McpAccess;
