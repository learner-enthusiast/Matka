import type { Family } from "../family.ts";
import { agentHistory } from "./agents/history.ts";
import { agentLife } from "./agents/life.ts";
import { agentPayloads } from "./agents/payloads.ts";
import { agentSetup } from "./agents/setup.ts";
import { api } from "./api.ts";
import { delivery } from "./delivery.ts";
import { lifetime } from "./extension/lifetime.ts";
import { output } from "./extension/output.ts";
import { prompts } from "./extension/prompts.ts";
import { queue } from "./extension/queue.ts";
import { runs } from "./extension/runs.ts";
import { upgrade } from "./extension/upgrade.ts";
import { mcpBrowser } from "./mcp/browser.ts";
import { mcpDelivery } from "./mcp/delivery.ts";
import { mcpMessages } from "./mcp/messages.ts";
import { mcpOAuth } from "./mcp/oauth.ts";
import { mcpOwnership } from "./mcp/ownership.ts";
import { mcpProtocol } from "./mcp/protocol.ts";
import { protocol } from "./protocol.ts";
import { state } from "./state.ts";
import { storage } from "./storage.ts";
import { webFamily } from "./web.ts";

export const families: readonly Family[] = [
  ...[protocol, state, storage, api, delivery, webFamily],
];
export const mcpFamilies: readonly Family[] = [
  ...[mcpProtocol, mcpOAuth, mcpOwnership, mcpMessages],
  ...[mcpDelivery, mcpBrowser],
];
/** The same family with a smaller part in another gate. */
const share = (family: Family, minimum: number): Family => ({
  ...family,
  minimum,
});
/**
 * What came with the extension, and the older families that it touches. It
 * counts for itself, like the others. The parts follow the release document.
 */
export const extensionFamilies: readonly Family[] = [
  // The daemon, tmux and identity
  runs,
  // Hooks and the life of a session
  ...[share(protocol, 500), share(state, 800), share(storage, 500)],
  // From the terminal to the database
  ...[output, queue],
  // Accounts, ownership and MCP
  ...[share(api, 500), share(mcpOwnership, 600), share(mcpOAuth, 400)],
  // Connections
  ...[upgrade, lifetime, share(delivery, 500)],
  // Messages, answers and what agents do with them
  ...[prompts, share(webFamily, 400), share(mcpBrowser, 300)],
];
/** Every agent that Matka knows, with the same rules for all of them. */
export const agentFamilies: readonly Family[] = [
  ...[agentPayloads, agentLife, agentSetup, agentHistory],
];
export const allFamilies: readonly Family[] = [
  ...[...families, ...mcpFamilies],
  ...[runs, output, queue, upgrade, lifetime, prompts],
  ...agentFamilies,
];
