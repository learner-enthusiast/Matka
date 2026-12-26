import type { Family } from "../../family.ts";
import { openDelivery } from "../delivery.ts";

export const mcpDelivery: Family = {
  id: "mcp-delivery",
  title:
    "Agents' answers and messages on their way to real daemons, with outages",
  minimum: 2_000,
  environment:
    "The official MCP client over real HTTP, PostgreSQL, device WebSocket, daemons, local sockets and SQLite journals. Hooks and the messages command run the shipped code. The agents' payloads were captured, Codex's own server and the identity provider are stand-ins.",
  database: true,
  open: () => openDelivery({ overMcp: true }),
};
