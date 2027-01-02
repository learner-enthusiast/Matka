# Terminal output

Matka can keep what a [managed run](managed-runs.md) prints, on your computer. It is off until you turn it on for one run. A second choice sends it to your account, where you can follow it in the dashboard and the phone app.

## Use it

| Command                                   | Effect                                                            |
| ----------------------------------------- | ----------------------------------------------------------------- |
| `matka-cli run claude --keep-output`      | Starts an agent and keeps its output from the start               |
| `matka-cli logs`                          | Lists runs whose output is kept                                   |
| `matka-cli logs <run>`                    | Prints the last 200 lines. In the interface, `/logs` follows them |
| `matka-cli logs <run> keep`, `pause`      | Starts keeping it now, or stops for a while                       |
| `matka-cli logs <run> delete --yes`       | Deletes what was kept, and stops                                  |
| `matka-cli logs <run> upload`, `unupload` | Sends new output to your account, or stops                        |

Matka refuses these commands in a shell that belongs to an agent.

## Three different sources

| Source             | What it is                                           | State                                              |
| ------------------ | ---------------------------------------------------- | -------------------------------------------------- |
| Hooks              | Exact facts, such as "a tool started". Metadata only | [Tracked sessions](local-monitoring.md)            |
| Terminal output    | What was drawn on the screen of a managed run        | This document                                      |
| Native transcripts | The agents' own files with prompts and answers       | Not read. Their formats are not a stable interface |

They are never mixed. Output is not used to guess what an agent does. Status, questions and approvals come from hooks only.

## What is kept and what is not

- Only what the program printed. Matka does not record keys. An agent shows what you type in its interface, so that is included.
- Not an exact picture. Matka keeps text, colors and simple cursor movement. It removes everything else, such as window titles, links, clipboard access and questions to the terminal.
- **Matka hides what looks like a secret, but it cannot find every one.** It knows common formats, also in parts, in color or across wrapped lines. A password without a known form, or one drawn letter by letter, remains visible.
- Hiding happens before anything is written to a file. The original is never stored.
- Where something is missing, a gap says why and how many bytes.

| Limit              | Value                                                             |
| ------------------ | ----------------------------------------------------------------- |
| Each run           | 8 MiB. The oldest part is removed first                           |
| Waiting to be sent | 32 MiB. New output then becomes a gap. Nothing waiting is deleted |
| The whole file     | 192 MiB, `~/.matka/logs.db`, readable only by you                 |
| Time               | The local copy goes 7 days after the run ended                    |
| Not delivered yet  | No time limit. What the server refused for good goes after 7 days |

## How it works

```
agent ─► private tmux ─► receiver ─► logs.db ─► daemon ─► connection ─► gateway ─► Redis ─► worker ─► PostgreSQL
              pipe-pane    cleans     0600      batches               checks     queue    stores      receipt
```

One receiver for each run reads the output from tmux, cleans it and writes it to the file. It needs no daemon. If it is killed, the daemon starts another and records the gap.

### Two confirmations

| Reply             | Means                                     | The machine                                      |
| ----------------- | ----------------------------------------- | ------------------------------------------------ |
| `batch_accepted`  | Redis has it                              | Waits up to 30 seconds more. **Deletes nothing** |
| `batch_persisted` | PostgreSQL has committed                  | Deletes its copy                                 |
| `batch_retry`     | Not now, and when                         | Keeps it and waits                               |
| `batch_unknown`   | The server never had it, or Redis lost it | Sends the same batch again                       |
| `batch_rejected`  | Never, and why                            | Stops that stream, keeps the batch, and says so  |

- Without `batch_accepted` within 5 seconds, or `batch_persisted` within 30, the machine first asks for the state. It then repeats after 1 second or more, at most 60, with random variation. After 5 failures, `matka-cli status` and `matka-cli doctor` say so. It never gives up.
- A batch never changes after its first sending. It has an ID and a SHA-256 of its content, holds at most 256 KiB, and belongs to one stream. Each stream has one batch under way, and a machine at most four.

### On the server

- **Gateway** (`apps/server/src/realtime/batch-ingress.ts`). Checks the content, the credential, the consent and the rate of each machine, then passes the batch to Redis. It holds none itself. [The connection of the machine](device-connection.md) brings them.
- **Queue** (`packages/queue`). Three BullMQ queues: `critical` for events that people wait for, `events` and `terminal`. The bytes in each are limited to 32, 64 and 128 MiB. If one is full or Redis is away, the machine keeps the batch.
- **Worker** (`apps/worker`). Takes a batch when it has room, checks everything again and stores it in one transaction. Then it announces the result through PostgreSQL. If that is lost, the machine asks and gets the stored receipt.
- **Receipt.** One batch is one row in `transcript_entries`, with its ID, digest and position. So the receipt and the content cannot be stored apart. No table or column was added.
- **Order.** A stream continues exactly where its last row ended. A repeat changes nothing. Other content under a known ID is refused.
- **Failures.** A job is tried 8 times, up to 30 seconds apart, and then stays for a day without blocking others. When the machine sends it again, it starts over. What was refused for good loses its content at once.

Redis is a queue, not a record. If it loses everything, the machines send it again.

### Consent and reading

Sending needs three choices: the session is shared, `upload` for this run, and "terminal output" in the account's settings, which is off at first. The worker checks again, so a batch on its way is refused after you change your mind. `unupload`, `unshare`, `untrack` and `logout` stop it and delete what was not sent. Earlier output is never sent.

Only the owner can read it, and [connected agents](mcp/README.md#permissions) to which the owner gave the scope `matka:logs:read`. `sessions.removeTerminal` deletes the text, and so does the worker after the account's number of days, 30 at first. One empty row for each stream stays, so that a late repeat cannot bring the text back.

### On the page and the phone

A session's page shows its output under **Terminal**, and the phone app behind **Terminal output**.

- It is drawn by a terminal emulator without a screen, `@xterm/headless`, and shown as plain text with colors. So what a program prints cannot become a link, a picture, a script or an access to the clipboard. There is no way to type.
- Each start of a program is a stream of its own. They are never mixed, and up to five can be chosen on the page.
- The server sends it over [the page's connection](remote-answers.md#how-pages-stay-current), from a position in the database. After a break it goes on from there, without a gap or a repetition. It checks the rights at every step.
- A page that is slower than the output skips to the newest part, and older output can be loaded. Where output is missing, the text says why.
- **Pause** stops the sending, and **Follow** goes on where it stopped. The filter works on what the page has.
- **Delete…** removes what the server stored for this session. Open pages remove it at once, and others as soon as they are connected again.

| Limit                           | Value             |
| ------------------------------- | ----------------- |
| Lines on the page               | Newest 500        |
| Pieces kept to draw it again    | 200               |
| Sessions followed by one page   | 4                 |
| One answer to a connected agent | 20,000 characters |

## Run the queue and the worker

Production needs both. For development, set `REDIS_PASSWORD` and `REDIS_URL` in `.env`, as in `.env.example`. A development server without `REDIS_URL` stores batches itself, without a queue.

```sh
pnpm queue:up      # Redis 7.4 on 127.0.0.1, with a password and a named volume
pnpm dev:worker
```

`WORKER_COMMAND_CONCURRENCY`, `WORKER_CRITICAL_CONCURRENCY`, `WORKER_EVENTS_CONCURRENCY`, `WORKER_TERMINAL_CONCURRENCY` and `WORKER_DATABASE_CONNECTIONS` default to 4, 2, 3, 5 and 10. The worker refuses a Redis without a password. SIGTERM lets running jobs finish.

### In Docker

```sh
docker build -f apps/worker/Dockerfile -t matka-worker .
docker run -d --restart unless-stopped --read-only --cap-drop ALL \
  -e DATABASE_URL -e REDIS_URL matka-worker
```

The image has no root user and no `.env` file, and needs about 45 MB of memory. Several may run at once. Give it at least 10 seconds to stop.

### When something breaks

A machine keeps every batch in SQLite until PostgreSQL has it, so a failure costs time and no output. `apps/server/test/live/worker-containers.ts` checks that with three worker containers and 40 simulated machines. Every line has to arrive once and in order. Results of 2026-12-26:

| What breaks while output is flowing     | All of it stored after |
| --------------------------------------- | ---------------------- |
| One worker is killed                    | 59 s                   |
| All three are killed for 3 seconds      | 68 s                   |
| Redis is killed for 2 seconds           | 10 s                   |
| PostgreSQL is killed for 2 seconds      | 13 s                   |
| One worker has no network for 5 seconds | 10 s                   |
| One worker is frozen for 45 seconds     | 47 s                   |
| One worker is stopped with SIGTERM      | 12 s                   |

The times include 2,400 new batches. A killed worker's jobs wait until its lock ends, which takes 30 to 60 seconds. Only the machines with such a job wait that long.

Measured on one computer with PostgreSQL and Redis in containers, on 2026-12-26, for 100 streams:

| Jobs at once | 16 KiB batches | 200 KiB batches  |
| ------------ | -------------- | ---------------- |
| 1            | 114 per second | 42, or 8 MiB/s   |
| 5            | 220 per second | 97, or 19 MiB/s  |
| 10           | 297 per second | 116, or 23 MiB/s |

Five is the default. Ten gives 20 to 35% more, and takes all connections of the pool.

## Tests

```sh
export MATKA_TEST_DATABASE_URL=postgres://…   # may create databases
export MATKA_TEST_REDIS_URL=redis://:…        # disposable
pnpm --filter @matka/cli test
pnpm --filter @matka/queue test
pnpm --filter @matka/server test
pnpm --filter @matka/agent-probe lab claude slowKeptOutput   # the real agent, also with codex
```

Tests that need Redis or PostgreSQL are skipped without them. The path from a machine's file to PostgreSQL is tested twice: with a connection inside the process that loses, delays and repeats messages, and with a real daemon, socket, worker and an outage.

Limits: rates are counted in each gateway process. A machine's clock sets the times of its output. macOS is untested.
