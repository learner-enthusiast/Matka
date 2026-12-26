# Results

On 2026-12-26, for the source with fingerprint `552200601f483f1e`, which includes the phone app. The first pass, before that work, was on 2026-12-25 for `c43444b6dfec6a67`. Method and limits are in the [test plan](test-plan.md).

| Check                  | Outcome                                                                                                                                                                 |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Campaign               | **12,064 distinct scenarios passed** in 54 batches, with 12,241 attempts and 0 failures. Seed 20261225                                                                  |
| Live lab               | **40 of 40 journeys passed**, not part of the number above                                                                                                              |
| Planted defects        | 12 of 12 noticed                                                                                                                                                        |
| Load                   | Within all limits                                                                                                                                                       |
| Phone lab              | **25 of 25 journeys passed** on an Android emulator. See [mobile evidence](mobile-evidence.md)                                                                          |
| `pnpm check`, uncached | 65 of 65 tasks, 568 tests passed. Three more need `DATABASE_URL` and passed on their own. One adapter test is skipped by design, because it applies to Claude Code only |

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

| Measure                             |  Median |      95% |      99% | Limit for 95% |
| ----------------------------------- | ------: | -------: | -------: | ------------: |
| Send events                         | 26.8 ms |  55.6 ms |  68.5 ms |        250 ms |
| Question appears on the page stream | 33.8 ms |  62.8 ms |  75.3 ms |        300 ms |
| Answer reaches the machine          | 60.8 ms | 102.4 ms | 120.6 ms |        300 ms |
| Read the list                       | 12.6 ms |    41 ms |  49.8 ms |        250 ms |

0 errors, at most 10 database connections, 4 MB heap growth, and 0 connections left at the end. All 40 machines were back 30 ms after they were all cut off.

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
