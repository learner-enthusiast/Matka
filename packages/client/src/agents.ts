import {
  MCP_CALLBACK_PORT,
  mcpScopes,
  type ConnectionView,
  type McpAuditEntry,
  type McpClientKind,
  type McpScope,
  type MessageView,
} from "@matka/protocol";

export const clientNames: Record<McpClientKind, string> = {
  claude_code: "Claude Code",
  codex: "Codex",
  other: "Another MCP client",
};
export const connectionStates: Record<ConnectionView["state"], string> = {
  active: "Active",
  expired: "Expired",
  revoked: "Revoked",
};

/** What an agent may change, apart from what it may only look at. */
export const isChange = (scope: McpScope) =>
  !scope.endsWith(":read") || scope === "matka:messages:read";
export const scopeWords = (scopes: readonly McpScope[]) =>
  scopes
    .filter((scope) => scope !== "matka:connection:read")
    .map((scope) => mcpScopes[scope]);

export type SetupStep = { say: string; copy: string };
/**
 * How to connect the agent on its own machine. It holds no secret: the client
 * ID is public and access needs the person's sign-in. The scopes are named,
 * because an agent that asks for others is refused by the provider.
 */
export function setupSteps(
  {
    clientKind,
    oauthClientId,
    scopes,
  }: Pick<ConnectionView, "clientKind" | "oauthClientId" | "scopes">,
  resource: string,
): SetupStep[] {
  switch (clientKind) {
    case "claude_code":
      return [
        {
          say: "In a terminal, add Matka to Claude Code:",
          copy: `claude mcp add-json --scope user matka '${JSON.stringify({
            ...{ type: "http", url: resource },
            oauth: {
              ...{ clientId: oauthClientId, callbackPort: MCP_CALLBACK_PORT },
              scopes: scopes.join(" "),
            },
          })}'`,
        },
        {
          say: "Then sign in. Your browser opens:",
          copy: "claude mcp login matka",
        },
      ];
    case "codex":
      return [
        {
          say: "Add this to ~/.codex/config.toml:",
          copy: [
            "[mcp_servers.matka]",
            `url = ${JSON.stringify(resource)}`,
            `scopes = ${JSON.stringify(scopes)}`,
            "",
            "[mcp_servers.matka.oauth]",
            `client_id = ${JSON.stringify(oauthClientId)}`,
            'callback_url = "http://127.0.0.1/callback"',
          ].join("\n"),
        },
        {
          say: "Then sign in. Your browser opens:",
          copy: "codex mcp login matka",
        },
      ];
    case "other":
      return [
        {
          say: "Give your client these values. It has to support OAuth with PKCE, without a secret:",
          copy: [
            `Address: ${resource}`,
            `Client ID: ${oauthClientId}`,
            `Callback: http://127.0.0.1/callback, on any port`,
            `Scopes: ${scopes.join(" ")}`,
          ].join("\n"),
        },
      ];
  }
}

const actions: Record<string, string> = {
  connect: "You connected it",
  change: "You changed its access",
  revoke: "You revoked it",
  send: "Left a message",
  receive: "Read messages",
  approve: "Approved a request",
  deny: "Denied a request",
  reply: "Answered a question",
  escalate: "Asked you to decide",
  prompt: "Sent a message to an agent",
  command: "Ran a command of an agent",
  start: "Asked a machine to start an agent",
  stop: "Asked a machine to stop an agent",
};
const outcomes: Record<string, string> = {
  repeated: "Nothing changed, it had done so before",
  already_answered: "Too late, it was answered before",
  expired: "Too late, the request had expired",
  cancelled: "Too late, no answer was needed any more",
  unavailable: "The session could no longer be reached",
  forbidden: "Refused, it lacks the permission",
  not_found: "Refused, there is no such session or request for it",
  conflict: "Refused, it was not possible at that moment",
  rate_limited: "Refused, it asked too often",
  validation_error: "Refused, the answer did not fit",
  unauthenticated: "Refused, its access had ended",
};
/** One sentence about what an agent tried. A refusal never reads as done. */
export function agentActionText({ action, outcome }: McpAuditEntry): string {
  const what = actions[action] ?? action;
  const result = outcomes[outcome];
  return result ? `Tried: ${what.toLowerCase()}. ${result}.` : `${what}.`;
}

const messageStates: Record<MessageView["status"], string> = {
  queued: "Waiting in the mailbox. Nobody has read it",
  retrieved: "Fetched for the session. What the agent did with it is unknown",
  cancelled: "Withdrawn before anybody read it",
  expired: "Expired before anybody read it",
};
export const messageStateText = ({ status }: Pick<MessageView, "status">) =>
  messageStates[status];
