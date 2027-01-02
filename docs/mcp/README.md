# Connected agents (MCP)

An agent that you connect can follow chosen sessions on any of your machines. With separate permission it can also leave messages, answer what an agent asks, or ask you to decide. It signs in as you through Clerk and reaches Matka at one address, `/mcp`.

- [How the API maps to tools](api-parity.md)
- [Why each connection has its own OAuth client, and the tables](adr-001-connections-and-schema.md)

## Turn it on

1. Set `MATKA_MCP_URL` for the server, for example `http://127.0.0.1:4000/mcp`. Outside development it must be HTTPS. Tokens are made for exactly this address. Without it, `/mcp` does not exist.
2. In the Clerk dashboard, once for each instance:
   - Turn on audience claims for OAuth tokens, and turn off JWT access tokens. Matka refuses a token without an audience.
   - Add the 17 scopes below as custom scopes. Clerk's API cannot create them. Until then Clerk refuses to create a connection, and the page says that the sign-in provider did not accept it.
   - Leave dynamic client registration off.
3. Apply the migration with `pnpm db:migrate`. `0001` only adds five tables and two enums. The tools that start agents also need `0003`, which adds one table.

## Connect an agent

Open **Connected agents** in the dashboard, choose what the agent may see and do, and follow the steps shown there. They hold no secret. The agent's own machine does not have to be paired with Matka.

At first an agent may look at things but do nothing, and no session is assigned. You add each of these yourself:

| Choice                                   | Includes                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------- |
| Single sessions                          | Only those runs. A session that is shared again is a new run              |
| All sessions shared so far on a machine  | Runs whose first event reached the server before you assigned the machine |
| Also sessions that you share later on it | Later runs of that machine                                                |
| Everything you share, on every machine   | Later runs and machines too                                               |

Fewer permissions count at once. More permissions also need a new sign-in, because the agent's token does not have them yet. In Claude Code, first run `claude mcp remove matka`.

## Permissions

An agent can do something only if **all** of these allow it, checked again in the same transaction as the change: the token's scopes, the connection's scopes, the owner, the assignment, the session's own consent, and what the native agent supports.

| Scope                   | Lets it                                                                      | Given at first | The session must also                                         |
| ----------------------- | ---------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------- |
| `matka:connection:read` | See its own connection                                                       | Always         |                                                               |
| `matka:devices:read`    | See assigned machines                                                        | Yes            |                                                               |
| `matka:sessions:read`   | See assigned sessions and their progress                                     | Yes            | Be shared                                                     |
| `matka:events:read`     | See their events and subagents, no content                                   | Yes            | Be shared                                                     |
| `matka:logs:read`       | Read what they printed, as plain text                                        | No             | Send its terminal output                                      |
| `matka:inputs:read`     | See what they ask                                                            | Yes            | Have remote answers on                                        |
| `matka:messages:read`   | Look into mailboxes, and take messages out                                   | No             |                                                               |
| `matka:messages:write`  | Leave messages                                                               | No             | Allow messages in the dashboard                               |
| `matka:inputs:reply`    | Answer questions with text                                                   | No             | Have remote answers on                                        |
| `matka:prompts:send`    | Send messages that nobody asked for                                          | No             | Allow them, with `--prompts`                                  |
| `matka:inputs:approve`  | Approve permission requests                                                  | No             | Have remote answers on                                        |
| `matka:inputs:deny`     | Deny them                                                                    | No             | Have remote answers on                                        |
| `matka:inputs:escalate` | Mark a request for you to decide                                             | No             | Have an open request                                          |
| `matka:commands:run`    | Run `/compact` and `/review` of Codex                                        | No             | Allow them, with `--commands`                                 |
| `matka:agents:read`     | See where agents may be started, and what became of its own requests         | No             |                                                               |
| `matka:agents:start`    | Start agents, and resume ended sessions, also with a chosen model and effort | No             | Be on a machine that [allows it](../remote-launch.md#consent) |
| `matka:agents:stop`     | Stop what this connection started                                            | No             | The same                                                      |

Printed text comes from programs and other agents, and may try to give instructions. `get_session_log` says that it is data, but whether an agent keeps to that is up to its model. So the scope is never given by itself. A connection made earlier does not get it either. Change it on the page **Connected agents**.

No agent can pair or revoke a machine, change a connection, or turn on sharing, remote answers or messages. If part of a command was hidden as a secret, only a person can approve it.

## What reaches an agent

| Way                    | Claude Code                                    | Codex                                          | What Matka may say                                  |
| ---------------------- | ---------------------------------------------- | ---------------------------------------------- | --------------------------------------------------- |
| Approve or deny        | Yes                                            | Yes                                            | Passed on. Never that the action was done           |
| Answer a question      | Yes                                            | Not offered. Hooks do not see its questions    | Passed on                                           |
| Text to an idle agent  | Not offered. Its model is told to distrust it  | Only while it offers this, in a loaded session | Passed on                                           |
| Message at any time    | After its next tool, or as its turn ends       | Joins the running turn, or starts one          | Passed on. Never that the agent followed it         |
| Message in the mailbox | Fetched by a tool call or `matka-cli messages` | The same                                       | Waiting, or fetched. Never that it was read or done |

A message in the mailbox never interrupts an agent, wakes a session or moves on to a later run. An offline machine changes nothing: the message waits until it is fetched or expires. Reading over MCP opens no connection to any machine.

## Limits

| What                  | Limit                                                                     |
| --------------------- | ------------------------------------------------------------------------- |
| Requests              | 64 KiB each. 300 a minute for an address, 240 for a connection, 8 at once |
| Changes               | 30 a minute for a connection, including refused ones                      |
| Connections           | 20 active, each with up to 100 assignments, for 1 to 365 days             |
| Messages              | 4,000 characters, 20 waiting for a session, 1 minute to 7 days            |
| Taken out in one call | 5                                                                         |

## Threat model

| Threat                                             | What limits it                                                                                                                                                                                  |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A stolen token                                     | It works only here, only for that connection, for about a day. Revoking ends it at the next request. The tokens are in the agent's own storage, which Matka does not control                    |
| A token for another server, a session or a machine | Clerk is asked about every token, and the audience must match exactly. Other kinds are refused without being sent anywhere                                                                      |
| A token or a connection that ran out               | An expired token gets 401, and the agent renews it. An expired or revoked connection gets 403 and says where to make a new one, but only to its owner's agent with a valid token                |
| Clerk cannot be reached                            | Nobody gets in. The agent is told to try again, not to sign in                                                                                                                                  |
| Reading or changing for someone else               | Every query is limited to the owner and the assignment. Unknown and foreign IDs look the same                                                                                                   |
| Instructions hidden in messages or commands        | Tools say that such text is data. That is advice to a model and no protection. What protects is that approving is a separate permission that nobody has at first                                |
| An agent that claims to be a certain session       | A token proves a connection, not a session. Matka shows the connection's name, and no tool takes a source session                                                                               |
| Agents that answer each other forever              | Nothing is sent by itself. Mailboxes hold 20, changes are limited, and `receive_messages` leaves out the connection's own messages. Two agents that poll on their own can still talk in circles |
| Revoking while something is under way              | Both take the same lock. What was stored before stays valid, and messages that nobody fetched are withdrawn. An answer that was already stored is still delivered                               |
| Another program of the same user                   | It can read the agent's files, including tokens. It cannot be prevented at this level                                                                                                           |

**What revoking covers.** Each connection has its own OAuth client, so revoking one leaves the others alone. Agent sessions that share one configuration also share one connection. If Clerk cannot be reached, Matka still refuses the connection, and only the unused client stays at Clerk.

## Starting agents

An agent that may start others can make them work and cost money on your machine. So this needs all of: the scope, an assignment with **Also sessions that you share later on it**, and `matka-cli launch allow` on that machine. It sees folders by name only. It can stop only what it started itself. A repeated `idempotencyKey` starts nothing again. The four newer scopes are never given by themselves, and an existing connection does not get them. Add them to the connection, then sign the agent in again.

## Not possible yet

- `get_session_log`: Matka stores no transcripts (Tasks 24 to 26). Agents see kinds, counts and times.
- Proving which agent session is calling. That needs a bridge on the machine.
- Text into an idle Claude Code session, or an answer to Codex's own questions.
- More than one server process, because limits and signals are in memory.

## Development

`packages/mcp` holds the tools and the protocol. It calls `McpService`, which checks scopes and uses the dashboard's services. Add a tool there, then to the [parity table](api-parity.md), whose test fails otherwise. `pnpm test:mcp:gate` runs the campaign. See the [test plan](../testing/test-plan.md#mcp).
