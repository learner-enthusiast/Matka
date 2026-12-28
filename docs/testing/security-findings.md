# Security review

Of remote answers, on 2026-12-25. No known critical or high finding is open. This was a review by the implementer, not an independent one.

## Checked

| Risk                                   | What prevents it                                                                                    | Evidence                                                     |
| -------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Reading or answering for someone else  | Every query is limited to the owner. Foreign and unknown IDs look the same                          | `api` family, J22                                            |
| A foreign or stolen machine credential | Bound to its device. Checked for every request, frame and delivery                                  | J23, J35, J36                                                |
| Mixing up credentials                  | Machine and person tokens are accepted only by their own endpoints                                  | Contract snapshots, J23                                      |
| Answer to the wrong session or run     | The answer names question and run. Both are compared on the server, in the daemon and before output | `state` and `delivery` families, planted defects, J10 to J15 |
| Two different answers                  | First one wins in a transaction                                                                     | `api` family, J18                                            |
| Applying an answer twice               | Start of delivery is on disk first. An unclear one is not repeated                                  | `storage` and `delivery` families                            |
| Approving something unseen             | Approve is missing when the text was cut or is unknown. Invisible characters are shown              | `protocol` family                                            |
| An agent approves itself               | `remote` refuses to run inside an agent's shell, and needs `--yes`                                  | `apps/cli/test/remote.test.ts`                               |
| Secrets in stored commands             | Recognized patterns are hidden on the machine                                                       | `protocol` family, J24                                       |
| Script in the page                     | Text is only ever rendered as text                                                                  | `web` family with hostile text                               |
| Tokens in addresses or logs            | Header only. Logs are searched after each run                                                       | J40, `api` family                                            |
| Another site opens the connection      | Requests with a foreign origin are refused                                                          | J23, contract snapshots                                      |
| Flooding                               | Limits per address, machine, connection and frame                                                   | Contract test, `delivery` family                             |
| A planted Codex socket                 | Target and directory must belong to the user, and others cannot write                               | `apps/cli/test/codex-thread.test.ts`                         |

## Accepted, and worth knowing

| Finding                                                                                | Severity | Why, and what would help                                                                             |
| -------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------- |
| Whoever takes over the Matka account can approve commands in opted-in sessions         | Inherent | It is the feature. The terms say so. A second factor in Clerk helps                                  |
| Not every secret in a command is recognized                                            | Medium   | Patterns cannot be complete. The terms say so before consent                                         |
| Questions and answers are stored without encryption of their own or automatic deletion | Medium   | Decide on a retention period before real use                                                         |
| Any program of the same user can talk to the daemon and to Codex                       | Low      | It could also change the agent's files. It cannot be prevented at this level                         |
| The check whether an agent runs `matka remote` looks at environment variables          | Low      | A determined program can remove them. It is a guard against mistakes and suggestions, not a boundary |
| People behind one address share the limit of 300 page requests a minute                | Low      | One can slow the others down. The agent's own prompt still works. A limit per account would help     |
| Limits and signals live in one process                                                 | Low      | Several servers need a shared store first                                                            |

## Phone app, 2026-12-26

Also reviewed by the implementer. No critical or high finding is open. M numbers are journeys in [mobile evidence](mobile-evidence.md).

| Risk                                               | What prevents it                                                                                                         | Evidence                              |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| The server accepts more sign-in tokens than before | Off by default. A token that names an origin still needs an allowed one. Signature, expiry and issuer are always checked | `apps/server/test/clerk.test.ts`, M02 |
| Tokens readable on the phone                       | Only in the encrypted store, excluded from backups                                                                       | `test/lib.test.ts`, `app.json`        |
| A token sent to the wrong place                    | HTTPS or loopback only, no redirects, no cookies                                                                         | `test/lib.test.ts`                    |
| A link opens someone else's session                | The server checks the owner. Without a sign-in there is only the sign-in screen                                          | M14, M23                              |
| Content of the previous person                     | Everything hangs on the account ID                                                                                       | M23, `test/screens.test.tsx`          |
| An approval sent later than meant                  | Failed answers are never kept                                                                                            | M16                                   |
| Secrets in the app                                 | Only public values are built in. The bundle was searched for the values in `.env`                                        | [Mobile evidence](mobile-evidence.md) |
| Private text in the phone's log                    | The app logs nothing                                                                                                     | M25                                   |

| Finding                                                | Severity | Why, and what would help                                                                        |
| ------------------------------------------------------ | -------- | ----------------------------------------------------------------------------------------------- |
| Whoever holds the unlocked phone can approve commands  | Medium   | Asking for a fingerprint before approving would help. Not built                                 |
| Screenshots and the app switcher can show a command    | Low      | Android could block both, but people also need screenshots for help                             |
| An answer from the phone is stored as given on the web | Low      | `answered_via` is always `web`. Who answered, and when, is correct. Nothing shows the field yet |

## Connected agents (MCP), 2026-12-26

Also reviewed by the implementer. No critical or high finding is known to be open. The [threat model](../mcp/README.md#threat-model) has the reasons. The families are those of the [MCP campaign](test-plan.md#mcp).

| Risk                                                 | What prevents it                                                                                       | Evidence                                   |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| A token for another server, client or person         | Clerk is asked about each token. Audience, client and subject must all match a stored connection       | `mcp-oauth`, planted defects               |
| Session or machine tokens used for MCP               | Refused before anything is sent to Clerk                                                               | `mcp-oauth`                                |
| An agent that reaches more than was assigned         | Owner and assignment are part of every query, and are checked again inside the change                  | `mcp-ownership`, planted defects           |
| An agent that approves what nobody saw               | Approving is a permission of its own. A request with a hidden part is left to a person                 | `mcp-messages`, `mcp-delivery`             |
| An answer by an agent that looks like a person's     | Stored as `supervisor`, and shown as such                                                              | `mcp-delivery`, planted defect             |
| Revoking while something is being changed            | One lock order. The connection is read again in the transaction                                        | `mcp-messages`                             |
| Text that hides its direction or controls a terminal | Such symbols are refused in messages                                                                   | `mcp-protocol`, planted defect             |
| A client left at Clerk after revoking                | Matka refuses first and then removes it. If that fails, the client stays there without any access here | `apps/server/test/mcp.integration.test.ts` |

| Finding                                                               | Severity | Why, and what would help                                                                       |
| --------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------- |
| An agent that may approve can be talked into it by text that it reads | Medium   | Nobody has the permission at first, and the dashboard warns. No technical limit can prevent it |
| A connection cannot prove which agent session is calling              | Low      | It would need a bridge on the machine                                                          |
| Tokens lie in the agents' own storage                                 | Low      | They end after about a day, work only for one connection, and can be revoked                   |
| Two agents that poll on their own can answer each other without end   | Low      | Mailboxes and changes are limited, and the owner can revoke either one                         |

## The connection of a machine, 2026-12-26

Also reviewed by the implementer. No critical or high finding is known to be open. How it works is in [the connection of a machine](../device-connection.md). The evidence is `apps/server/test/link.integration.test.ts` and `commands.integration.test.ts` there, unless something else is named.

| Risk                                                  | What prevents it                                                                                          | Evidence                                         |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Someone without a credential is upgraded first        | Everything is decided before 101. Fifteen kinds of wrong requests got none, over TLS                      | "says 101 to nobody else"                        |
| A credential reaches a false server                   | Certificates and names are checked, no redirect is followed, plain HTTP only on this computer             | A foreign authority and a wrong name got nothing |
| A token in an address, log or status                  | Header only. An address with a query is refused without a look at it                                      | Logs and status are searched                     |
| A browser of the owner is used to connect             | Any `Origin` is refused, and a cookie is no credential                                                    | Same test                                        |
| One machine speaks for another                        | The device comes from the credential. IDs of others are answered like unknown ones                        | "nobody reaches the questions"                   |
| Access ends while connected                           | Signal at once, all connections each minute, and the database at every use                                | "access that ends"                               |
| Revoked between the check and the upgrade             | The connection listens for revocation first and then reads the credential again                           | `apps/server/test/device-socket.test.ts`         |
| An old connection still acts                          | A random generation for each, newest wins, and what arrives over the old one is ignored                   | "the newest connection counts"                   |
| Forged jobs in Redis                                  | Redis needs a password. Jobs are parsed, and owner, consent and state are checked again before each write | "with every right checked"                       |
| A command is applied twice or after its time          | Same ID, receipt on disk first, expiry checked at each step, nothing unclear is repeated                  | Delivery tests, `delivery` family                |
| Flooding by handshakes, frames or a reader that stops | Limits for address, machine, handshakes under way, frame size, frames a minute and unread bytes           | Socket tests, load of 1,000 machines             |

| Finding                                                          | Severity | Why, and what would help                                                                                                    |
| ---------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------- |
| Behind a proxy, refused credentials are counted for the proxy    | Medium   | After 300 in a minute nobody new can connect until it is over. Existing connections stay. The proxy has to limit by address |
| A copied credential can push the real machine off its connection | Medium   | Both replace each other and say so. Revoking ends both. Binding to a key would help                                         |
| An expired credential can stay connected for up to a minute      | Low      | It can do nothing in that time, since every use is checked                                                                  |

## Managed runs, terminal output, messages and pages, 2026-12-28

Also reviewed by the implementer. No critical or high finding is known to be open. The families are those of the [extension's campaign](test-plan.md#extension).

| Risk                                                     | What prevents it                                                                                                                                                                  | Evidence                                                          |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Private output leaves the machine unnoticed              | Three separate choices, each off at first. The worker checks them again before it stores                                                                                          | `output`, `queue`, `apps/server/test/batches.integration.test.ts` |
| Output is lost because something said "accepted"         | The machine deletes only after PostgreSQL has committed. Age never deletes what waits                                                                                             | `output`, `queue`, [load of the queue](results/load-queue.json)   |
| Output controls the reader's terminal or page            | Everything but text, colors and simple movement is removed on the machine. Pages show text only                                                                                   | `output`, `web`                                                   |
| Deleted output comes back or stays visible               | One empty row stays for each stream, and pages look after every break whether their position still exists                                                                         | `queue`, `lifetime`                                               |
| A program of someone else is stopped or attached         | A run has its own tmux server, and process, start time and random ID must all match                                                                                               | `runs`                                                            |
| Another session gets the message                         | Owner, session, run and machine are part of every step, and are compared again on the machine                                                                                     | `prompts`, `delivery`, live labs                                  |
| A message turns into a command for a shell               | It is never typed and never part of a command line. Claude Code gets it as a hook's answer, Codex over its local server                                                           | `prompts`, live labs                                              |
| A message arrives late or twice                          | It has an expiry, an ID and a receipt on disk before anything happens. What is unclear is not repeated                                                                            | `prompts`, `delivery`                                             |
| A ticket for a page's connection is stolen or used again | Works once, within 30 seconds, for one person. It is in a header, not in the address. Pages of other sites are refused, and an open page has to show a new ticket again and again | `upgrade`                                                         |
| A page watches a foreign session                         | Checked when it asks and again while it runs. Foreign and unknown IDs look the same                                                                                               | `lifetime`, `prompts`                                             |
| SQL in any input                                         | Values are only ever parameters. A test refuses new code that does otherwise                                                                                                      | `apps/server/test/injection.integration.test.ts`                  |
| A page that does not read uses up memory                 | Notices are merged, unread bytes are limited, and nothing is sent to a closed page                                                                                                | `lifetime`, `apps/server/test/live-socket.test.ts`                |

| Finding                                                        | Severity | Why, and what would help                                                                                         |
| -------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------- |
| Not every secret in terminal output is recognized              | Medium   | Patterns cannot be complete, and a password without a known form stays visible. Output is therefore off at first |
| Output and messages are stored without encryption of their own | Medium   | Like questions and answers. Output has a retention time, the others do not                                       |
| A machine shows a message without saying who sent it           | Low      | A person and a connected agent look the same to the session. The account's history has the difference            |
| Any program of the same user can read `logs.db`                | Low      | It is readable by that user only, and cannot be protected from them at this level                                |
