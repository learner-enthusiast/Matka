# Verification of five more agents

MA04–MA16, on 2026-12-28, on one computer with Linux x64 (Ubuntu 24.04). It covers Grok Build, Cursor CLI, Copilot CLI, Gemini CLI and Antigravity CLI. What each agent can and cannot do is in [agent capabilities](../agent-capabilities.md#other-agents).

## Outcome

| Agent           | Version            | Status  | Why not "ready"                                                   |
| --------------- | ------------------ | ------- | ----------------------------------------------------------------- |
| Grok Build      | 2.0.25             | Partial | No remote control. Linux only                                     |
| Cursor CLI      | 2026.12.15-99da7c2 | Partial | As above. Waiting for permission is shown for shell commands only |
| Antigravity CLI | 1.6.4              | Partial | No remote control. Linux only                                     |
| Copilot CLI     | 1.0.114            | Partial | No remote control. Linux only. Scripted model, no GitHub account  |
| Gemini CLI      | 0.41.2             | Partial | No remote control. Linux only. Scripted model, no Google account  |

Claude Code and Codex keep everything they had, remote control included.

## Matrix

Every cell was run with the real program in its own interface, in an empty home. "Not tried" is not a pass.

| Row                                               | Grok            | Cursor          | Antigravity     | Copilot         | Gemini          |
| ------------------------------------------------- | --------------- | --------------- | --------------- | --------------- | --------------- |
| Found by hand, daemon in the background           | Pass            | Pass            | Pass            | Pass            | Pass            |
| Resumed by hand, daemon in a terminal             | Pass            | Pass            | Pass            | Pass            | Pass            |
| Two sessions in one folder, only one tracked      | Pass            | Pass            | Pass            | Pass            | Pass            |
| Managed, detached, then attached                  | Pass            | Pass            | Pass            | Pass            | Pass            |
| Managed, terminal lost, attached again            | Pass            | Pass            | Pass            | Pass            | Pass            |
| Another session in the window of a run            | Pass, untracked | Pass, untracked | Pass, untracked | Pass, untracked | Pass, same run  |
| Resume, never tracked                             | Pass            | Pass            | Pass            | Pass            | Pass            |
| Resume, tracked before, same run                  | Pass            | Pass            | Pass            | Pass            | Pass            |
| Unknown ID, `latest` instead of an ID             | Refused         | Refused         | Refused         | Refused         | Refused         |
| Second copy of an open session                    | Refused         | Refused         | Refused         | Refused         | Refused         |
| Waiting for permission is shown                   | Pass            | Shell commands  | Pass            | Pass            | Pass            |
| Allowed, refused and interrupted are shown        | Not tried       | Pass            | Pass            | Not tried       | Not tried       |
| Uninstall while a session is open                 | Pass            | Pass            | Pass            | Pass            | Pass            |
| Real server and database, lost connection, resume | Pass            | Pass            | Pass            | Pass            | Pass            |
| Many real processes                               | No, costs       | No, costs       | No, costs       | 6,060 processes | 6,238 processes |
| Beside all others, one daemon and folder          | Pass            | Pass, no turns  | Pass            | Pass            | Pass            |
| Questions, idle prompt, answers from elsewhere    | None            | None            | None            | None            | None            |
| macOS, Windows                                    | Not tried       | Not tried       | Not tried       | Not tried       | Not tried       |

- **Models:** Grok Build, Cursor CLI and Antigravity CLI ran with the owner's sign-in and real models, with a few small prompts each. Copilot CLI and Gemini CLI ran with a scripted model.
- **Real server and database:** two sessions work side by side and one is shared. The connection is cut once, the session is resumed twice, the second time with a new daemon. Grok gave one row with 16 events, Copilot and Gemini one with 24. Cursor and Antigravity gave one with 18, because a person also had to allow a command there, and both the question and the answer arrived. The numbers had no gap, and nothing of the other session arrived. The identity that approves the pairing is simulated.
- **All agents at once:** 15 runs started by Matka and 7 started by hand, in one folder with one daemon, including Claude Code and Codex. Each session had only its own events, and those started by hand stayed untracked. All of them share one home with the hooks of Claude Code, which Copilot, Cursor and Grok can read too. No session appeared twice. Cursor ran in `--print` mode, where it reports tools but no prompts and turns.

## Many cases

These two are different things and must not be added up.

| What                                                                   | Cases                                                     | Result                                                        |
| ---------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------- |
| **Real processes** of Copilot CLI and Gemini CLI, each with one prompt | 12,298: Copilot 6,060 and Gemini 6,238, with 58,090 hooks | All of these correct. Two more ended with an error, see below |
| **Generated scenarios** through the shipped code, for all seven agents | 12,024 distinct, in 122 batches                           | All passed. Seed 20261228                                     |

- **Real processes:** `slowMany` starts them side by side, by hand, with `matka run` and resumed. For each it compares what the lab's own hooks heard with what Matka kept. The model is scripted, so nobody pays. 5,209 were started by Matka and tracked, 3,434 by hand and 3,655 resumed. None of the last two kinds was tracked, and no words of a prompt were found in Matka's files outside the kept terminal output. The [numbers](../testing/results/real-processes.json) list every round.
- **Antigravity CLI, not explained:** one of its resumptions by hand stayed "ended" once. See the [journal](../testing/failure-journal.md#cursor-cli-and-antigravity-cli-while-they-wait-for-you). Its last two defects were fixed after the run of all agents together, which was not repeated, because the quota was used up.
- **Two errors:** one was the lab's own, which read a file while Gemini deleted it. **The other is not explained.** One resumed Gemini ended with an error and without output. It did not happen again in 1,139 more resumptions. Gemini had also not kept 364 conversations that the lab wanted to resume. They are not in the total.
- **Generated scenarios** are not runs of an agent. They replay what the real agents sent, with generated changes, through the adapters, the daemon, setup and the search for conversations. See the [test plan](../testing/test-plan.md#all-agents) and the [batches](../testing/results/agents-campaign.json).
- Grok Build, Cursor CLI and Antigravity CLI were not run thousands of times, because each prompt uses the owner's plan.

## Claude Code and Codex, repeated

| Check                                                                  | Claude Code | Codex    |
| ---------------------------------------------------------------------- | ----------- | -------- |
| Standard lab                                                           | 38 of 38    | 37 of 37 |
| Resume, managed runs, messages to a working session                    | 4 of 4      | 3 of 3   |
| Interface, over SSH                                                    | Pass        | Pass     |
| Cloud journey, also after the last change to the server                | Pass        | Pass     |
| Browser lab: deny, two machines, resume, message (8 journeys together) | Pass        | Pass     |

## The same work by two and by seven agents

28 shared sessions on one machine, each with 2 events per second for 20 seconds, once with Claude Code and Codex only and once with all seven. `agents-load.ts` plays the agents with their recorded payloads. Hooks, daemon and server are in one process, so CPU and memory are those of all three. PostgreSQL is real.

|                                              | Two agents     | Seven agents   |
| -------------------------------------------- | -------------- | -------------- |
| Events sent and stored                       | 1,113 of 1,113 | 1,113 of 1,113 |
| Hook, median and 95th percentile             | 3 and 5 ms     | 3 and 5 ms     |
| Hook to database, median and 95th percentile | 7 and 136 ms   | 7 and 84 ms    |
| CPU, of one core                             | 34 %           | 32 %           |
| Memory, at most                              | 395 MB         | 395 MB         |
| Waiting file on the machine, at most         | 74 kB          | 74 kB          |

The time that a hook's process needs to start is not in these numbers.

## Tests

- 362 of the server with PostgreSQL and Redis, 274 of the command line with tmux, 94 of the adapters, 55 of the probe, 51 of the phone app, 33 of the web app and 127 of the other packages. Lint, types and build pass. The command line was packed, installed in an empty place and used.
- Six defects were planted in the build, for the four families of the new campaign. All were noticed.
- The gateway with 1 to 1,000 simulated machines stays as before.
- **One failure is not explained.** `injection.integration.test.ts` failed in 3 of 10 full runs of the server's tests, once per run and always within a few minutes, with "Not found" twice and with a daemon that did not answer in 5 seconds once. It also failed without the last change to the server. Alone it passed 24 times under load, and the last 6 full runs passed. No attack had an effect in any run. The computer had no free swap at that time, which may be the reason, but this was not proved.

## Found and repaired on the way

- The server could send a machine the same command twice, if a second notice was read just before the receipt was stored. Machines ignore a repeated command, so nothing was done twice. This is older than these agents. `device-link.test.ts` repeats it.

- `matka remote` could be turned on for an agent that can never take an answer. Someone could have waited for it in vain. The daemon and the command refuse it now.
- An agent that reports its end several times, like Gemini, could open its ended session again.
- `matka resume` refused Copilot while a run was still waiting for its first prompt.
- `matka uninstall` failed for the new agents in one build, because a field too many was written to its record. The evidence of that build was thrown away and recorded again.
- What was found while the agents were used like a person would is in the [failure journal](../testing/failure-journal.md#five-more-agents-used-like-a-person-would-2026-12-28).

## Known limits

- No agent of these five can be answered or sent a message from elsewhere. Their output stays on the computer.
- Setup changes the hooks. Agents that are already open may need to be closed and opened again.
- `$matka start` in Grok Build is followed by Grok's own question about the stopped prompt. Choose Discard, or use `matka track`.
- `matka run gemini --detach` with an option that Gemini does not know reports a start, although Gemini ends soon after. Cursor does the same.
- Copilot updates itself. 1.0.112 and 1.0.114 were both seen on this computer.
- Antigravity CLI: what a subagent reports back looks like another prompt. `/clear` and `/resume` inside it open a conversation that stays untracked until you choose it.
- Gemini CLI does not always keep a conversation that lasted a few seconds. Then nobody can resume it.
- Whether a Google account may still use Gemini CLI was not tested.

## Before a new agent is shared

The server's database needs migration `0002_more_agents.sql`, which only adds names to one list. It ran on disposable databases only. Apply it with `pnpm db:migrate`, then update the server, the pages and apps, and last the command line. Without it, these agents work on the computer, but sharing them fails.

## Repeat it

```sh
node scripts/agent-probe/lab/launch.ts copilot      # also gemini
node scripts/agent-probe/lab/launch.ts grok --sign-in grok=FILE      # also cursor and agy. Uses that account
node scripts/agent-probe/lab/launch.ts mixed
node --env-file=.env apps/server/test/live/cloud-lab.ts copilot      # also the others
pnpm test:agents:gate --seed 20261228 --batch-size 100
```
