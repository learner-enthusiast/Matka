# Extension audit

What exists on `main` at `a432801`, compared with the [extension plan](../../plan/Matka-Extension-00-Architecture-and-Roadmap.md), on 2026-12-26. Nothing of the extension was built during this audit. The tasks E01–E23 are in the [master plan](../../plan/Matka-Codex-Plan.md#j--extension).

## What exists and what changes

| Area             | Today                                                                                                                                                                          | Change                                                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Daemon           | `matka daemon` in the foreground, one per `MATKA_HOME`, guarded by a start lock and a private Unix socket (`apps/cli/src/local/daemon.ts`). Bare `matka` starts no daemon      | Keep the guard. Add ownership, detached mode and managed runs (E01–E03)                                                                          |
| Hooks            | Reduced to metadata before they reach the socket. Tracking, sharing and remote answers are three separate choices                                                              | Keep                                                                                                                                             |
| Outgoing events  | SQLite outbox, WAL with full sync, sequence without holes for each run. One request at a time over `POST /v1/events` and `/v1/runs/end` (`apps/cli/src/sync`)                  | Keep the store and extend it. Send over the socket (E06, E12A)                                                                                   |
| Device socket    | `/v1/device/socket`. Bearer device token checked before 101. Opens for a question, closes after 60 s. One per machine, newest wins. Ping every 20 s, access checked every 60 s | Keep authentication. Lifetime follows the daemon. Batch the access checks, since one query per idle machine per minute does not scale (E10, E11) |
| Other calls      | `remote`, `interventions`, `report` and `messages/receive` over HTTP                                                                                                           | Move to frames that call the same services                                                                                                       |
| Ingestion        | `IngestionService` knows nothing of HTTP and commits before it answers. Retries are recognized by event ID, sequence and content                                               | Reuse unchanged in a worker (E07)                                                                                                                |
| Answers          | Committed first, then delivered. First answer wins. Received, handed off and uncertain are separate                                                                            | Keep. Add a relay and queue for delivery (E09)                                                                                                   |
| Live pages       | In-memory `Signals`, then SSE that carries only IDs, for web and phone                                                                                                         | `LISTEN/NOTIFY` feeds the same `Signals`. Clients move to a socket (E18)                                                                         |
| Server processes | Exactly one, because signals and limits are in memory. No Redis, no worker                                                                                                     | Redis, BullMQ and `apps/worker`. Still one gateway until routing between several is tested                                                       |
| MCP              | 17 tools over the dashboard's services, 11 scopes                                                                                                                              | Keep. New tools use the same path                                                                                                                |
| Terminal output  | None. No tmux code                                                                                                                                                             | New (E02, E06)                                                                                                                                   |

## Database: no migration is needed

All 20 tables with their columns, constraints, indexes and foreign keys were read. The uses below were then tried on a disposable PostgreSQL 17 with the two existing migrations.

| Need                      | Existing structure                                                                                                                                                                                                     | Result                                                                                                                                   |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Durable acknowledgement   | A run's highest `events.seq` or `transcript_entries.seq`. Rows are added without holes while the run is locked, so it proves that everything before it is stored. `sessions.tracking_ended_at` proves the end of a run | Works. The query reads one index entry. A refused batch is judged the same way when it is sent again                                     |
| Deduplication             | Primary keys, and unique `(session_id, seq)`. Repeated events are also compared by content                                                                                                                             | Works. A repeated sequence was refused                                                                                                   |
| Terminal output           | `transcript_entries`, which no code uses yet. Role `system`, type `other`, one block of type `terminal.output` with managed run, generation, offset, size and Base64 bytes. `source_entry_id` names stream and offset  | Works. 16 MB of output took 24 MB, against 20 MB in a binary column                                                                      |
| Capture consent, deletion | `user_preferences.transcript_collection_enabled` and `log_retention_days`, both unused so far                                                                                                                          | Works. Deletion must keep each run's newest row, emptied, or the acknowledgement is lost and deleted output could return                 |
| Remote answers            | `pending_inputs` and `approval_audit`                                                                                                                                                                                  | Already in use                                                                                                                           |
| New prompts               | `pending_inputs` of type `reply`, which already carries messages to idle Codex sessions. A new prompt is inserted as answered, with its own ID, sender, expiry, attempts, receipt and handoff                          | Works through handoff, cancellation and expiry. Two prompts of one session need different times, which the session's lock ensures        |
| Transactional outbox      | The same row. An undelivered command is `answered`, not expired and not handed off, so command and outbox entry cannot be committed apart. Its ID names the queue job, so adding it twice has no effect                | Works through `pending_inputs_status_expires_idx`. `pg_notify` in the transaction wakes the relay, and a slow scan repairs what was lost |
| Mailbox                   | `session_messages`                                                                                                                                                                                                     | Keep for MCP. It requires a connection, so it cannot hold a person's prompt                                                              |
| Live cursor               | `(session_id, seq)` of events and transcript entries. Lists and questions have no complete order of commits, so clients read them again, as today                                                                      | Works. `NOTIFY` arrived after a commit and not after a rollback                                                                          |
| Consent to new prompts    | An event in the run, such as `prompts.enabled`, sent by the machine where the person chose it. The machine checks again before it acts                                                                                 | Works. `session_message_consents` is not reused, because people agreed to something narrower                                             |

What this costs:

- Terminal output needs about a fifth more space than a binary column, and one sequence for terminal output and later native transcripts of a run.
- The database does not say when a command was put into the queue. The queue itself does.
- The latest consent or mode of a session is found by reading its events, which may get slow for very long runs.

If E22 measures a problem, two additive changes come first. Neither is proposed now.

|                             | Partial index on consent events           | Own table for terminal output                    |
| --------------------------- | ----------------------------------------- | ------------------------------------------------ |
| Existing limitation         | No index on `events.type`                 | Base64 in JSON                                   |
| Additive change             | One partial index, built without blocking | `terminal_chunks` with a binary column           |
| Why the present is too weak | Only if long runs make the lookup slow    | Only if space or reading speed becomes the limit |
| Migration and compatibility | No change of data. Old servers ignore it  | New output goes there, old rows stay readable    |
| Consequence of not doing it | Slower session lists                      | About a fifth more storage                       |

## Conflicts found

These must be settled in the phase named, and the plan now says how.

| #   | Finding                                                                                                                                                 | Resolution                                                                                                                                                                 | Phase    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| 1   | The outbox deletes unsent events in four cases without a confirmation: after 7 days, after a refusal or gap, after pairing again, and when consent ends | Only withdrawn consent, logout and another account may delete. Refused batches are kept in quarantine. Age no longer deletes. A full store stops capture and records a gap | E06      |
| 2   | Pairing again changes the token, and the token is part of the account key, so unsent events are lost although the server keeps the same device          | Bind them to server and device. Another person's pairing always yields another device                                                                                      | E06      |
| 3   | A gap ends a run for good. Parallel workers can cause gaps that are no loss                                                                             | One batch in flight for each run. A gap makes the machine send again from the expected sequence                                                                            | E06, E07 |
| 4   | A hook waits 5 s at most for its question to be stored. A queue could make that late                                                                    | Questions, reports and answers are committed directly. Only events and logs go through the log queues                                                                      | E09      |
| 5   | The documents ask for a command ingestion queue and also recommend a direct commit                                                                      | Answers keep their immediate result. New prompts pass through the ingestion queue and show queued until stored                                                             | E09, E15 |
| 6   | Questions and answers may hold secrets, and BullMQ stores jobs in clear text                                                                            | Delivery jobs carry IDs only. Log jobs carry sanitized content in a private, authenticated Redis with short retention                                                      | E07, E09 |
| 7   | `AGENTS.md` forbids starting sessions and typing into a terminal                                                                                        | Starting is allowed for `matka run` only. Typing stays forbidden until E15 proves it safe                                                                                  | E02, E15 |
| 8   | The local databases refuse any other schema version                                                                                                     | Add upgrades of local files, tested from version 1                                                                                                                         | E06      |
| 9   | Socket messages are strict, limited to 8 KiB and 120 a minute. Old daemons rely on that address                                                         | A new address with negotiated versions. The old one and the HTTP routes stay until no supported version needs them                                                         | E10, E12 |
| 10  | A browser cannot send a header with a WebSocket, and the API has another origin than the page                                                           | A single-use ticket for 30 s, fetched over HTTPS and kept in Redis                                                                                                         | E18      |
| 11  | `LISTEN` needs its own connection. The pool ends queries after 5 s and is limited to 10                                                                 | One dedicated connection outside the pool, with a full reread after it was lost                                                                                            | E18      |
| 12  | A permanent connection tells the server when a machine is on, even if nothing is shared                                                                 | Say so at `matka login` and in the documents                                                                                                                               | E11      |

## Baseline

| Check                                                                    | Result                                                                                                                         |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Lint, types, tests and builds, uncached, with a disposable PostgreSQL 17 | 69 of 69 tasks. 636 tests passed, 1 skipped by design                                                                          |
| `node scripts/workspaces.mjs`                                            | Passed                                                                                                                         |
| `pnpm format:check`                                                      | **Failed** for five new files, `plan/Matka-Extension-00`, `01`, `02`, `04` and `05`. They are the owner's and were not changed |
| `pnpm check:desktop:native`                                              | **Failed.** `wry` 0.58.2 needs Rust 1.92, and this machine has 1.86                                                            |

The large campaigns and the live labs were not repeated, since no product code changed since [they passed](../testing/results.md).

## Before live tests

- tmux is not installed here. Ubuntu offers 3.4.
- Claude Code offers no way to give an idle session a message that counts as the user's. For Codex it was proven, through its shared local server. See [agent capabilities](../agent-capabilities.md#idle-sessions).
- Real models cost money and need the owner's consent. The labs use a scripted model.
- A second computer, macOS, and TLS through a deployed proxy are not available here.
