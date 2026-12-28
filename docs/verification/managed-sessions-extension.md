# Verification of the extension

E19–E23, on 2026-12-28, for the source with fingerprint `6573f7e5088c58c5`. It covers [managed runs](../managed-runs.md), [terminal output](../terminal-output.md), [the machine's connection](../device-connection.md) and [messages at any time](../remote-answers.md#messages-at-any-time). How to repeat everything is in the [test plan](../testing/test-plan.md#extension).

## Outcome

**Everything that can be tried on this computer passes. It is not ready for production, because the last condition of the release gate is not met.**

| Check                                                | Outcome                                                                                                                                                           |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Extension campaign                                   | **12,129 distinct scenarios passed** in 59 batches, with 12,177 attempts and 0 failures. Seed 20261231                                                            |
| Core campaign, same source                           | **12,084 distinct scenarios passed** in 55 batches, with 12,303 attempts and 0 failures. Seed 20261230                                                            |
| MCP campaign, same source                            | **12,087 distinct scenarios passed** in 58 batches, with 12,346 attempts and 0 failures. Seed 20261229                                                            |
| Planted defects                                      | 29 of 29 noticed. Each family first passed without a defect                                                                                                       |
| Browser lab, real Clerk accounts and agents          | 43 of 43 journeys, with Redis and two worker containers                                                                                                           |
| Worker containers                                    | 13 of 13 checks. 18,800 lines stored once while workers, Redis and PostgreSQL were killed. 20 answers arrived by a worker alone, after the direct notice was lost |
| nginx with TLS in a container                        | 7 of 7 checks                                                                                                                                                     |
| Phone lab, Android 15 emulator                       | 28 of 28 journeys                                                                                                                                                 |
| Connected agents (MCP), signed in through real Clerk | 31 of 31 journeys, with all 13 scopes. `send_prompt` and `get_session_log` were used with a token from Clerk                                                      |
| Agent lab, Claude Code and Codex                     | Both passed, 0 rows of the session that was not tracked                                                                                                           |
| Real models with the owner's sign-ins                | 79 checks passed and 2 failed, then 15 of 15 after the repair. **Made on 2026-12-26 and not repeated**                                                            |
| Load and failures                                    | Within all limits                                                                                                                                                 |
| Repository, uncached                                 | 77 of 77 tasks, 886 tests passed, 4 skipped. Three of those need `DATABASE_URL` and pass with it, one applies to Claude Code only                                 |
| Local package                                        | Packed, installed in an empty place and started, with the installed tmux. Downloading a missing tmux was tested earlier, not again                                |

**One small change came after some of these checks.** `get_session_log` and the reading of terminal output refuse a malformed position earlier. The repository, all three campaigns, the package and the browser lab ran after it. The planted defects, loads, agent lab and phone lab ran shortly before it, on the same day. The checks of the containers, nginx and the sign-in through Clerk ran after it. The server itself ran as a process, because it has no container image.

## Campaign

**12,129 distinct scenarios passed** in 59 batches, with 12,177 attempts and 0 failures. Seed 20261231. Every family passed its minimum.

| Family          | Least | Passed | Kinds of scenario                                                                                |
| --------------- | ----: | -----: | ------------------------------------------------------------------------------------------------ |
| `runs`          | 1,500 |  1,500 | identity 1,289, terminals 211                                                                    |
| `protocol`      |   500 |    511 | permission 71, secret 51, hook 117, frames 51, question 70, command 56, typed-text 52, schema 43 |
| `state`         |   800 |    800 | steps 800                                                                                        |
| `storage`       |   500 |    524 | local-socket 169, journal 148, outbox 207                                                        |
| `output`        | 1,200 |  1,200 | clean 308, delivery 510, deadline 382                                                            |
| `queue`         |   800 |    800 | queue 800                                                                                        |
| `api`           |   500 |    500 | ingest 100, access 134, decide 114, malformed 115, listing 37                                    |
| `mcp-ownership` |   600 |    622 | writing 261, reading 308, assigning 53                                                           |
| `mcp-oauth`     |   400 |    424 | token 217, credential 69, lifecycle 138                                                          |
| `upgrade`       | 1,500 |  1,507 | machine 779, page 609, race 119                                                                  |
| `lifetime`      | 1,000 |  1,000 | page 516, machine 484                                                                            |
| `delivery`      |   500 |    500 | cut-during-answer 59, reordered 69, wire 106, calm 160, restart 51, dropped 55                   |
| `prompts`       | 1,500 |  1,500 | route 1,500                                                                                      |
| `web`           |   400 |    423 | layout 97, status 82, answer 136, output 60, answered-elsewhere 48                               |
| `mcp-browser`   |   300 |    318 | agents-layout 63, inbox 50, create 89, change 83, revoke 33                                      |

Every batch with its seed, count, time and digest is in [extension-campaign.json](../testing/results/extension-campaign.json). The same seed makes the same scenarios. A campaign stops at its first failure and then counts nothing of that batch.

The planned parts were 1,500 for the daemon and identity, 1,800 for hooks and sessions, 2,000 for terminal output, 1,500 each for access, upgrades, lifetime and messages, and 700 for pages. They were kept, with two differences: some of the hooks' and the access part comes from families that existed before, with new inputs, and the storage family counts for both hooks and output.

## Live journeys

Counted apart from the campaign. The agents are the installed Claude Code 2.1.358 and codex-cli 0.180.0.

| Required                                                          | Shown by                                                                                                   | State                                                                                     |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 1. An agent started by hand, tracked only after activation        | Agent lab `matkaTracksOnlyA`, J03                                                                          | Met, both agents                                                                          |
| 2. Two sessions in one folder, one tracked                        | Agent lab, cloud lab, J12, J15                                                                             | Met, both agents. 0 rows of the other session                                             |
| 3. Attached and detached runs, one daemon                         | `slowManagedRun`, `slowInterface`                                                                          | Met. Claude Code's own interface was used with a scripted model                           |
| 4. A lost terminal and a killed SSH connection                    | `slowInterface`                                                                                            | Met. After a restart of the computer all runs are gone. **Not tried with a real restart** |
| 5. All hooks, from the agent to web and phone                     | Cloud lab, J04, J05, J30, J31, phone M05                                                                   | Met, both agents                                                                          |
| 6. Printed marks through every station                            | `slowKeptOutput`, fleet, J39, phone M21                                                                    | Met. 40,000 of 40,000 lines in the fleet                                                  |
| 7. Permission answered from page and phone, denied, late, expired | J06–J09, J33, phone M06–M09, M16                                                                           | Met, both agents                                                                          |
| 8. A message that nobody asked for                                | J34, phone M20, `real.ts`, MCP                                                                             | Met. **An idle Claude Code reads it only once someone types there**                       |
| 9. Busy, attached or in a dialog: nothing is typed                | [Not supported](../agent-capabilities.md#typing-into-a-terminal-not-supported) by design, `prompts` family | Met. Matka never types                                                                    |
| 10. TLS, and access decided before the upgrade                    | `upgrade` family, `link.integration.test.ts`, `proxy.ts` with nginx                                        | Met on this computer. **Not on the internet**                                             |
| 11. Outgoing connection only, one for each machine                | J32, fleet, cloud lab                                                                                      | Met                                                                                       |
| 12. Silent network, restart, wrong names, backoff                 | `apps/cli/test/link.test.ts`, fleet, J19, J20                                                              | Met. The network is simulated by namespaces and relays                                    |
| 13. Crashes at each step from machine to database                 | Fleet, `worker-containers.ts`, `load:queue`, J20, J21, J36                                                 | Met                                                                                       |
| 14. Two people, several machines                                  | Fleet, browser lab with Clerk, `real.ts`                                                                   | Met with logical machines. **No second physical computer**                                |
| 15. Revoking, logging out, taking back consent                    | J25–J27, J37, J38, phone M25                                                                               | Met                                                                                       |
| 16. Phone and desktop                                             | Phone lab                                                                                                  | Met on an emulator. **No physical phone, no iOS. The desktop app is only a welcome page** |

The labs together have 71 journeys, 43 in the browser and 28 on the phone.

The model was a script in all labs except `real.ts`, which used the owner's own sign-ins for Claude Code (Sonnet) and Codex. That run was made on 2026-12-26, before the last changes, and was not repeated.

## Speed and failures

Everything ran on one laptop with 12 threads and 31 GiB, so nothing here is a statement about production.

**Machines on one server process.** Simulated, without TLS. Idle connections caused no query of their own. One query a minute checks the access of all of them together.

| Machines | All connected | Memory each    | Processor, idle | Answer, median / 95% / 99% | Everybody back |
| -------- | ------------- | -------------- | --------------- | -------------------------- | -------------- |
| 1        | 11 ms         | Not measurable | 0.5%            | 20.9 / 20.9 / 20.9 ms      | 15 ms          |
| 10       | 44 ms         | Not measurable | 0.7%            | 81.7 / 88.8 / 88.8 ms      | 47 ms          |
| 50       | 99 ms         | Not measurable | 0.8%            | 101.5 / 136.3 / 148.3 ms   | 83 ms          |
| 100      | 140 ms        | 1.8 KiB        | 1.2%            | 117.3 / 166 / 179.6 ms     | 171 ms         |
| 500      | 1,166 ms      | 6.6 KiB        | 4.4%            | 112.9 / 266.1 / 289.6 ms   | 676 ms         |
| 1,000    | 1,565 ms      | 6.5 KiB        | 5.9%            | 148.4 / 348 / 364.6 ms     | 1,838 ms       |

**Other loads.** The limits were set before the first run.

| Load                                       | Measured, median / 95% / 99% |
| ------------------------------------------ | ---------------------------- |
| 40 machines, an answer reaches the machine | 101.9 / 184.8 / 277 ms       |
| 40 machines, sending events                | 45.5 / 91.7 / 137 ms         |
| 40 connected agents (MCP), reading         | 8.1 / 41 / 97.9 ms           |
| 40 connected agents (MCP), writing         | 18.6 / 81.8 / 223 ms         |
| Queue, receipt that a batch is stored      | 455.3 / 590.6 / 648.9 ms     |
| Queue, a message during the flood          | 28.2 / 171.1 / 213.7 ms      |

- **Queue:** 4,000 batches (31 MB) at once, and one of two workers was killed after 5.7 s. 4,000 were stored, each once, in 60.1 s, which includes the wait for the dead worker's jobs. Redis needed 5 MB at most, and nothing was left in the queue.
- **Quiet for 15 minutes:** a daemon without any session kept its one connection. Server and daemon together used 0.06% of one thread. At the end a new session was shared over the same connection.
- **Failures:** killed workers, server, Redis, PostgreSQL and daemons, and cut connections, in the fleet run of 2026-12-26: 3,650 of 3,650 hooks, 40,000 of 40,000 lines and 497 of 497 texts, each exactly once.

## Defects found

All were repaired, and each has a test. The [journal](../testing/failure-journal.md) has the causes.

- A page or phone that was not connected while output was deleted kept showing it.
- Events and output that could not be delivered for 7 days were deleted on the machine. They now wait without a limit.
- A page that closed at the wrong moment could freeze the server.
- The phone app stopped when someone opened the terminal output, and then did not follow it to its end.
- With a full disk, a little more output was reported as missing than there was.
- When the disk stood still for more than two seconds, the daemon could close a local connection before it had read the request that waited there, so a hook's event could be lost.
- A command could be sent to the machine twice. The machine ignored the second one.
- A stored batch could be called refused after a forged copy of it.

## Release gate

| Condition                                                                                   | State                                                              |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| More than 10,000 distinct scenarios on the final source, every family above its minimum     | Met                                                                |
| Every advertised ability shown with a real agent                                            | Met on this computer, mostly with a scripted model                 |
| Who owns what is checked, and output is deleted on the machine only after PostgreSQL has it | Met                                                                |
| No known critical or high defect                                                            | Met. The implementer made the review, nobody independent           |
| All checks of the repository                                                                | Met. `format:check` names five of the owner's own files in `plan/` |
| A server on the internet, two physical computers, macOS, iOS, a physical phone              | **Not met.** Nothing was tried there                               |

## What is not proven

- A server on the internet with its own certificate, and several server processes. Run **one** server process.
- Physically separate computers, a real restart, macOS, iOS and a physical phone.
- A renewal by Clerk while a page stays open for hours, and Clerk's production instance.
- Weeks of uptime. The clock was simulated for long times, and the longest quiet connection was minutes.
- An independent security review.
- CI has neither Redis nor PostgreSQL nor tmux, so those tests are skipped there.

## Before a release

1. The scopes `matka:prompts:send` and `matka:logs:read` are in Clerk's development instance since 2026-12-28. Add all 13 to the production instance too. Agents connected earlier have to be connected again to get the new ones.
2. Set `REDIS_URL`, run at least one worker, and put a proxy with TLS in front, as in [Running it](../device-connection.md#running-it).
3. Update the server before the machines.
4. Decide on a retention time for questions and answers.
5. Try it once on two real computers and one real phone.

## Cleanup

Checked on 2026-12-28 after the last run:

- The test containers, their volume and network, the worker and nginx images, the emulator with its 9.3 GB of build tools, and all temporary folders of the tests were removed by name. Nothing was pruned.
- No test person is left in Clerk's development instance.
- The owner's PostgreSQL container and its volume, other projects' containers, the Android SDK and its emulators are as before.
- No schema module and no migration changed. The settings of Claude Code and Codex were not edited.
