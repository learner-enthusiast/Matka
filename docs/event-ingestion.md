# Sharing sessions with the server

A paired machine can send the metadata of single agent sessions to your Matka account. Sharing is off until you turn it on for one session that you already [track locally](local-monitoring.md). The server stores the events in PostgreSQL. The dashboard and the phone app show them. Controlling a session needs [another choice](remote-answers.md).

## Use it

```sh
matka-cli login                    # once, see device-authentication.md
matka-cli track codex:0000000a
matka-cli share codex:0000000a     # shows what would be sent, sends nothing
matka-cli share codex:0000000a --yes
matka-cli unshare codex:0000000a
```

In interactive mode, `/share` shows the same information and asks. Nothing is preselected. `/matka start` inside an agent starts local tracking only. `matka-cli share` refuses to run in a shell that belongs to an agent. That prevents accidents, not a determined program running as you.

| Sent                                                                                  | Never sent                                                     |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Agent, its session ID, times                                                          | Prompts, answers, transcripts                                  |
| Kind of event, hook name, status, order                                               | Commands, output, file names, paths, project names             |
| Tool group: shell, read, edit, search, web, agent, mcp or other. Whether it failed¹   | Tool names, because MCP and plugin names can be private        |
| [Subagents](subagents.md): the ID and kind that the agent gave it, and who started it | What they were asked and answered, and names of your own kinds |

¹ Codex does not report failed tools. See [agent capabilities](agent-capabilities.md#events).

### When sharing ends

| What happens                              | Events not yet sent     | Recorded reason                  |
| ----------------------------------------- | ----------------------- | -------------------------------- |
| `unshare` or `untrack`                    | Deleted                 | `unshared`, `untracked`          |
| `logout`, or pairing again                | Deleted                 | `access_revoked`, `paired_again` |
| Machine revoked in the browser            | Kept locally, not sent² | `access_revoked`                 |
| The agent's session ends, or is resumed   | Delivered               | `session_ended`, `resumed`       |
| Daemon stops, or crashes and starts again | Delivered               | `daemon_stopped`                 |
| 24 hours without an event                 | Delivered               | `expired`                        |
| 10,000 events wait                        | Delivered, no new ones  | `queue_full`                     |
| The queue cannot be written               | Delivered if possible   | `storage_failed`                 |

² Until you run `matka-cli logout`, or until this machine is paired again.

**Events that can still be delivered are never deleted because of their age.** They wait until PostgreSQL has them, also for months without a connection. Only you delete them, as in the first two rows. What the server refuses for good can never be delivered. It is kept with the reason for 7 days, takes no space from other events, and is not sent again.

Events the server already has stay there when you stop sharing.

### When it goes on

A conversation has one entry in the dashboard, however often it is resumed. Its ID, start and history stay, and the numbering goes on. The first event after a gap is `tracking.resumed`. It says since when Matka saw nothing, and why. Nothing is filled in afterwards.

| What you do                                                                                                      | Sharing                                                            |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Track the session again, or resume it [with Matka](managed-runs.md#resume), after it ended or the daemon stopped | Goes on at once, also offline. The command says so                 |
| The same after `unshare`, `untrack`, `logout` or pairing again                                                   | Stays off until `matka-cli share`, which goes on in the same entry |
| Resume it in the agent and do nothing else                                                                       | Nothing is tracked or sent                                         |

- Remote answers, messages from other agents and terminal output are never switched on again by this. Each needs a new choice. An agent that you gave access to this one session [over MCP](mcp.md) keeps it until you remove it.
- After a withdrawal only the server knows what it has. `matka-cli share` therefore needs a connection then, and says so if there is none.
- Versions before this one made a new entry each time. If there are several, `matka-cli share` lists them and you choose one. Nothing is merged, moved or guessed.
- Update the server before the command line. An older server refuses the new event.

`matka-cli status` and `matka-cli doctor` show whether delivery works, how many events wait and for how long, the last confirmation, and runs the server refused.

## How it works

```
hook ─► daemon ─► outbox.db ─► uploader ══ the machine's connection ═► gateway ─► Redis ─► worker ─► PostgreSQL
        memory    SQLite       one batch                                                             one transaction
                  0600         for each run                                                          per batch
```

| Part                                         | Role                                        |
| -------------------------------------------- | ------------------------------------------- |
| `packages/protocol/src/v1/ingestion.ts`      | The contract. Unknown fields are refused    |
| `packages/core/src/tracking/sharing.ts`      | Reduces a local event to what may be sent   |
| `apps/cli/src/sync/sharing.ts`               | Consent, and the end of a run               |
| `apps/cli/src/sync/outbox.ts`                | Durable queue and sequence numbers          |
| `apps/cli/src/sync/uploader.ts`              | Delivery, retries and pauses                |
| `packages/services/src/ingestion.service.ts` | Ownership, order, duplicates, session state |

### Identities

| ID               | Meaning                                                       |
| ---------------- | ------------------------------------------------------------- |
| Agent session ID | Chosen by the agent. Stays the same when a session is resumed |
| Instance         | One opening of that session, as the daemon saw it             |
| Tracking run     | What is tracked of it locally. Never leaves the machine       |
| Shared run       | The shared conversation. `sessions.id` in the database        |
| Event ID, `seq`  | `seq` counts from 1 within a shared run, without gaps         |

The device and its owner come from the credential, never from the body. `seq` is decimal text in JSON, because PostgreSQL's `bigint` does not fit in a JSON number.

### Machine side

- The first event is always `tracking.started` with the status at that moment.
- An event gets its `seq` in the same SQLite transaction that stores it (`synchronous=FULL`). If it cannot be stored, the run ends, so there is never a silent hole.
- Events are deleted after the server confirms them. Without an answer, the identical events are sent again.
- The queue remembers which server, device and credential it was meant for, as a hash. The credential file is read before every request, and anything meant for another pairing is deleted. The token is never in the queue.
- Deleted events are overwritten in the file (`secure_delete`), and the write-ahead log is truncated.
- One batch of each run is under way, and at most four of a machine. Runs take turns.
- The server confirms twice: Redis has it, expected within 5 seconds, and PostgreSQL has it, within 30. Only the second counts. If it is missing, the daemon first asks, then sends the identical batch again.
- A failed batch is repeated after a random delay of up to 1 second, which doubles up to 60, but not before the time that the server names. Without a connection it waits for the next one.
- Lost access pauses delivery until you pair again. Conflicts and refused batches stop that run only.
- Stopping the daemon normally waits up to 2 seconds for delivery.

### Server side

A batch holds one run and 1 to 100 consecutive events, at most 256 KiB. All are stored, or none. [The connection](device-connection.md) carries it to the same service as `POST /v1/events`, which older versions of Matka use and which this table describes.

| Answer                                                | HTTP | Meaning                                                     |
| ----------------------------------------------------- | ---- | ----------------------------------------------------------- |
| `committed` with `committedSeq`, accepted, duplicates | 200  | PostgreSQL has committed everything up to `committedSeq`    |
| `gap` with `expectedSeq`                              | 409  | Earlier events are missing                                  |
| `conflict`: `run_mismatch`                            | 409  | The run ID exists with other details, or on another machine |
| `conflict`: `event_mismatch`                          | 409  | A `seq` or event ID exists with other content               |
| `conflict`: `run_closed`                              | 409  | The run has ended. Repeating stored events still succeeds   |

`POST /v1/runs/end` records when and why sharing ended. It answers `ended`, or `unknown` if this machine has no such run, and keeps the first reason. It adds no event, so deleted events leave no gap, and it does not claim that the agent's session ended. Only the agent's own `session.ended` does that.

Other errors are the same as in [device authentication](device-authentication.md#api). Both endpoints allow 240 requests per minute and device, and 600 per address.

Each request locks the device, checks the credential again, then locks the run. A revocation therefore either comes first and is seen, or waits for the commit. Revoking a machine also ends its runs.

The database has fewer states than the protocol: `unknown`, `interrupted` and `failed` become `idle` in `sessions.status`. The original is in the event's payload. There, `source` names the hook, and `startSource` says how a session started.

## Measured

On the development machine (Linux, Node 24.10, local PostgreSQL 17), 2026-12-25:

| What                                                       | Result                                      |
| ---------------------------------------------------------- | ------------------------------------------- |
| Storing one event durably, 3,000 in a row, two runs        | Median 2–3 ms, 99% within 5–19 ms           |
| Size in the queue                                          | About 0.4 KiB per event, so 4 MiB when full |
| Delivering 3,001 waiting events                            | 9 seconds, about 330 per second             |
| Hook to database, median of a live run, two runs per agent | 150–210 ms                                  |

These are single measurements on one machine, not guarantees.

## Tests

| Suite                                                | Real                                                                   | Simulated                                                                    |
| ---------------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `apps/cli/test/outbox.test.ts`                       | SQLite files, a killed process                                         | Events                                                                       |
| `apps/cli/test/uploader.test.ts`                     | SQLite, HTTP for the server's answers                                  | Server answers                                                               |
| `apps/cli/test/sharing.test.tsx`                     | Daemon, socket, SQLite, commands                                       | Server, observations                                                         |
| `apps/server/test/ingestion.integration.test.ts`     | PostgreSQL, services, routes                                           | Clerk identity                                                               |
| `apps/server/test/ingestion-cli.integration.test.ts` | Compiled CLI, hook and daemon processes, SQLite, WebSocket, PostgreSQL | Agents (captured payloads), Clerk identity                                   |
| `apps/server/test/live/cloud-lab.ts`                 | All of that, and any of the installed agents                           | Clerk identity. The model's answers, except for Grok, Cursor and Antigravity |

The PostgreSQL suites are skipped if the database cannot be reached. The live lab is not part of `pnpm check`. After `pnpm db:up` and a build, run:

```sh
node --env-file=.env apps/server/test/live/cloud-lab.ts claude
node --env-file=.env apps/server/test/live/cloud-lab.ts codex      # also copilot and gemini
node --env-file=.env apps/server/test/live/cloud-lab.ts grok --sign-in FILE      # also cursor and agy. Uses that account
```

Two sessions read, write and test in the same directory at the same time, and one is shared. The script compares the hooks that the lab saw, the local journal, the requests and the rows. It also cuts the network once, and resumes the session twice, the second time with a new daemon. `--record` replaces the evidence for [Claude Code](../scripts/agent-probe/fixtures/claude/evidence-cloud.json) and [Codex](../scripts/agent-probe/fixtures/codex/evidence-cloud.json).

## Known limits

- After the server restores an old backup, it reports a gap. The run then stops as refused, because confirmed events are already deleted here.
- A power failure was not tested, only a killed process. SQLite's `synchronous=FULL` is meant to cover it.
- The server keeps shared events until the machine or account is deleted. There is no retention period or delete button yet.
- Times come from the machine's clock.
- Windows and macOS are untested.
