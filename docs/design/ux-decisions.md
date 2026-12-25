# Dashboard decisions

For the pages Sessions, one session, and Activity. The [design system](../design-system.md) still applies.

## Tasks

| Task                     | Path                                                                                               |
| ------------------------ | -------------------------------------------------------------------------------------------------- |
| Find the machine         | Sessions → Machine filter, or its name in every row. Devices lists all machines                    |
| Find the session         | Sessions → newest first, with agent, last eight characters of its ID, and state                    |
| Understand why it waits  | The question is on top of Sessions, with the command itself                                        |
| Send the intended answer | On the same card. Deny needs one click, Approve two, text a button                                 |
| Know what became of it   | The same card changes: saved, received, passed on, unclear, or did not arrive                      |
| Find out what went wrong | The state says why sharing ended. "Live" says whether the page is current. Activity has every step |

```
Sessions                                    Live      One session                          Live
Needs your answer                                     Codex 5de7ff9c
2 questions are waiting.                              Status   Idle
┌ Wants to run a command      8 minutes left ┐        Machine  workstation
│ Claude Code 3804ff92 on workstation        │        Needs your answer
│ ┌ rm -r build ──────────────────────────┐  │        ┌ card, as on the left ───────────┐
│ └───────────────────────────────────────┘  │        └─────────────────────────────────┘
│ [Deny] [Approve…]                          │        ▸ What can be answered here?
└────────────────────────────────────────────┘        Events, newest first
▸ 1 idle session can take a message                   Finished a command         3:40:02 PM
All sessions   [Status] [Agent] [Machine] [Search]    …
rows
```

## Decisions

1. **Questions come before the list.** Someone who opens the page because an agent waits should not have to search. The oldest question is first, because it runs out first. Offers to idle sessions wait in a closed section, since they block nobody.
2. **Approve takes two steps, and neither is preselected.** After "Approve…" the focus is on "Go back". Deny is safe and takes one step.
3. **Approve is missing when the page cannot show everything.** The card says why.
4. **States say only what is known.** "Saved", "The machine has it" and "Passed to" are different facts. An unclear delivery is called unclear, and there is no button to repeat it.
5. **A silent session is "Unknown. Last known as working".** No news is not proof of work.
6. **The answered card stays until it is hidden**, also after reconnecting, so its outcome is not missed.
7. **Unsent text belongs to one question.** It never moves to another, and ends with the page or the account.
8. **State is always text.** Colour never carries it alone.
9. **The page repairs itself.** It reads again after a lost request and with every new stream. It shows the time of what it shows when that is old.
10. **Filters are in the address**, so Back and shared links work. IDs in an address give no access.

## References

Read on 2026-12-25 as text at fixed revisions. Nothing was installed or run from them.

| Source                                                                                                             | Revision                                                                                     | License    | Used for                                            |
| ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- | ---------- | --------------------------------------------------- |
| [Vercel web-design-guidelines](https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines) | `18e8440f8e9eebe072fe1617bf19af957e942a97`, rules `434b7f91364665f2f733b310ec54809bf8f37937` | MIT        | Focus, forms, empty and error states, addresses     |
| [Anthropic frontend-design](https://github.com/anthropics/skills/tree/main/skills/frontend-design)                 | `719bc4d770751e89b8937629f83a2f87bcdef070`                                                   | Apache-2.0 | Restraint, and words written from the reader's side |
| [NN/g usability heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/)                            | As updated 2026-08-20                                                                        | Read only  | The audit below                                     |
| [WCAG 2.2](https://www.w3.org/WAI/WCAG22/quickref/)                                                                | Recommendation                                                                               | Read only  | Focus, target size, status messages                 |

Not followed: Vercel's rule for Title Case in headings, because Matka uses sentence case everywhere, and the frontend skill's call for a distinctive palette, because the product asks for a restrained dark interface.

## Audit

Of the built application with real agents and test accounts. Screenshots are in [part-02](../screenshots/part-02).

| Heuristic                      | Finding                                                                                                                    |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Visibility of system status    | **Fixed:** after one lost request the card stayed on "The machine has it" for up to a minute. It now tries again by itself |
| Match with the real world      | Words come from the agents' own prompts. "Intervention" appears nowhere on the page                                        |
| User control and freedom       | "Go back" before approving. An answer cannot be withdrawn, since the agent may have it                                     |
| Consistency                    | One card and one set of words on every page                                                                                |
| Error prevention               | Approval in two steps, only with the full command visible                                                                  |
| Recognition rather than recall | The answer stays next to what was asked                                                                                    |
| Flexibility                    | Everything works with the keyboard. There are no shortcuts yet                                                             |
| Minimalist design              | Offers to idle sessions and explanations are folded                                                                        |
| Recovering from errors         | Messages name the next step. An answer that failed to send can be sent again safely                                        |
| Help                           | "What can be answered here?" explains the limits of each agent                                                             |

Also **fixed** after looking at the screenshots: a long word in a question made the page scroll sideways, entries outside the view reserved too much height, one outage was reported three times on a session's page, an idle session that can take a message looked like one that needs an answer, and unused offers were listed as questions. Accessibility was checked with axe-core for WCAG 2.2 A and AA, with the keyboard, for targets of at least 24 pixels, and for widths from 320 to 1,400 pixels. **Not done:** a test with a screen reader, and with people who do not know Matka.
