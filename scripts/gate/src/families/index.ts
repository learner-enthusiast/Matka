import type { Family } from "../family.ts";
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
/** What came with the extension. It counts for itself, like the others. */
export const extensionFamilies: readonly Family[] = [
  runs,
  output,
  queue,
  upgrade,
  lifetime,
  prompts,
];
export const allFamilies = [...families, ...mcpFamilies, ...extensionFamilies];
