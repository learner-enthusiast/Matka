# Results

On 2026-12-28, for the source with fingerprint `6573f7e5088c58c5`. Method and limits are in the [test plan](test-plan.md). Everything about managed runs, terminal output, the machine's connection and messages at any time is in the [verification of the extension](../verification/managed-sessions-extension.md), which also says which checks ran before the last small change.

| Check                                 | Outcome                                                                                                                                                                 |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core campaign                         | **12,084 distinct scenarios passed** in 55 batches, with 12,303 attempts and 0 failures. Seed 20261230                                                                  |
| [MCP campaign](#connected-agents-mcp) | **12,087 distinct scenarios passed** in 58 batches, with 12,346 attempts and 0 failures. Seed 20261229                                                                  |
| Extension campaign                    | **12,129 distinct scenarios passed** in 59 batches, with 12,177 attempts and 0 failures. Seed 20261231                                                                  |
| Live lab                              | **43 of 43 journeys passed**, not part of the numbers above                                                                                                             |
| Phone lab                             | **28 of 28 journeys passed** on an Android emulator. See [mobile evidence](mobile-evidence.md)                                                                          |
| Planted defects                       | 29 of 29 noticed. Each family first passed without a defect                                                                                                             |
| Load                                  | Within all limits                                                                                                                                                       |
| Repository, uncached                  | 77 of 77 tasks, 886 tests passed. Three more need `DATABASE_URL` and passed on their own. One adapter test is skipped by design, because it applies to Claude Code only |

## Campaign

| Family     | Least | Passed | Kinds of scenario                                                                                       |
| ---------- | ----: | -----: | ------------------------------------------------------------------------------------------------------- |
| `protocol` | 2,500 |  2,518 | question 328, typed-text 175, hook 591, frames 322, schema 256, permission 256, secret 288, command 302 |
| `state`    | 2,000 |  2,000 | steps 2,000                                                                                             |
| `storage`  | 2,000 |  2,018 | local-socket 632, outbox 801, journal 585                                                               |
| `api`      | 2,500 |  2,521 | malformed 559, access 751, ingest 533, decide 493, listing 185                                          |
| `delivery` | 2,000 |  2,017 | calm 683, reordered 264, wire 394, restart 224, dropped 237, cut-during-answer 215                      |
| `web`      | 1,000 |  1,010 | layout 200, answered-elsewhere 120, output 142, status 182, answer 366                                  |

Run it again with the same seed to get the same scenarios. Failures of earlier runs are in the [journal](failure-journal.md). They count in neither column.

## Load

40 machines of 10 people, 40 seconds, everything on one computer. The limits were set before the first run. This says nothing about production.

| Measure                             |   Median |      95% |      99% | Limit for 95% |
| ----------------------------------- | -------: | -------: | -------: | ------------: |
| Send events                         |  45.5 ms |  91.7 ms |   137 ms |        250 ms |
| Question appears on the page stream |  55.6 ms | 104.8 ms | 124.5 ms |        300 ms |
| Answer reaches the machine          | 101.9 ms | 184.8 ms |   277 ms |        300 ms |
| Read the list                       |    28 ms |  71.6 ms | 100.3 ms |        250 ms |

0 errors, at most 10 database connections, 1.8 MB heap growth, and 0 connections left at the end. All 40 machines were back 58 ms after they were all cut off.

The times are about twice those of 2026-12-26, before pages and machines kept one connection each. The cause was not looked into. It can be the added work or a busier laptop.

## Cleanup

See [the verification of the extension](../verification/managed-sessions-extension.md#cleanup).

## Release gate

| Condition                                                                             | State                                                                                   |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| More than 10,000 distinct scenarios on the final code, every family above its minimum | Met                                                                                     |
| All checks of the repository                                                          | Met                                                                                     |
| No known critical or high defect                                                      | Met. The review was made by the implementer, not independently                          |
| Real journeys, from hook to log to dashboard to the exact session                     | Met with the real agents and **a scripted model**                                       |
| Interface and accessibility                                                           | Met for automated checks and a review of the screenshots. **No screen reader was used** |
| Cleanup                                                                               | Met                                                                                     |

On 2026-12-25 the owner was asked whether agents with a scripted model are enough, and then asked for the phone app. That was taken as a yes. Real models were tried on 2026-12-26 with the owner's own accounts, as described in the [build progress](../build-progress.md#real-models-expiry-and-injection).

Not tested: a physical phone, iOS, two physical computers, macOS, Windows, several server processes, and a real power failure.

## Connected agents (MCP)

For the same product code. The conditions of the MCP gate are met, with the limits named below.

| Check                   | Outcome                                                                                                                                                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MCP campaign            | **12,087 distinct scenarios passed** in 58 batches, with 12,346 attempts and 0 failures. Seed 20261229                                                                                                                                      |
| Live lab, on 2026-12-26 | **28 of 28 journeys passed** with real Claude Code 2.1.358 and codex-cli 0.180.0 as callers and as sessions. **The lab handed out the tokens**                                                                                              |
| Lab with Clerk          | **31 of 31 journeys passed** on 2026-12-28. Claude Code 2.1.358 and codex-cli 0.180.0 signed in through the real Clerk development instance with the 13 custom scopes, and used `send_prompt` and `get_session_log`. The model was a script |
| Load                    | Within all limits                                                                                                                                                                                                                           |

| Family          | Least | Passed | Kinds of scenario                                                                     |
| --------------- | ----: | -----: | ------------------------------------------------------------------------------------- |
| `mcp-protocol`  | 1,500 |  1,515 | arguments 645, envelope 387, words 235, paging 248                                    |
| `mcp-oauth`     | 2,000 |  2,022 | credential 348, lifecycle 754, token 920                                              |
| `mcp-ownership` | 2,500 |  2,518 | writing 1,040, assigning 188, reading 1,290                                           |
| `mcp-messages`  | 2,500 |  2,514 | mailbox 1,003, together 493, decide 1,018                                             |
| `mcp-delivery`  | 2,000 |  2,000 | cut-during-answer 202, mailbox 686, dropped 176, calm 576, restart 178, reordered 182 |
| `mcp-browser`   | 1,500 |  1,518 | agents-layout 197, create 444, change 425, revoke 186, inbox 266                      |

Earlier attempts failed, and the defects are in the [journal](failure-journal.md#connected-agents-mcp).

Load: 40 connected agents of 10 people for 34 seconds on one computer, with a stand-in for Clerk. The limits were set before the first run.

| Measure                     |  Median |     95% |     99% | Limit for 95% |
| --------------------------- | ------: | ------: | ------: | ------------: |
| Read                        |  8.1 ms |   41 ms | 97.9 ms |        250 ms |
| Leave or take out a message | 18.6 ms | 81.8 ms |  223 ms |        300 ms |

0 errors. One more agent ignored its limit: 237 of its calls were served and 11,657 refused.

| Condition of the MCP gate                                         | State                                                                                                        |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| More than 10,000 distinct scenarios, every family above its least | Met                                                                                                          |
| Reading, answers, messages and revoking with real agents          | Met with a scripted model                                                                                    |
| Sign-in through Clerk with Matka's permissions                    | Met in the development instance, with refusing and revoking. Renewing a token after a day was not waited for |
| No known critical or high defect                                  | Met. The review was made by the implementer, not independently                                               |
| Core gate on the same source                                      | Met                                                                                                          |
