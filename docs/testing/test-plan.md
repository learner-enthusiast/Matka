# Test plan for remote answers

How Part 02 was verified, and how to repeat it. The outcome is in [results](results.md).

## Run it

```sh
pnpm check                                   # unit and integration tests, lint, types, builds
pnpm test:matka:gate --seed 1 --batch-size 250 --max-scenarios 12000
pnpm test:matka:gate --family delivery       # one family
pnpm test:matka:gate --resume                # after an interruption, for unchanged code only
pnpm --filter @matka/gate sensitivity        # do the tests notice planted defects?
pnpm --filter @matka/gate load               # speed and resources, separate from the campaign
pnpm --filter @matka/gate lab --record       # real agents, about 10 minutes
```

All of them need Docker and a build. The lab also needs Linux with `bwrap`, both agents, and the Clerk development keys in `.env` and `apps/web/.env.local`. It creates two Clerk test people and deletes them. Nothing uses your agents' accounts or calls a real model.

## What counts as a scenario

One generated input or schedule, run against the shipped code, with an expected outcome that a separate, simpler model calculates. Its ID is a hash of the complete input, so the same input counts once, however often it runs. Repetitions, shrinking and the inputs of old failures count as attempts only.

A failed batch counts nothing and stops the campaign. It leaves the seed, the failing input, the shrunk input and the message in the results. Nothing is retried. The report carries a fingerprint of all source files, and the campaign fails if they change while it runs.

| Family     | Least | Real                                                                                                    | Simulated                                   |
| ---------- | ----: | ------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `protocol` | 2,500 | Shipped adapters and schemas                                                                            | Hook payloads derived from captured ones    |
| `state`    | 2,000 | Shipped tracking and question state machines                                                            | The clock                                   |
| `storage`  | 2,000 | SQLite files, a daemon on its Unix socket, reopening without shutdown                                   | The server                                  |
| `api`      | 2,500 | HTTP, tRPC and transactions on PostgreSQL 17                                                            | Identity (a test verifier, not Clerk)       |
| `delivery` | 2,000 | Daemon, SQLite (in memory-backed files), Unix socket, HTTP, WebSocket, PostgreSQL, outages and restarts | The hook's agent, identity, the network cut |
| `web`      | 1,000 | Chromium, the dashboard's components, WebSocket, tRPC, PostgreSQL                                       | Identity, the daemon, page shell            |

The campaign therefore says nothing about real agents or Clerk. That is the task of the [live lab](live-evidence.md), whose journeys are counted separately.

## MCP

[Connected agents](../mcp/README.md) have a campaign of their own, counted separately, with the same rules:

```sh
pnpm test:mcp:gate --seed 1 --batch-size 250 --max-scenarios 12000
```

| Family          | Least | Real                                                                                    | Simulated                                        |
| --------------- | ----: | --------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `mcp-protocol`  | 1,500 | Official MCP client and raw requests over HTTP, production handler, PostgreSQL          | Identity provider                                |
| `mcp-oauth`     | 2,000 | Production token check with Clerk's SDK, production route, PostgreSQL                   | Clerk's answers, by a local server               |
| `mcp-ownership` | 2,500 | MCP client and dashboard client side by side, shared services, PostgreSQL               | Identity provider, machines without a daemon     |
| `mcp-messages`  | 2,500 | Mailboxes, decisions and records in PostgreSQL, one after another and at once           | Identity provider, machines without a daemon     |
| `mcp-delivery`  | 2,000 | MCP client, daemon, SQLite, Unix socket, WebSocket, shipped hook and `messages` command | The hook's agent, identity provider, network cut |
| `mcp-browser`   | 1,500 | Chromium, the dashboard's components, PostgreSQL, MCP client that checks the effect     | Identity provider, page shell                    |

None of it proves a sign-in at the real Clerk or a real agent as the caller. That is what the live lab is for. Real Claude Code and Codex, in homes of their own, call the tools and are the sessions that get answers and messages. The model is a script:

```sh
pnpm --filter @matka/gate lab:mcp --identity clerk --record
pnpm --filter @matka/gate lab:mcp --identity stand-in --record
pnpm --filter @matka/gate load:mcp
```

With `clerk`, the agents sign in through Clerk's OAuth with test people that are deleted afterwards. It needs the [custom scopes](../mcp/README.md#turn-it-on). With `stand-in`, the lab hands out the tokens, so it proves nothing about sign-in.

With real models, `lab/real.ts` uses the sign-in and the plan of whoever starts it. It mounts the sign-in read-only and needs PostgreSQL, Docker and the worker image. `REAL_PHASES=mcp,expiry` repeats only a part:

```sh
docker build -f apps/worker/Dockerfile -t matka-worker .
cd scripts/gate && MATKA_TEST_DATABASE_URL=… node lab/real.ts
```

## Extension

[Managed runs](../managed-runs.md), [terminal output](../terminal-output.md), [the machine's connection](../device-connection.md) and [messages](../remote-answers.md) have a third campaign, with the same rules. It needs tmux as well:

```sh
pnpm test:extension:gate --seed 1 --batch-size 250 --max-scenarios 12000
pnpm --filter @matka/gate load:queue         # a flooded queue, and a worker that dies
node --expose-gc apps/server/test/live/link-load.ts   # 1 to 1,000 connected machines
```

| Family     | Least | Real                                                                                    | Simulated                                                                      |
| ---------- | ----: | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `runs`     | 1,500 | SQLite opened by three users at once, private tmux servers with real programs           | The clock, the agents and their hooks                                          |
| `output`   | 1,200 | The cleaner, SQLite files, delivery with its deadlines, reopening without shutdown      | The clock, tmux, the network, the server                                       |
| `queue`    |   800 | Redis, BullMQ, workers, PostgreSQL and its notifications                                | The machine and its socket. Workers end like after a crash, but in one process |
| `upgrade`  | 1,500 | HTTP and TLS, the production handshake, credentials and tickets in PostgreSQL           | A person's identity                                                            |
| `lifetime` | 1,000 | Two servers with a database between them, sockets, the client of the page and the phone | Identity, the worker's process                                                 |
| `prompts`  | 1,500 | HTTP, tRPC, MCP with the official client, machine connections, PostgreSQL               | Identity, the agents' side of the machine                                      |

The other 4,500 come from families above, with inputs of their own seed: `protocol` 500, `state` 800, `storage` 500, `api` 500, `delivery` 500, `web` 400, `mcp-ownership` 600, `mcp-oauth` 400 and `mcp-browser` 300. They ran in their own campaigns too, so the totals of the three campaigns must not be added up as if all were different kinds of test.

## All agents

What Matka does with each of the seven agents has a fourth campaign, with the same rules. It needs no database:

```sh
pnpm test:agents:gate --seed 1 --batch-size 100 --max-scenarios 12000
```

| Family           | Least | Real                                                                    | Simulated                                                     |
| ---------------- | ----: | ----------------------------------------------------------------------- | ------------------------------------------------------------- |
| `agent-payloads` | 4,500 | The shipped adapters                                                    | Payloads: what the agents really sent, with generated changes |
| `agent-life`     | 4,000 | Hook handler, daemon, socket and run store. Three agents with equal IDs | The agents, played with those payloads                        |
| `agent-setup`    | 1,500 | Setup and uninstall, in files that a person already uses                | The programs, which only say a version                        |
| `agent-history`  | 1,500 | Finding one conversation and its folder                                 | The agents' files, written in their form                      |

On 2026-12-28, **12,024 distinct scenarios passed** in 122 batches, with 12,049 attempts and 0 failures: `agent-payloads` 4,696, `agent-life` 4,174, `agent-setup` 1,566 and `agent-history` 1,588. Every batch is in [agents-campaign.json](results/agents-campaign.json).

What is expected is written by hand in `src/families/agents/speech.ts` and in each family. It is not taken from the adapters.

These are not runs of an agent. For that, `slowMany` starts [real processes](../../scripts/agent-probe/README.md) of Copilot CLI and Gemini CLI, which are counted separately.

## Edge cases

| Area        | Covered by                                                                                                                                                                                                                                                                                   |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hook input  | `protocol`: missing and extra fields, Unicode, right-to-left and invisible characters, control characters, oversized and malformed input, secrets, commands too long to show, all event types                                                                                                |
| Order       | `state`, `api`: duplicates, gaps, overlaps, changed repetitions, same folder, same session ID in both agents, resume, late events                                                                                                                                                            |
| Failure     | `storage`, `delivery`: crash before and after each step, lost answers before and after commit, offline, restart of server and daemon. The lab stops PostgreSQL                                                                                                                               |
| Permission  | `api`: every endpoint × owner, other person, own and foreign machine, no token, broken token, revoked × own, foreign and unknown IDs. Changed cursors                                                                                                                                        |
| Connection  | `delivery`: answer before connecting, two connections, malformed frames, wrong run, answer after the end of consent, races between machine and page                                                                                                                                          |
| Page        | `web`: two pages at once, keyboard only, hostile and very long text, 320 to 1,400 pixels, axe-core, state on the page against the row in the database                                                                                                                                        |
| Not covered | Too many or oversized frames, silent machines, slow readers, a full queue and page filters have ordinary tests only. A full disk is tested for setup only. Clock changes on the machine, several server processes, a real power failure, screen readers and very large accounts have no test |

## Batches

Each batch has its own process, PostgreSQL database and temporary directory. All batches share one container with a random name, a label and no volume. After each batch its database and files are removed. At the end, and after Ctrl+C, the container goes too. The runner touches only names that it created.

`docs/testing/results/campaign.json` lists every batch with its seed, count, time and digest. The IDs of all scenarios are in `campaign.ids.json`.

## References

Read on 2026-12-28. The tests follow these, and not what other projects do.

| Source                                                                                                                                       | What the tests take from it                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| [RFC 6455](https://www.rfc-editor.org/rfc/rfc6455.txt), 4.2 and 10                                                                           | What a valid handshake is, and that a server answers a wrong one with an HTTP error. `upgrade`                                      |
| [OWASP, WebSocket security](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html)                              | No token in an address, check `Origin`, authorize each message, limit size and rate. `upgrade`, `lifetime`                          |
| PostgreSQL 17, [NOTIFY](https://www.postgresql.org/docs/17/sql-notify.html) and [LISTEN](https://www.postgresql.org/docs/17/sql-listen.html) | Nothing is announced before the commit, repeats may be merged, and a new listener has to read the state itself. `queue`, `lifetime` |
| [BullMQ, stalled jobs](https://docs.bullmq.io/guide/jobs/stalled)                                                                            | A job of a dead worker is given to another one, so it may be done twice, and PostgreSQL has to recognize it. `queue`                |
| [Redis, persistence](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/)                                             | Redis can lose what it accepted last, so its acceptance deletes nothing on the machine. `queue`, `output`                           |
| [SQLite, pragmas](https://www.sqlite.org/pragma.html)                                                                                        | What survives a crash with `WAL` and `synchronous`. `storage`, `output`                                                             |
| [Claude Code, hooks](https://code.claude.com/docs/en/hooks)                                                                                  | Which hooks exist, what they may answer, and how long their text may be. `protocol`, live labs                                      |
| [Codex, app server](https://developers.openai.com/codex/app-server)                                                                          | Starting a turn, adding to one, and which transports are experimental. Live labs                                                    |
| [MCP, authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)                                           | A token must have been made for this server. `mcp-oauth`                                                                            |
| [WCAG 2.2](https://www.w3.org/TR/WCAG22/)                                                                                                    | Contrast of 4.5:1, and targets of at least 24 by 24 pixels. `web`, `mcp-browser`, phone lab                                         |
| [Clerk, test addresses](https://clerk.com/docs/guides/development/testing/test-emails-and-phones)                                            | Test people for whom no mail is sent. Live labs                                                                                     |
| [fast-check](https://fast-check.dev/docs/introduction/)                                                                                      | Generated inputs from a seed, and shrinking of failures                                                                             |
| [tmux](https://man7.org/linux/man-pages/man1/tmux.1.html)                                                                                    | Detaching, and exact targets. `runs`                                                                                                |
