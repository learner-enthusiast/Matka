# Mobile evidence

Recorded on 2026-12-28 by `lab/mobile.ts --record` with Android 15, 2.1.358 (Claude Code) and codex-cli 0.180.0. **28 journeys passed, 0 failed.** The machine-readable report is [mobile-lab.json](results/mobile-lab.json). Failures of earlier runs are in the [journal](failure-journal.md#the-real-phone-and-the-campaign-of-the-extension).

**Real:** the phone app as a standalone release build, the installed agents and their hooks, `matka` and its daemons, HTTP, WebSocket, the server, PostgreSQL in Docker, and two people who sign in to Clerk's development instance on the phone.

**Simulated:** the phone is an **emulator**, and the model's words come from a script, so no agent account was used and nothing was charged. The three machines are namespaces of one computer. The phone reaches the server through `adb` instead of a network. For that, the build may use plain HTTP to its own loopback address. Otherwise it is the product.

Where an answer went is checked outside Matka, as in the [other lab](live-evidence.md): a command ran only when its file exists, and text arrived only when the scripted model finds it in that session and in no other.

| ID  | Journey                                                          | Evidence                                                                                       |
| --- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| M01 | machines of two accounts are paired in the browser               | machines: lab-one, lab-three, lab-two                                                          |
| M02 | a server that does not admit the app refuses its real token      | refused: true                                                                                  |
| M03 | after the server admits the app, the same sign-in works          | live: true; keptSignIn: true                                                                   |
| M04 | only shared sessions of this account appear, and appear live     | shared: 5; hidden: 2                                                                           |
| M05 | the timeline shows the hooks of a real turn in order             | hooks: Stop, UserPromptSubmit, Stop, PostToolUse, PreToolUse, UserPromptSubmit                 |
| M06 | approve a command of Claude Code on the phone                    | commandRan: true; audit: requested, answered, delivery_attempted, received, handed_off         |
| M07 | deny a command of Claude Code on the phone                       | commandRan: false; audit: requested, answered, delivery_attempted, received, handed_off        |
| M08 | approve a command of Codex on the phone                          | commandRan: true; audit: requested, answered, delivery_attempted, received, handed_off         |
| M09 | deny a command of Codex on the phone                             | commandRan: false; audit: requested, answered, delivery_attempted, received, handed_off        |
| M10 | typed text reaches exactly the Claude Code session that asked    | reached: a; audit: requested, answered, delivery_attempted, received, handed_off               |
| M11 | a message reaches exactly the idle Codex session                 | reached: x; sameRun: true                                                                      |
| M12 | two machines ask at once and are answered in reverse             | machines: 2                                                                                    |
| M13 | a draft stays with its own question                              | reached: a                                                                                     |
| M14 | a link to another account's session or question shows nothing    | stillWaiting: true                                                                             |
| M15 | answering at the machine closes the question on the phone        | audit: requested, cancelled                                                                    |
| M16 | an answer without a connection is refused and never sent later   | audit: requested, cancelled                                                                    |
| M17 | the server restarts, and the phone recovers by itself            | audit: requested, answered, delivery_attempted, received, handed_off                           |
| M18 | in the background nothing stays open, and coming back is current | open: 3; inBackground: 0; audit: requested, answered, delivery_attempted, received, handed_off |
| M19 | a killed app keeps the sign-in and forgets the draft             | signedIn: true; draftKept: false                                                               |
| M20 | a message that no agent asked for is sent from the phone         | reached: b                                                                                     |
| M21 | what a run prints is followed on the phone                       | lines: 120                                                                                     |
| M22 | the phone says when a machine is cut off, and what it did        | live: true                                                                                     |
| M23 | large text on a small screen keeps everything reachable          | answered: true                                                                                 |
| M24 | everything to touch is large enough and has a name               | inbox: 7; sessions: 13; devices: 10; account: 6; session: 3; question: 6                       |
| M25 | revoking a machine on the phone stops it at once                 | audit: requested, cancelled                                                                    |
| M26 | signing out and in as someone else shows nothing of before       | switched: true                                                                                 |
| M27 | clearing the phone works without a connection                    | signedOut: true                                                                                |
| M28 | nothing private is in the logs                                   | serverBytes: 146282; phoneBytes: 2379774                                                       |

Afterwards the container `matka-lab-67bb22` was removed, both test people were deleted and the app was uninstalled. Screenshots of this run are in [part-03](../screenshots/part-03).

## Also checked

| Check                                                                 | Outcome    |
| --------------------------------------------------------------------- | ---------- |
| Tests of screens and logic, with a scripted server and scripted Clerk | 51 passed  |
| JavaScript for Android and iOS                                        | Both build |
| Secret values from `.env` in the Android bundle                       | None found |
| Versions against the Expo SDK                                         | Up to date |

## Not tested

- **A physical phone**, and a phone on a real network with an HTTPS server.
- **iOS.** Only its JavaScript was built. It needs a Mac to run.
- **A screen reader.** Names, sizes and large text were checked automatically, but nobody used the app with TalkBack or VoiceOver.
- Real models, and the agents' terminal interfaces.
- A second factor on the phone apart from Clerk's emailed code.
- People who do not know Matka.
