# The connection of a machine

A paired machine keeps one outgoing WebSocket to the server for as long as its daemon runs. Everything that the daemon sends or receives while it works uses it: events, terminal output, questions, answers, reports and confirmations. The machine never listens for connections from outside.

It is open without any session, tracked or not, and closes only when the daemon stops, you log out, access ends, or the connection breaks. A daemon in the background behaves the same as one in a terminal.

```sh
matka-cli transport status   # state, last sign of the server, what waits
matka-cli status             # one line of it
```

| State                               | Meaning                                                             |
| ----------------------------------- | ------------------------------------------------------------------- |
| online                              | Connected, and the server said who it takes this machine for        |
| connecting                          | A first or a new attempt is under way                               |
| offline                             | The last attempt failed. The reason and the next attempt are shown  |
| none, because it is not paired      | Run `matka-cli login`. A running daemon connects at once            |
| refused                             | Access ended. It does not try that credential again. Log out and in |
| none, because the server is too old | It looks again from time to time                                    |

Online says nothing about storage. What still waits is counted apart, and is deleted only after PostgreSQL has it.

## What still uses HTTP

Pairing, `matka-cli login`, `matka-cli logout`, `matka-cli messages` and everything that people and connected agents do. The daemon has no HTTP fallback.

Older versions of Matka send over HTTP and open a socket only while a question waits. The server still speaks both, so machines can be updated one by one. The routes `/v1/events`, `/v1/runs/end` and `/v1/interventions` stay for them. Update the server first: a new daemon does not work with an old server and says so.

## Signing in

`GET /v1/device/socket` with `Authorization: Bearer <device token>` and the subprotocol `matka.v2`. The server decides before it answers 101:

| Answer | When                                                                                                      |
| ------ | --------------------------------------------------------------------------------------------------------- |
| 404    | Any other address, also one with a query. A token in an address is never looked at                        |
| 403    | An `Origin` header, which browsers always send                                                            |
| 400    | An unknown subprotocol or a malformed handshake                                                           |
| 401    | No credential, or one that is unknown, expired, revoked or meant for people or agents. All look the same  |
| 429    | More than 60 connections of one machine or 300 refused credentials from one address in a minute           |
| 503    | More than 256 handshakes wait for the database, one took longer than 5 seconds, or the server is stopping |
| 101    | Everything is in order. The first message carries the machine's ID and a new random generation            |

The machine is always the one of the credential. No message can name another. Headers must arrive within 10 seconds and fit into 16 KiB.

The token is in the header only. It appears in no address, subprotocol, log, status or error. The daemon accepts plain HTTP only for this computer, checks certificates as Node does, and follows no redirect. For an own authority, set `NODE_EXTRA_CA_CERTS`.

Access is checked again with every request and delivery, and for all connections together once a minute. Revoking a machine closes its connection at once. The daemon [renews its access](device-authentication.md#when-access-runs-out) long before it ends, and then connects again with the new token.

## Staying connected

- The server sends a ping every 30 seconds and closes after 10 seconds without a sign of life. The daemon reconnects by itself after 45 seconds of silence. No ping reads the database.
- After a failure the daemon waits 1 second, then twice as long each time, up to 60, with random variation. It never gives up. If the server names a time, it waits at least that long. Only 30 seconds of stable connection make it start at 1 second again.
- A machine has one connection. A new one replaces the old one, and what still arrives over the old one is ignored. Two daemons with the same copied credential therefore replace each other, ever more slowly, and both say so.
- With each connection, the daemon names its open questions, and the server sends what is undelivered. Batches without a confirmation are asked for or sent again.
- One message is written at a time: requests first, then events, then terminal output. A machine that does not read is disconnected at 512 KiB.

## Commands

A command is an answer, a [message](remote-answers.md#messages-at-any-time) or one of [the agent's own commands](native-commands.md), of a person or of a connected agent. Requests to [start, resume or stop an agent](remote-launch.md) use the same connection, but have a table and states of their own. No worker repeats them. The server sends one that is still valid again when the machine connects.

The server's first message says which of the newer kinds it takes: `launches`, `commands` and `subagents`. A daemon sends nothing that was not named there.

```
answer ─► one transaction: answer = command = outbox ─► NOTIFY ─► relay ─► delivery queue ─► gateway ─► daemon
                               │                                                               ▲
                               └── same process: at once ──────────────────────────────────────┘
```

| Word        | Meaning                                                               |
| ----------- | --------------------------------------------------------------------- |
| queued      | Redis has a request. Nothing is promised, and it can still be refused |
| committed   | PostgreSQL has it. It survives everything from here on                |
| sent        | It was written to a connection                                        |
| received    | The daemon has stored that it got it, and then confirmed              |
| handed over | The agent has it. What it does with it is another matter              |

- **The answer is committed directly**, not through the ingestion queue, because an agent waits for it. That queue exists for requests that nobody waits for.
- **The outbox is the row in `pending_inputs`.** An answer without a receipt is undelivered, so there can be no command without an outbox entry.
- **The relay** in apps/worker hears of each commit and looks every 5 seconds for what is left. It repeats a command after 15 seconds, then ever more slowly, up to 5 minutes. A delivery job carries only IDs, checks again whether anything is left to do, and ends. It never waits for a machine.
- **The gateway** sends a command up to three times, 10 seconds apart, until a receipt arrives. Each time ownership, consent, expiry and the run are checked again.
- **The daemon** stores the receipt before it acts. It recognizes a repeated command by its ID and does not act twice. An unclear effect is reported as uncertain and never repeated. A late report never changes a final state.

## Running it

Production needs PostgreSQL, Redis, the server and at least one worker:

| Variable                     | Where          | Notes                                                                                       |
| ---------------------------- | -------------- | ------------------------------------------------------------------------------------------- |
| `REDIS_URL`                  | Server, worker | With a password. Required in production. Without it, a development server stores all itself |
| `WORKER_COMMAND_CONCURRENCY` | Worker         | Default 4                                                                                   |

Run **one server process**. Connections are in its memory. Commands do reach another process, through PostgreSQL, but two processes cannot replace each other's old connection of the same machine. That needs a shared record of who is connected.

The server itself speaks HTTP, so a proxy in front must end TLS. It must:

- pass `/v1/live` with `Upgrade`, `Connection` and `Sec-WebSocket-*`, for [pages](remote-answers.md#how-pages-stay-current);
- pass `/v1/device/socket` with `Upgrade`, `Connection`, `Authorization` and `Sec-WebSocket-*`, over HTTP/1.1;
- not close quiet connections within 60 seconds. The server says something every 30, so nginx's own limit of 60 is enough;
- not write the `Authorization` header to its log, and not retry the request elsewhere.

`node apps/server/test/live/proxy.ts` has these settings for nginx and tries them: a daemon and a page connect through nginx 1.29 with TLS, stay connected for 75 quiet seconds, come back after nginx was killed, and leave no token in its log.

Each connection takes one file descriptor. The usual limit of 1,024 is too low for 1,000 machines.

## Measured

`node --expose-gc apps/server/test/live/link-load.ts`, on 2026-12-28 on one computer with 12 threads and 31 GiB. PostgreSQL 17 was real, the machines were simulated in another process, without TLS. Pings were sent every second instead of every 30.

| Machines | All connected | Memory each    | Processor, idle | Answer, median / 95% / 99% | Everybody back |
| -------- | ------------- | -------------- | --------------- | -------------------------- | -------------- |
| 1        | 11 ms         | Not measurable | 0.5%            | 20.9 / 20.9 / 20.9 ms      | 15 ms          |
| 10       | 44 ms         | Not measurable | 0.7%            | 81.7 / 88.8 / 88.8 ms      | 47 ms          |
| 50       | 99 ms         | Not measurable | 0.8%            | 101.5 / 136.3 / 148.3 ms   | 83 ms          |
| 100      | 140 ms        | 1.8 KiB        | 1.2%            | 117.3 / 166 / 179.6 ms     | 171 ms         |
| 500      | 1,166 ms      | 6.6 KiB        | 4.4%            | 112.9 / 266.1 / 289.6 ms   | 676 ms         |
| 1,000    | 1,565 ms      | 6.5 KiB        | 5.9%            | 148.4 / 348 / 364.6 ms     | 1,838 ms       |

The processor time is the share of one thread, and the memory is a rough value. "Answer" is the time from a person's click to the machine, for 20 at once and up to 200 machines. "Everybody back" is after all connections broke at the same moment. One thousand idle connections caused no database query at all.

## Tests

| Suite                                           | Real                                                   | Simulated                           |
| ----------------------------------------------- | ------------------------------------------------------ | ----------------------------------- |
| `apps/cli/test/link.test.ts`                    | The daemon's connection, WebSocket                     | The server                          |
| `apps/server/test/device-socket.test.ts`        | The gateway, WebSocket                                 | Services                            |
| `apps/server/test/link.integration.test.ts`     | TLS with an own authority, gateway, daemon, PostgreSQL | Clerk identity, some machines       |
| `apps/server/test/commands.integration.test.ts` | Redis, PostgreSQL, worker, gateway, one daemon         | Clerk identity, some machines       |
| `apps/server/test/live/cloud-lab.ts`            | Claude Code or Codex, hooks, daemon, PostgreSQL        | The model's answers, Clerk identity |

Unverified: a proxy on the internet, a second computer, macOS, several server processes.
