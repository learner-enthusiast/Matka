# ADR 001 · MCP connections and their tables

Status: **approved** by the owner on 2026-12-25, including the Clerk settings below.

## Connections

A connection must be revocable without affecting others. A Clerk access token names the person (`subject`) and the client (`client_id`), but no grant. Two agents that share a client ID cannot be told apart.

**Decision:** each connection gets its own public OAuth client (PKCE, no secret), created by the server through Clerk's API when the person adds the agent. The client ID then identifies the connection. Only the person who created it can use it. Revoking sets `revoked_at` first, which blocks the next request, and then deletes the client at Clerk.

| Alternative                      | Why not                                                                      |
| -------------------------------- | ---------------------------------------------------------------------------- |
| Client metadata documents (CIMD) | One client ID for everyone who uses that agent, so no independent revocation |
| Dynamic registration             | Opens a public endpoint for registering clients. Clerk advises against it    |
| Matka's own access token         | A second token system, and not Clerk OAuth                                   |

Limits: agent sessions that share one configuration share one connection. The caller is therefore shown as a client, never as a certain Claude Code or Codex session.

## Tables

Five new tables and two new enums. **No existing table, column, enum or migration changes.** Answers by MCP clients use the existing values `supervisor` in `responder_type`, `answer_channel` and `audit_actor_type`.

| Table                      | Holds                                                                                                                                                                | Rules                                                                                                                                                 |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mcp_connections`          | `id`, `user_id`, `name`, `client_kind`, `oauth_client_id`, `oauth_application_id`, `scopes`, `all_devices`, `created_at`, `expires_at`, `last_used_at`, `revoked_at` | FK to `users`. Unique `oauth_client_id`. Unique `(id, user_id)` for compound keys                                                                     |
| `mcp_assignments`          | `id`, `connection_id`, `user_id`, `device_id`, `session_id`, `future_runs`, `created_at`, `removed_at`                                                               | Compound FKs to the connection and to `devices (id, user_id)`, so accounts cannot mix. One active row per target. `session_id` null means the machine |
| `session_message_consents` | `session_id` (primary key), `user_id`, `enabled_at`, `disabled_at`                                                                                                   | FK to `sessions`. No row means no messages. Never carried to another run                                                                              |
| `session_messages`         | `id`, `connection_id`, `user_id`, `session_id`, `idempotency_key`, `body`, `body_digest`, `status`, `created_at`, `expires_at`, `retrieved_at`, `cancelled_at`       | Unique `(connection_id, idempotency_key)`. Index `(session_id, status, created_at)`. Checks tie each status to its time                               |
| `mcp_audit`                | `id`, `connection_id`, `user_id`, `action`, `session_id`, `pending_input_id`, `message_id`, `outcome`, `request_id`, `created_at`                                    | Append-only. No message text and no token. One escalation per connection and request                                                                  |

Enums: `mcp_client_kind` (`claude_code`, `codex`, `other`) and `session_message_status` (`queued`, `retrieved`, `cancelled`, `expired`).

`sessions` has no owner column, so the service checks a run's owner through its device, in the same transaction, as it does today.

A verified source run is left out. Without a local bridge that proves the calling session, a column for it would invite a false claim.

## Clerk settings this needs

Development instance only. The first two were changed on 2026-12-25. The scopes have to be made by the owner.

| Setting                   | Before | Now     | Why                                                         |
| ------------------------- | ------ | ------- | ----------------------------------------------------------- |
| `aud_claim_enabled`       | false  | true    | Otherwise a token cannot be tied to Matka's MCP address     |
| `oauth_jwt_access_tokens` | true   | false   | Opaque tokens can be revoked at once. JWTs last up to a day |
| Custom scopes `matka:*`   | none   | 11 keys | Clerk's API cannot create them. Only the dashboard can      |

Dynamic registration and CIMD stay off.
