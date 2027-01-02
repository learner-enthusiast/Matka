# Remote answers

You can answer what an agent asks from the Matka dashboard. It is off until you turn it on for one session that you already [share](event-ingestion.md). The agent's own prompt always stays the fallback.

## Use it

```
matka-cli track 4e5c0da3
matka-cli share 4e5c0da3
matka-cli remote 4e5c0da3        # shows what you agree to
matka-cli remote 4e5c0da3 --yes
matka-cli remote 4e5c0da3 --prompts --yes   # also messages at any time
matka-cli remote 4e5c0da3 --prompts --commands --yes   # Codex: also /compact and /review
matka-cli unremote 4e5c0da3
```

After you upgrade Matka, run `matka-cli setup` again. In Codex, review the hooks again with `/hooks`, because the PermissionRequest hook now has a longer time limit.

| Request                           | Claude Code                             | Codex                                          |
| --------------------------------- | --------------------------------------- | ---------------------------------------------- |
| Permission: approve or deny       | Yes                                     | Yes                                            |
| A question, answered with text    | Yes, when it uses its own question tool | Yes, in the shared local server                |
| A message to an idle session      | No. It is marked as not from the user   | Yes, in the shared local server                |
| A message at any time             | With `--prompts`. See below             | With `--prompts`. See below                    |
| Your own prompt while Matka waits | Visible the whole time                  | Appears after two minutes, or once Matka stops |
| How long Matka waits              | 570 seconds                             | 120 seconds, or 1 hour for a message           |

Grok Build, Cursor CLI, Copilot CLI, Antigravity CLI and Gemini CLI can be approved, denied, answered and sent messages in sessions that Matka hosts (`matka-cli run grok --answers`). They wait until somebody answers, and get a message once their turn is over. See [agent capabilities](agent-capabilities.md#other-agents).

What an agent does not support stays off. Matka does not type into terminals, start a new conversation or change an approval policy instead. Starting an agent is [another request with another consent](remote-launch.md).

### What you agree to

`matka-cli remote` shows these terms. Keep them equal to `apps/cli/src/commands/remote.ts`.

- Anyone signed in to your Matka account can answer this session's permission requests, and its questions, or send it messages while it is idle (Codex).
- The command, file names or address that needs permission, the agent's questions and your answers are sent to the server and kept there. Text that looks like a password or key is hidden, but **not every secret can be recognized**.
- With `--prompts`, they can also send it messages at any time, without being asked. The agent acts on them with the permissions that the session has.
- With `--commands`, they can also run Codex's own `/compact` and `/review` in it while it is idle. `/compact` replaces the conversation so far with a summary, which cannot be undone. `/review` lets Codex look at the changes that are not committed. No other command can be run. See [the agents' own commands](native-commands.md).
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
agent → matka-cli hook → daemon ══ register ═════→ server → PostgreSQL
                            ║                    │  └─ /v1/live ═══════→ page
agent ← hook output ← daemon ══ command ═══════←─┘←── interventions.decide ── page
                            ══ report ═══════→ server
        (══ to the machine and to the page are two WebSockets)
```

1. The hook sends the described request to the daemon with `ask`. Without consent for exactly this session it ends at once, as before.
2. The daemon stores the question in `questions.db` and registers it on the server under an ID of its own. If that takes more than 5 seconds, or the server cannot be reached for about 1.5 seconds, the hook goes on without Matka.
3. The first answer wins, in one transaction under the same locks as revocation and ingestion. Repeating the same answer is harmless, and a different one is refused. The answer is stored before anyone hears of it.
4. The answer arrives over [the connection of the machine](device-connection.md), which is always open while the daemon runs. It carries nothing that is not in the database, so it can break at any time.
5. The daemon records the start of a delivery on disk before it answers the hook. After a crash such an answer counts as uncertain and is not given again.
6. The hook prints the answer and confirms. The daemon reports the outcome, in order, until the server has it.

An event of the session also ends its questions: the same tool finishes, the turn ends, or you type something.

| Limit                                  | Value            |
| -------------------------------------- | ---------------- |
| Open questions for a machine           | 32               |
| Shown command                          | 4,000 characters |
| Message to Codex                       | 8,000 characters |
| Requests of all pages from one address | 300 a minute     |
| Tickets for page connections, likewise | 240 a minute     |

A page reads again at most once a second for questions and every 3 seconds for the rest, however much happens. One page that is busy all the time needs up to about 120 requests a minute, more if older entries were loaded. Several such pages, or several people behind one address, can reach the limit. The page then says so and goes on after a pause.

### Messages at any time

With `matka-cli remote <session> --prompts`, you can steer an agent that asked nothing. The session's page then has a field **Send a message**. A [connected agent](mcp/README.md) uses `send_prompt`, for which it needs the scope `matka:prompts:send`.

|                        | Claude Code                                                                                               | Codex, in its shared local server |
| ---------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------- |
| While it works         | After its next tool, or as its turn ends, and then it goes on                                             | Joins the turn that is running    |
| While it asks you      | After you answered                                                                                        | After you answered                |
| While it is idle       | Waits until the session works again, up to an hour. Nothing wakes it                                      | Starts a turn                     |
| How the agent reads it | As a note from a hook, which names Matka and the owner's consent. It may weigh this less than your prompt | As your prompt                    |
| In the terminal        | `Matka passed on a message: …`                                                                            | Like a prompt that you typed      |

- **A message approves nothing.** A permission that waits still waits, and the text cannot answer a question.
- It goes to one session only: not to others in the same folder, not to subagents, and not to a later run.
- The machine keeps up to ten messages for a session and passes them on in order. If the session ends, sharing ends or the daemon stops first, the page says that they did not arrive.
- "Passed to the agent" means for Codex that the message is part of its conversation. Codex forgets a message that it took if you stop the turn before it reads it. The page then says that it did not arrive.
- When Codex refuses a message, for example while it shortens the conversation, the daemon tries again. When it is unclear whether the agent got one, it is never sent again.
- Matka's own commands and control characters are refused.

Below the field, the page says which session on which machine gets the message, and how far the last one got. Without consent it names the command that gives it. If the machine is not connected, it says that the message waits, for an hour at most. In the terminal, `matka` lists questions, answers and messages of all sessions with what became of them, but not their text.

How it works: the daemon keeps one place for the next message open on the server, `promptInputId` of the session. It is stored like a question, so a message has the same path, locks, record and single delivery as an answer. Whoever repeats a request with the same place and text sends nothing twice. Places last an hour, and a new one opens after half of it.

### Questions of Codex

Codex has no hook for its questions. Its shared local server asks every program that follows a session, and takes the first answer. So the daemon follows an allowed session while a turn runs, and leaves when the turn ends.

- The terminal shows the question as always. If it is answered there, the dashboard takes it back.
- Only questions are answered this way. Approvals still go through the hook.
- A question for a secret stays in the terminal.
- A Codex that was started from elsewhere runs outside of the shared server, so its questions stay in its terminal. See [remote launch](remote-launch.md#each-agent).
- Codex asks questions only in its plan mode. Otherwise it writes them as text, which ends the turn, and a message answers them.

### Codex messages

Codex runs sessions in a shared local server by default. Matka connects to its documented socket, `$CODEX_HOME/app-server-control/app-server-control.sock`, as a second client. In 0.180.0 that address is a link into a private directory below `/tmp`. Matka follows it only to a socket and a directory that belong to you and that others cannot write to. It sends a message only if this server has the very session loaded and idle. It never loads, resumes or starts one. If a person types at the same moment, Codex adds the later text to the running turn.

### Security

- A device credential cannot use what is for people, and a Clerk session cannot use what is for machines. Every read and answer is limited to the owner. A foreign ID and an unknown one look the same.
- Tokens travel only in the `Authorization` header, never in an address. The machine connection refuses requests from browsers.
- Access is checked again for every delivery and every minute. Revoking a machine, logging out or signing out closes connections.
- Signals on the page's connection carry only IDs. Logs hold neither questions nor answers.
- The question text is stored in PostgreSQL without further encryption. There is no automatic deletion yet.
- Any program that runs as you can talk to the local daemon and to Codex. Remote answers do not change that.

## How pages stay current

A page or the phone app has one WebSocket, `/v1/live`, and asks for nothing at intervals.

1. It asks for a ticket with its Clerk token, `POST /v1/live/ticket`. A browser cannot send the token with a WebSocket, and an address with a token in it would end up in logs. The ticket works once, for 30 seconds, for this person, and travels in `Sec-WebSocket-Protocol`.
2. Every change is announced by PostgreSQL's `NOTIFY` in the transaction that makes it, so nothing is announced that was not stored. The server passes on the kind and the ID, to pages of the owner only. The page then reads what it needs, with all checks.
3. A notice can get lost, for example when the listening connection breaks. So a page reads everything again after each connection, and the server tells all pages to do so once it listens again. Output goes on from its position, if that still exists. If it was deleted meanwhile, the page starts anew.
4. Every minute the page brings a new ticket. Without one, the connection ends after 150 seconds. So does the access of someone who signed out or was removed.
5. The server says every 15 seconds that it is there. After 40 seconds of silence the page connects again, after 1 second at first and 30 at most.

[Terminal output](terminal-output.md#on-the-page-and-the-phone) uses the same connection. The older `GET /v1/stream` remains for versions of the phone app that use it.

## Running the server

Run **one server process**. Pages of a second process do hear of every change, through PostgreSQL. But tickets and the list of connected machines are in the memory of one process, so another one would refuse a page's ticket and call a machine "not connected". See also [running the connection](device-connection.md#running-it). A proxy must pass WebSocket upgrades for `/v1/device/socket` and `/v1/live`.

## Code

| Part                                             | Task                                                                |
| ------------------------------------------------ | ------------------------------------------------------------------- |
| `packages/protocol/src/v1/intervention.ts`       | Requests, answers and reports                                       |
| `packages/adapters/src/{intervention,redact}.ts` | Describes a hook's request, and says the answer                     |
| `packages/core/src/tracking/interventions.ts`    | Which questions are open. Pure state                                |
| `apps/cli/src/remote/`                           | Consent, journal and Codex messages                                 |
| `packages/services/src/intervention.service.ts`  | Ownership, the first answer, delivery and audit                     |
| `apps/server/src/realtime/`                      | Machine connections and expiry                                      |
| `apps/web/app/{Live,Questions,Intervention}.tsx` | Live updates and answering. See [decisions](design/ux-decisions.md) |

Tested by the [verification campaign](testing/test-plan.md) and a [live lab](testing/live-evidence.md) with real agents.
