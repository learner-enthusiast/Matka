# Remote answers

You can answer what an agent asks from the Matka dashboard. It is off until you turn it on for one session that you already [share](event-ingestion.md). The agent's own prompt always stays the fallback.

## Use it

```
matka track 4e5c0da3
matka share 4e5c0da3
matka remote 4e5c0da3        # shows what you agree to
matka remote 4e5c0da3 --yes
matka unremote 4e5c0da3
```

After you upgrade Matka, run `matka setup` again. In Codex, review the hooks again with `/hooks`, because the PermissionRequest hook now has a longer time limit.

| Request                           | Claude Code                             | Codex                                          |
| --------------------------------- | --------------------------------------- | ---------------------------------------------- |
| Permission: approve or deny       | Yes                                     | Yes                                            |
| A question, answered with text    | Yes, when it uses its own question tool | No. Hooks cannot answer it                     |
| A message to an idle session      | No. It is marked as not from the user   | Yes, in the shared local server                |
| Your own prompt while Matka waits | Visible the whole time                  | Appears after two minutes, or once Matka stops |
| How long Matka waits              | 570 seconds                             | 120 seconds, or 1 hour for a message           |

What an agent does not support stays off. Matka does not type into terminals, start a new conversation or change an approval policy instead.

### What you agree to

`matka remote` shows these terms. Keep them equal to `apps/cli/src/commands/remote.ts`.

- Anyone signed in to your Matka account can answer this session's permission requests, and its questions (Claude Code) or send it messages while it is idle (Codex).
- The command, file names or address that needs permission, the agent's questions and your answers are sent to the server and kept there. Text that looks like a password or key is hidden, but **not every secret can be recognized**.
- Nothing is approved without an answer. You can always answer in the terminal instead.
- It ends with `unremote`, `unshare` or `untrack`, and when the session or the daemon ends. A resumed session needs a new choice. Agents cannot turn it on from their own shell.

### What can be approved

Approval is offered only when the page shows everything that would run or change, for shell commands, file changes, file reads and web addresses. For a file change you see the paths, not the content. Longer commands, connected (MCP) tools and unknown tools can only be denied. Plans are left to the agent. Invisible and direction-changing characters are shown as codes.

## What the page says

| State                          | Meaning                                                                |
| ------------------------------ | ---------------------------------------------------------------------- |
| Saved. Waiting for the machine | The server stored your answer. Nothing else is known                   |
| Sent                           | The server sent it to the machine, without a confirmation yet          |
| The machine has it             | The daemon confirmed it and is passing it on                           |
| Passed to the agent            | The hook gave it to the agent, or Codex started a turn with it         |
| It may or may not have reached | The connection to the agent broke at that moment. It is never repeated |
| It did not reach               | The session had moved on                                               |

"Passed" does not say that the agent did it. The session's events show what happened next.

## How it works

```
agent → matka hook → daemon ── POST /v1/interventions ──→ server → PostgreSQL
                       │                                    │  └─ GET /v1/stream ─→ page
                       └←── /v1/device/socket (decision) ───┘←── interventions.decide ── page
agent ← hook output ← daemon ── POST /v1/interventions/report ─→ server
```

1. The hook sends the described request to the daemon with `ask`. Without consent for exactly this session it ends at once, as before.
2. The daemon stores the question in `questions.db` and registers it on the server under an ID of its own. If that takes more than 5 seconds, or the server cannot be reached for about 1.5 seconds, the hook goes on without Matka.
3. The first answer wins, in one transaction under the same locks as revocation and ingestion. Repeating the same answer is harmless, and a different one is refused. The answer is stored before anyone hears of it.
4. The daemon keeps one connection for the whole machine, only while something can be answered, and for 60 seconds afterwards. An idle Codex session that can take a message keeps it open for up to an hour. The connection carries nothing that is not in the database, so it can break at any time.
5. The daemon records the start of a delivery on disk before it answers the hook. After a crash such an answer counts as uncertain and is not given again.
6. The hook prints the answer and confirms. The daemon reports the outcome, in order, until the server has it.

An event of the session also ends its questions: the same tool finishes, the turn ends, or you type something.

| Limit                                    | Value               |
| ---------------------------------------- | ------------------- |
| Open questions for a machine             | 32                  |
| Shown command                            | 4,000 characters    |
| Message to Codex                         | 8,000 characters    |
| Frame from a machine                     | 8 KiB, 120 a minute |
| Connections of a machine                 | 60 a minute         |
| Life of one page stream, then it returns | 60 seconds          |
| Requests of all pages from one address   | 300 a minute        |

A page reads again at most once a second for questions and every 3 seconds for the rest, however much happens. One page that is busy all the time needs up to about 120 requests a minute, more if older entries were loaded. Several such pages, or several people behind one address, can reach the limit. The page then says so and goes on after a pause.

### Codex messages

Codex runs sessions in a shared local server by default. Matka connects to its documented socket, `$CODEX_HOME/app-server-control/app-server-control.sock`, as a second client. In 0.180.0 that address is a link into a private directory below `/tmp`. Matka follows it only to a socket and a directory that belong to you and that others cannot write to. It sends a message only if this server has the very session loaded and idle. It never loads, resumes or starts one. If a person types at the same moment, Codex adds the later text to the running turn.

### Security

- A device credential cannot use what is for people, and a Clerk session cannot use what is for machines. Every read and answer is limited to the owner. A foreign ID and an unknown one look the same.
- Tokens travel only in the `Authorization` header, never in an address. The machine connection refuses requests from browsers.
- Access is checked again for every delivery and every minute. Revoking a machine, logging out or signing out closes connections.
- Events on the page's stream carry only IDs. Logs hold neither questions nor answers.
- The question text is stored in PostgreSQL without further encryption. There is no automatic deletion yet.
- Any program that runs as you can talk to the local daemon and to Codex. Remote answers do not change that.

## Running the server

Run **one server process**. Signals to pages and machines are passed on in memory, so a second process would not hear of answers given to the first. Nothing would be lost, since machines ask again when they reconnect, but answers would come late. A shared channel such as PostgreSQL's LISTEN is needed before scaling out. A proxy must pass WebSocket upgrades for `/v1/device/socket` and must not buffer `/v1/stream`.

## Code

| Part                                             | Task                                                                |
| ------------------------------------------------ | ------------------------------------------------------------------- |
| `packages/protocol/src/v1/intervention.ts`       | Requests, answers, reports and socket frames                        |
| `packages/adapters/src/{intervention,redact}.ts` | Describes a hook's request, and says the answer                     |
| `packages/core/src/tracking/interventions.ts`    | Which questions are open. Pure state                                |
| `apps/cli/src/remote/`                           | Consent, journal, connection and Codex messages                     |
| `packages/services/src/intervention.service.ts`  | Ownership, the first answer, delivery and audit                     |
| `apps/server/src/realtime/`                      | Machine connections and expiry                                      |
| `apps/web/app/{Live,Questions,Intervention}.tsx` | Live updates and answering. See [decisions](design/ux-decisions.md) |

Tested by the [verification campaign](testing/test-plan.md) and a [live lab](testing/live-evidence.md) with real agents.
