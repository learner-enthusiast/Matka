# Results

On 2026-12-26, for the source with fingerprint `ebb7b13b0dc116bc`, which includes the phone app and [connected agents](#connected-agents-mcp). The first pass, before that work, was on 2026-12-25 for `c43444b6dfec6a67`. Method and limits are in the [test plan](test-plan.md).

| Check                  | Outcome                                                                                                                                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Campaign               | **12,064 distinct scenarios passed** in 54 batches, with 12,241 attempts and 0 failures. Seed 20261225                                                                                          |
| Live lab               | **40 of 40 journeys passed**, not part of the number above                                                                                                                                      |
| Planted defects        | 23 of 23 noticed, 11 of them for MCP                                                                                                                                                            |
| Load                   | Within all limits                                                                                                                                                                               |
| Phone lab              | 25 of 25 journeys passed on an Android emulator, **before the MCP work**. Not repeated, although the app got one new sentence for escalated requests. See [mobile evidence](mobile-evidence.md) |
| `pnpm check`, uncached | 69 of 69 tasks, 633 tests passed. Three more need `DATABASE_URL` and passed on their own. One adapter test is skipped by design, because it applies to Claude Code only                         |

## Campaign

| Family     | Least | Passed | Kinds of scenario                                                                                       |
| ---------- | ----: | -----: | ------------------------------------------------------------------------------------------------------- |
| `protocol` | 2,500 |  2,520 | permission 310, frames 282, command 264, hook 577, question 330, secret 307, schema 277, typed-text 173 |
| `state`    | 2,000 |  2,000 | steps 2,000                                                                                             |
| `storage`  | 2,000 |  2,013 | journal 611, outbox 815, local-socket 587                                                               |
| `api`      | 2,500 |  2,500 | malformed 549, ingest 572, access 725, decide 475, listing 179                                          |
| `delivery` | 2,000 |  2,021 | wire 411, calm 726, restart 234, dropped 223, reordered 211, cut-during-answer 216                      |
| `web`      | 1,000 |  1,010 | layout 196, stream-bytes 145, answer 328, answered-elsewhere 137, status 204                            |

Run it again with the same seed to get the same scenarios. Failures of earlier runs are in the [journal](failure-journal.md). They count in neither column. After the last repair, about 12,000 more `delivery` attempts with six other seeds passed as well. They are not counted either.

## Load

40 machines of 10 people, 40 seconds, everything on one computer. The limits were set before the first run. This says nothing about production.

| Measure                             |  Median |     95% |      99% | Limit for 95% |
| ----------------------------------- | ------: | ------: | -------: | ------------: |
| Send events                         |   25 ms | 51.2 ms |  68.5 ms |        250 ms |
| Question appears on the page stream | 29.7 ms | 57.6 ms |  72.8 ms |        300 ms |
| Answer reaches the machine          | 53.6 ms | 95.9 ms | 118.5 ms |        300 ms |
| Read the list                       | 10.3 ms | 36.8 ms |  48.7 ms |        250 ms |

0 errors, at most 10 database connections, 3.6 MB heap growth, and 0 connections left at the end. All 40 machines were back 30 ms after they were all cut off.

## Cleanup

Checked after the last run:

- No container, temporary directory or test database of the campaign or the lab is left. The runners touch only names that they created.
- No Clerk test person is left.
- Your PostgreSQL container and other Docker resources were not changed.
- SHA-256 checksums of the schema modules and migrations, and of your real Claude Code and Codex settings, are the same as before Part 02.

## Release gate

| Condition                                                                             | State                                                                                   |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| More than 10,000 distinct scenarios on the final code, every family above its minimum | Met                                                                                     |
| All checks of the repository                                                          | Met                                                                                     |
| No known critical or high defect                                                      | Met. The review was made by the implementer, not independently                          |
| Real journeys, from hook to log to dashboard to the exact session                     | Met with the real agents and **a scripted model**                                       |
| Interface and accessibility                                                           | Met for automated checks and a review of the screenshots. **No screen reader was used** |
| Cleanup                                                                               | Met                                                                                     |

On 2026-12-25 the owner was asked whether agents with a scripted model are enough, and then asked for the phone app. That was taken as a yes. A run with real models needs an agent account and may cost money, so none was made.

Not tested: a physical phone, iOS, the agents' terminal interfaces, two physical computers, macOS, Windows, several server processes, and a real power failure.

## Connected agents (MCP)

For the same product code. The conditions of the MCP gate are met, with the limits named below.

| Check          | Outcome                                                                                                                                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MCP campaign   | **12,070 distinct scenarios passed** in 57 batches, with 12,332 attempts and 0 failures. Seed 20261226                                                                          |
| Live lab       | **28 of 28 journeys passed** with real Claude Code 2.1.358 and codex-cli 0.180.0 as callers and as sessions. **The lab handed out the tokens**                                  |
| Lab with Clerk | **29 of 29 journeys passed.** Claude Code 2.1.358 and codex-cli 0.180.0 signed in through the real Clerk development instance with the 11 custom scopes. The model was a script |
| Load           | Within all limits                                                                                                                                                               |

| Family          | Least | Passed | Kinds of scenario                                                                     |
| --------------- | ----: | -----: | ------------------------------------------------------------------------------------- |
| `mcp-protocol`  | 1,500 |  1,521 | arguments 681, words 229, paging 227, envelope 384                                    |
| `mcp-oauth`     | 2,000 |  2,021 | lifecycle 730, credential 325, token 966                                              |
| `mcp-ownership` | 2,500 |  2,520 | reading 1,354, writing 990, assigning 176                                             |
| `mcp-messages`  | 2,500 |  2,502 | together 488, decide 1,029, mailbox 985                                               |
| `mcp-delivery`  | 2,000 |  2,000 | mailbox 666, restart 215, reordered 171, dropped 193, calm 573, cut-during-answer 182 |
| `mcp-browser`   | 1,500 |  1,506 | agents-layout 220, create 419, change 411, revoke 184, inbox 272                      |

This was the fourth full attempt. The three before it failed, and the defects are in the [journal](failure-journal.md#connected-agents-mcp).

Load: 40 connected agents of 10 people for 34 seconds on one computer, with a stand-in for Clerk. The limits were set before the first run.

| Measure                     |  Median |     95% |      99% | Limit for 95% |
| --------------------------- | ------: | ------: | -------: | ------------: |
| Read                        |    7 ms | 20.6 ms |    76 ms |        250 ms |
| Leave or take out a message | 15.1 ms | 30.1 ms | 116.3 ms |        300 ms |

0 errors. One more agent ignored its limit: 237 of its calls were served and 12,680 refused.

| Condition of the MCP gate                                         | State                                                                                                        |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| More than 10,000 distinct scenarios, every family above its least | Met                                                                                                          |
| Reading, answers, messages and revoking with real agents          | Met with a scripted model                                                                                    |
| Sign-in through Clerk with Matka's permissions                    | Met in the development instance, with refusing and revoking. Renewing a token after a day was not waited for |
| No known critical or high defect                                  | Met. The review was made by the implementer, not independently                                               |
| Core gate on the same source                                      | Met, except that the phone lab was not repeated                                                              |

Only files of the labs changed after the campaigns, not the product or the campaign itself.
