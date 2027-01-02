# Agent capabilities

What Matka can rely on in Claude Code and Codex, and since 2026-12-28 in [four more agents](#other-agents). Claude Code and Codex were tested on 2026-12-25 with Claude Code 2.1.358 and codex-cli 0.180.0, on Linux x64 (Ubuntu 24.04). Repeat the lab after upgrading either agent.

## How to read this

| Label          | Meaning                                                                                       |
| -------------- | --------------------------------------------------------------------------------------------- |
| Live           | Observed in the installed binary, driven through its headless protocol, with a scripted model |
| Documented     | Stated in the official documentation, not observed here                                       |
| Fixture-tested | Matka's own code handles a captured payload. Says nothing about agents                        |
| Unverified     | Not established. Matka must keep it disabled                                                  |
| Unsupported    | The agent has no such capability                                                              |

**No live result comes from an interactive terminal session.** Automating one would mean injecting keystrokes, which these tasks forbid. "Host" below means the program driving the agent, which takes the place of the terminal prompt. Terminal behavior is Unverified until someone completes the [checklist](#terminal-checklist). macOS and Windows are Unverified throughout.

The method is in the [probe README](../scripts/agent-probe/README.md). Names in `code` under Evidence are experiments in [Claude's results](../scripts/agent-probe/fixtures/claude/evidence.json), [Codex's results](../scripts/agent-probe/fixtures/codex/evidence.json) or the `-slow` and `-direct` files next to them.

Sources: Claude Code [hooks](https://code.claude.com/docs/en/hooks), [skills](https://code.claude.com/docs/en/skills), [settings](https://code.claude.com/docs/en/settings). Codex [hooks](https://learn.chatgpt.com/docs/hooks), [skills](https://learn.chatgpt.com/docs/build-skills), [app-server](https://learn.chatgpt.com/docs/app-server), [configuration](https://learn.chatgpt.com/docs/config-file/config-reference). The Codex addresses in the task brief now redirect there.

## Summary

| Capability                                     | Claude Code                                         | Codex                                    | Matka                                        |
| ---------------------------------------------- | --------------------------------------------------- | ---------------------------------------- | -------------------------------------------- |
| Metadata from lifecycle hooks                  | Live                                                | Live                                     | Built                                        |
| Session ID that separates same-directory use   | Live                                                | Live                                     | Built                                        |
| Exact command consumed without a model         | Live                                                | Live                                     | Built                                        |
| Proof that a person typed the command          | Live for scheduled prompts, see [consent](#consent) | Unsupported                              | See consent                                  |
| Remote allow or deny through a hook            | Live, headless only                                 | Live, headless only                      | [Remote answers](remote-answers.md)          |
| Answering the agent's question with text       | Live, headless only (`updatedInput`)                | Live, only through a shared app-server   | [Remote answers](remote-answers.md)          |
| Message to an idle session                     | Live, but framed as not from the user               | Live, only through a shared app-server   | Codex only                                   |
| Start, resume and stop from elsewhere          | Live, in its own interface                          | Live, in its own interface               | [Remote launch](remote-launch.md)            |
| Another model or effort from elsewhere         | Live, by opening the session again                  | Live, by opening the session again       | [Models](remote-launch.md#models-and-effort) |
| Its own commands from elsewhere                | Unsupported                                         | Live: `/compact`, `/review`              | [Codex only](native-commands.md)             |
| Side question (`/btw`, `/side`) from elsewhere | Unsupported. Live in the terminal                   | Unsupported. Documented for the terminal | Not offered                                  |
| Which subagent started which                   | Live                                                | Unsupported. Only that they exist        | [Subagents](subagents.md)                    |

Monitoring needs only the first three. What acts on a session or a machine stays off until its owner chooses it there.

## Other agents

Matka finds, starts, resumes and tracks these five, and shares them with your account. You can also [start, resume and stop](remote-launch.md) them from elsewhere, and choose their [model and effort](remote-launch.md#models-and-effort). Matka cannot answer them or send them anything while they run. Checked on 2026-12-28, on Linux x64 only, in their own interfaces.

| Agent           | Matka calls it | Version tested     | Status  | Model in the tests                   |
| --------------- | -------------- | ------------------ | ------- | ------------------------------------ |
| Grok Build      | `grok`         | 2.0.25             | Partial | Real, with the owner's sign-in       |
| Cursor CLI      | `cursor`       | 2026.12.15-99da7c2 | Partial | Real, with the owner's sign-in       |
| Antigravity CLI | `agy`          | 1.6.4              | Partial | Real, with the owner's sign-in       |
| Copilot CLI     | `copilot`      | 1.0.114            | Partial | Scripted. No GitHub account was used |
| Gemini CLI      | `gemini`       | 0.41.2             | Partial | Scripted. No Google account was used |

"Partial" means that everything marked Yes below was seen with the real program, and that remote control is missing.

| What                                            | Grok Build | Cursor CLI            | Copilot CLI       | Antigravity CLI   | Gemini CLI |
| ----------------------------------------------- | ---------- | --------------------- | ----------------- | ----------------- | ---------- |
| Found when you start it yourself                | Yes        | Yes                   | With first prompt | With first prompt | Yes        |
| Started by Matka, left and opened again         | Yes        | Yes                   | Yes               | Yes               | Yes        |
| Resume by exact ID, never tracked before        | Yes        | Yes                   | Yes               | Yes               | Yes        |
| Resume keeps the same run and row               | Yes        | Yes                   | Yes               | Yes               | Yes        |
| Prompts, tools and ends of turns                | Yes        | Yes, not in `--print` | Yes               | Yes               | Yes        |
| Waiting for your permission is shown            | Yes        | Shell commands only   | Yes               | Yes               | Yes        |
| Your interruption is shown                      | Not tried  | Yes                   | Not tried         | Yes               | Not tried  |
| Failed tools are told apart                     | No         | Yes                   | No                | No                | No         |
| The end of a session                            | Yes        | Yes                   | Yes               | Seen from outside | Yes        |
| Output kept on this computer                    | Yes        | Yes                   | Yes               | Yes               | Yes        |
| Output sent to the server                       | No         | No                    | No                | No                | No         |
| Started, resumed and stopped from the dashboard | Yes        | Yes                   | Yes               | Yes               | Yes        |
| Its own commands from the dashboard             | No         | No                    | No                | No                | No         |
| Subagents listed                                | No         | No                    | Direct ones       | No                | No         |
| Answers and messages from the dashboard         | If hosted  | If hosted             | If hosted         | If hosted         | If hosted  |
| Earlier conversation imported                   | No         | No                    | No                | No                | No         |

- **How they are answered.** No hook was found that waits for exactly the question on the screen. Copilot's `permissionRequest` also runs for what Copilot allows by itself, and Cursor's `beforeShellExecution` runs before every command. All five also speak the [Agent Client Protocol](https://agentclientprotocol.com). Started like that, they ask the program that started them, after their own rules, and wait. `matka-cli run grok --answers` and starts from elsewhere on a machine that allows answers use it. Evidence: `evidence-hosted.json` of each agent, made by `node scripts/agent-probe/lab/hosted.ts`.
- **How their own questions are answered.** Grok, Copilot and Antigravity ask the program that hosts them, each in its own words. Cursor and Gemini cannot when they are hosted, so Matka gives them one tool, `ask_the_user`, on a local address that only that agent is told. The tool does nothing but ask, so Matka allows it without a question of its own. Cursor gives up on a tool after 60 seconds, so it is told to ask again, and the question stays open meanwhile. Gemini uses such a tool only in a folder that you trusted in Gemini itself.
- **What a hosted agent ignores.** Cursor, Copilot, Antigravity and Gemini drop an option for plan mode without a word, and Cursor and Antigravity also one for the model. Matka sets both in the protocol, and ends the agent if it refuses.
- **What can be approved.** Only what the question says completely, and only once. Gemini names a command, but not in which folder of the project it runs, so Matka adds that. Cursor and Gemini were checked with separate settings, and Gemini with a scripted model.
- **Going on.** Grok, Copilot and Antigravity also open conversations of their own interface like this. Cursor keeps hosted ones apart. For Gemini only hosted ones were checked.
- **Why output stays here.** One terminal of these agents can show several sessions, also some that you never shared.
- **What each one does not say** is printed by `matka-cli doctor`, from the `limitations` of its adapter.
- **Grok Build and Cursor CLI are separate programs here**, with separate histories, although their makers present them as one product family. A session of one is unknown to the other.
- **Gemini CLI is an older program.** Google's newer one is Antigravity CLI. Whether your Google account may still use Gemini CLI was not tested. Matka never mixes their sessions.
- **Antigravity CLI says little.** It has no hook for the end of a session, for a question, a refusal or an interruption. The last three come from [what it shows](#agents-that-do-not-say-that-they-ask). For the first, the hook tells Matka which program runs it, and Matka closes the session a few seconds after that program is gone. A subagent that reports back looks like another prompt.
- **Antigravity's hooks file is shared** with Google's desktop app and editor. Matka ignores what those two and subagents report. One entry of the wrong shape would turn off every hook in that file, so setup writes each one in the shape that was seen to work, and a test checks it.
- **Names are not proof.** `agent` could be any program, so it counts as Cursor only if it leads to Cursor's own file.
- **Hooks of others.** Copilot, Cursor and Grok Build can read hooks that were written for Claude Code, and Copilot's payloads even look the same. Matka's hook ignores a call that carries the mark of another agent.
- **The record** is [`capabilities.json`](../scripts/agent-probe/fixtures/capabilities.json). Matka may offer only what is `native` there, and tests compare the two. The evidence is next to it, in the folder of each agent.

### Agents that do not say that they ask

Neither Cursor CLI nor Antigravity CLI runs a hook when it asks whether a command may run. Matka finds out in two other ways. Both only read, so neither can answer a question or hold up the agent.

| Agent           | How Matka knows                                                                                                                                                                                    | Shown after   |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Antigravity CLI | It tells the command for the title of the window what it shows, also that a question is open. `matka-cli setup` puts a command there that writes nothing, so the title stays as it is              | Less than 1 s |
| Cursor CLI      | Its `preToolUse` hook comes before the question, and the command starts as a shell under its program after the answer. If no shell starts, Cursor asks. When one starts, the question was answered | About 3 s     |

- **Your own title or status line stays.** If you have a title command, Matka takes the status line. If you use both, it takes neither and says so. Then Antigravity looks as if it was working while it asks.
- **What is kept:** the session and whether it asks, works or is idle. Antigravity also sends its account's address and other details there. Matka drops them.
- **Cursor's other questions are not seen.** A web page, an MCP tool or a question of its own starts no shell, and a slow page looks the same as a question.
- **Cursor can look as if it asked** when something else delays a command for more than three seconds, such as its automatic review. It is corrected when the command starts.
- **After an answer** the session is `working` again, through the event `permission.answered`. Claude Code, Codex and the others do not say when a question was allowed, so they stay at "waiting" until the tool ends.
- **The evidence** is the experiment `asking` in the folder of each agent. In it, a person allows one command, refuses one and interrupts a turn.

## Identity

| Field              | Claude Code                                  | Codex                                                      | Evidence                  |
| ------------------ | -------------------------------------------- | ---------------------------------------------------------- | ------------------------- |
| Session            | `session_id`                                 | `session_id`, equal to the app-server thread ID            | `lifecycle`               |
| Turn               | `prompt_id`, absent before the first prompt  | `turn_id`, on turn events only                             | `lifecycle`               |
| Transcript pointer | `transcript_path`, always present in the lab | `transcript_path`, present in the lab. Documented nullable | `events.json`             |
| Subagent           | Parent's `session_id`, plus `agent_id`       | Parent's `session_id`, plus `agent_id`                     | `subagentIdentity`        |
| Resume             | Same ID, SessionStart `source: resume`       | Same                                                       | `twoSessionsOneDirectory` |
| Fork               | New ID, `source: fork`                       | Same                                                       | `twoSessionsOneDirectory` |

Two concurrent sessions in one directory had different IDs, and each hook reported its own. Never derive a session from `cwd`. A payload without a session ID is rejected, not guessed (Fixture-tested).

## Events

| Moment                     | Claude Code                                              | Codex                                                                  |
| -------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------- |
| Session opens              | SessionStart (Live)                                      | SessionStart, at the first turn, not when the thread is created (Live) |
| Prompt                     | UserPromptSubmit (Live)                                  | UserPromptSubmit (Live)                                                |
| Slash command expands      | UserPromptExpansion (Live)                               | Unsupported                                                            |
| Tool starts, ends          | PreToolUse, PostToolUse (Live)                           | Same (Live)                                                            |
| Tool fails                 | PostToolUseFailure (Live)                                | PostToolUse, with no sign of the failure that Matka reads (Live)       |
| Approval needed            | PermissionRequest (Live)                                 | PermissionRequest (Live)                                               |
| Prompt left waiting        | Notification `permission_prompt` after 6 s (Live)        | Unsupported                                                            |
| Turn completes             | Stop (Live)                                              | Stop (Live)                                                            |
| Turn fails on an API error | StopFailure (Live)                                       | No separate event documented                                           |
| User interrupts            | Interrupt, and no Stop (Live)                            | Same (Live)                                                            |
| Session idle               | Notification `idle_prompt` after about 60 s (Documented) | Unsupported                                                            |
| Session ends, or SIGTERM   | SessionEnd (Live)                                        | SessionEnd, reason always `other` (Live)                               |
| Killed with SIGKILL        | Nothing (Live)                                           | Nothing (Live)                                                         |

- Stop means that a turn ended. The session is still open, and more turns can follow under the same ID. This also holds after an interruption.
- A missing SessionEnd proves nothing. The daemon needs its own rule for stale sessions.
- When a Claude Code subagent finishes, the main session gets another UserPromptSubmit and Stop that nobody typed.
- Codex allows SessionEnd and Interrupt hooks 1 s by default and 3 s at most. Claude Code gives SessionEnd hooks 1.5 s in total by default (Documented). These hooks must hand over quickly.
- Codex documents SessionEnd for an unattached thread after 30 minutes idle, so it does not always mean that the person has left.

### Hooks that exist and hooks that Matka uses

Compared with the official references for [Claude Code](https://code.claude.com/docs/en/hooks) and [Codex](https://learn.chatgpt.com/docs/hooks) on 2026-12-25. A hook that Matka does not use is Documented at most, unless this page says otherwise.

| Agent       | Used                                                                                                                                                                                       | Not used                                                                                                                                                                                                                                                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Code | SessionStart, UserPromptSubmit, UserPromptExpansion, PreToolUse, PermissionRequest, PostToolUse, PostToolUseFailure, SubagentStart, SubagentStop, Stop, StopFailure, Interrupt, SessionEnd | Setup, PreSkillShellCommand, PermissionDenied, PostToolBatch, Notification, MessageDisplay, TaskCreated, TaskCompleted, TeammateIdle, InstructionsLoaded, ConfigChange, CwdChanged, DirectoryAdded, FileChanged, WorktreeCreate, WorktreeRemove, PreCompact, PostCompact, PreModelSwitch, PostModelSwitch, Elicitation, ElicitationResult |
| Codex       | SessionStart, SubagentStart, PreToolUse, PermissionRequest, PostToolUse, UserPromptSubmit, SubagentStop, Stop, Interrupt, SessionEnd                                                       | PreCompact, PostCompact, PreModelRequest, PostModelRequest                                                                                                                                                                                                                                                                                |

Both adapters declare what they cannot report as `capabilities`: Codex has no signal for failed tools, failed turns or hosted tools such as web search. `capabilities.remote` names what can be answered from outside; see [Remote answers](remote-answers.md).

## Permission requests

The agents differ in the way that matters most for remote replies.

|                               | Claude Code                                                       | Codex                                                                   | Evidence                                                      |
| ----------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------- |
| Waiting hook hides the prompt | No. Host and hook are asked at the same time                      | **Yes.** The host is asked only after the hook ends                     | `permissionHostAnswersWhileHookWaits`, `hookWaitBlocksPrompt` |
| First answer                  | Wins. A hook's answer withdraws the host's request                | The hook's answer, so the host is never asked                           | `permissionHookAnswersFirst`, `permissionAllow`               |
| Host answers first            | The command proceeds, and the hook **keeps running, unsignalled** | Cannot happen                                                           | `permissionHostAnswersWhileHookWaits`                         |
| Allow                         | Command runs                                                      | Command runs                                                            | `hostedAllow`, `permissionAllow`                              |
| Deny                          | Command does not run                                              | Command does not run                                                    | `hostedDeny`, `permissionDeny`                                |
| Empty output, exit 0          | Normal prompt                                                     | Normal prompt                                                           | `hostedNoDecision`, `permissionNoDecision`                    |
| Malformed output              | Normal prompt                                                     | Hook marked failed, normal prompt                                       | `hostedMalformedOutput`, `permissionMalformedOutput`          |
| Exit 2                        | Normal prompt                                                     | **Denies**                                                              | `hostedExitTwo`, `permissionExitTwo`                          |
| Timeout                       | SIGTERM, normal prompt                                            | Killed, normal prompt                                                   | `hostedHookTimeout`, `permissionHookTimeout`                  |
| Default timeout               | 600 s (Documented)                                                | 600 s (reported by `hooks/list`)                                        |                                                               |
| Interrupted while waiting     | SIGTERM, then Interrupt. Command does not run                     | Killed without a catchable signal, then Interrupt. Command does not run | `interruptWhileHookWaits`                                     |
| No host to ask                | Denied, unless a hook allows it                                   | Not tested                                                              | `permissionNoDecisionWithoutHost`                             |

Both agents accept this on stdout:

```json
{
  "hookSpecificOutput": {
    "hookEventName": "PermissionRequest",
    "decision": { "behavior": "deny", "message": "Reason" }
  }
}
```

Claude Code also documents `updatedInput`, `updatedPermissions` and `interrupt`. Codex reserves them: an allow carrying `updatedInput` was discarded and the normal prompt followed (`permissionReservedField`).

Codex runs the hook only when it would otherwise ask:

| Approval policy | Command                   | Hook ran | Host asked |
| --------------- | ------------------------- | -------- | ---------- |
| `untrusted`     | `touch`                   | Yes      | Yes        |
| `on-request`    | `touch`, no escalation    | No       | No         |
| `on-request`    | Asks to leave the sandbox | Yes      | Yes        |
| `never`         | `touch`                   | No       | No         |

What follows for Matka:

- Matka's PermissionRequest hook must report and exit 0 at once, unless the person turned on remote answers for this session. On Codex, any wait holds back the user's own prompt, so there Matka waits two minutes at most.
- It must never exit 2. A crash or a missing binary must produce some other exit code or, better, 0.
- A waiting Claude Code hook has to notice by itself that the request was settled elsewhere. The daemon learns it from PostToolUse, Stop or Interrupt. The PermissionRequest payload has no tool use ID, so it compares a digest of the tool and its input.

## Activation

### What works

| Input                        | Claude Code                                                                         | Codex                                                |
| ---------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Exact command                | `/matka start`, `/matka stop`, `/matka status`                                      | `$matka start`, `$matka stop`, `$matka status`       |
| Consumed by a hook           | Yes, at UserPromptExpansion or UserPromptSubmit                                     | Yes, at UserPromptSubmit                             |
| Model calls                  | None                                                                                | None                                                 |
| Feedback                     | The hook's `reason` reached the host                                                | Same                                                 |
| Later turns                  | Work normally                                                                       | Work normally, without the blocked prompt in context |
| Without the hook, as a skill | Needs a model call. `${CLAUDE_SESSION_ID}` matches the hook's ID                    | Needs a model call. The ID is not in the prompt      |
| Evidence                     | `exactCommandBlockedAtExpansion`, `exactCommandBlockedLocally`, `skillRunsAsPrompt` | `exactCommandBlockedLocally`, `skillRunsAsPrompt`    |

The hook should therefore do the work, using the session ID in its own payload. The skill makes the command discoverable. Selecting it through Codex's `/skills`, and how either terminal shows the feedback, are Unverified.

With two sessions in one directory, only the one that sent the exact command was activated (`activateOneOfTwo`). A resumed conversation keeps its ID and a fork gets a new one. Matka starts both untracked, unless `matka-cli resume` chose the conversation. This experiment used the probe's parser on recorded payloads. [Matka itself](#matka-on-real-agents) was tested later.

### What must not activate

The parser accepts only the whole prompt, ignoring trailing whitespace. Mentions, quotes, code blocks, pasted text, extra words and the other agent's spelling are ordinary prompts (Fixture-tested). The agents pass all of these to the hook as plain text (`promptLikeText`). Claude Code itself does expand `/matka start and then …` as a command with extra arguments, so the hook must check `command_args` exactly too.

A bare `/matka start` pasted on its own is identical to a typed one.

### Consent

**UserPromptSubmit does not prove that a person typed the text.**

- Claude Code: the scripted model scheduled `/matka start` with CronCreate. The hook received it with exactly the fields of a typed prompt (`slowScheduledPrompt`).
- Codex: a second app-server client and `codex queue` can both submit text, and the hook sees the client's text as an ordinary prompt (`secondClientWakesIdleThread`).

For Claude Code there is a better signal. With `disable-model-invocation: true` in the skill, the scheduled prompt did not fire UserPromptExpansion, while a prompt sent as user input did. Without that setting, it did fire (`slowScheduledPromptInvocableSkill`). Other automatic sources, such as cross-session messages, are Unverified.

Claude Code also states the origin outright, but only to PreSkillShellCommand hooks, which run when a skill contains an injected shell command. Their `invoked_by` was `user` for a prompt sent as user input and `claude` for the scheduled one. The skill then still loads and calls the model, so this is a fallback, not the first choice. A host program that sends the text also counts as `user`.

For Codex no equivalent exists. Any process running as the same user could submit the exact command.

The rules that Matka follows:

1. Claude Code: activate on UserPromptExpansion with `command_name` `matka` and an exact argument, never on UserPromptSubmit alone. Ship the skill with `disable-model-invocation: true`.
2. Codex: activate on the exact UserPromptSubmit text. Accept the remaining risk only because activation shares metadata and grants no control, and show it to the user when it happens.
3. Natural language never activates. No trustworthy signal was found, so answer with the exact command or the local session selector.
4. If the ID is missing or a selection matches several sessions, change nothing and ask.

### Reaching a local socket

| From                       | Claude Code                                                                                                   | Codex                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Hook, with the sandbox on  | Reached (`directHookSocketWithSandboxOn`)                                                                     | Reached (`hookSocketWithSandboxOn`)                                               |
| Model's shell, sandbox off | Reached (`skillShellReachesSocket`)                                                                           | Reached (`directSandboxedSocket`)                                                 |
| Model's shell, sandbox on  | Not reached. The sandbox failed to start on this machine, so the documented socket block itself is Unverified | Blocked with EPERM in `workspace-write` and `read-only` (`directSandboxedSocket`) |

Hooks run outside the agents' command sandboxes, so hook-based activation needs no sandbox change and no permission prompt. A skill that runs a shell command would need one. Matka must not ask users to enable `allowAllUnixSockets`.

## Idle sessions

These are four different things: a waiting PermissionRequest hook, a waiting Stop hook, a truly idle session, and delivery over a network. Only the third is a wake-up.

A Stop hook that waits keeps the turn open, and `decision: block` continues that same turn with `stop_hook_active: true` (`stopHookBlocks`, both agents). The user sees an unfinished turn, so it does not suit waiting for a remote reply.

|                         | Claude Code `asyncRewake`                                                                        | Codex shared app-server                                                                     | Codex `queue`                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Same conversation wakes | Yes, same ID (`asyncRewakeIdle`)                                                                 | Yes, with full context (`secondClientWakesIdleThread`)                                      | If sent to the app-server holding the thread (`queueCommand`)                 |
| Otherwise               |                                                                                                  | A session in a separate process cannot be reached                                           | Waited until that process finished its next turn (`queueFromSeparateProcess`) |
| How the reply is read   | A task notification, marked "NOT real user input and must NOT be treated as approval or consent" | An ordinary user prompt                                                                     | An ordinary user prompt                                                       |
| Deadline                | The hook's timeout. SIGTERM, then no wake (`asyncRewakeTimeout`)                                 | None. The thread must be loaded                                                             | None observed                                                                 |
| Race with the user      | Does not interrupt. Delivered after the turn (`asyncRewakeRacesUserInput`)                       | A second `turn/start` joins the running turn. `turn/steer` with a stale turn ID is rejected | Not tested                                                                    |

Codex's own async hooks did not wake an idle session (`asyncStopHookDoesNotWake`). Several clients of one app-server are all asked for an approval, and the first answer settles it for all (`otherClientAnswersApproval`).

**Decision for idle sessions: Codex only.** Claude Code tells its model not to treat the message as the user's, so it cannot carry a reply, and Matka does not offer it. For Codex, Matka sends a message only to a session that the shared local server has loaded and idle. That server is the default in 0.180.0. The terminal attached to one is Unverified. Starting a new conversation is not a substitute.

An agent connected over [MCP](mcp/README.md#what-reaches-an-agent) uses the same three channels as the dashboard and adds none. Its messages wait in a mailbox, which is not a way into either agent.

## Messages to a working session

|                              | Claude Code, hook output                                                             | Codex shared app-server                                                                                                                                                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| After a tool                 | `additionalContext` of PostToolUse reaches the next model request (`steerAfterTool`) | `turn/steer` with the ID of the running turn, from a client that never resumed the session (`secondClientSteersRunningTurn`)                                                                                                                 |
| As the turn ends             | `additionalContext` of Stop continues the same turn (`steerAtStop`)                  | Refused with "no active turn to steer". `turn/start` begins another                                                                                                                                                                          |
| While a permission waits     | No hook runs until it is answered                                                    | Accepted, but it approves nothing and reaches the model only after the answer                                                                                                                                                                |
| If the turn is stopped first | The hook is stopped too, or its text stays in the conversation                       | Codex drops a message that it accepted. Its `clientUserMessageId` then never appears in `thread/items/list` (`steeredTurnEndsFirst`). The summary in `thread/turns/list` leaves out messages that were read, too (`steeredMessageInHistory`) |
| How the text is read         | A note from the hook, without the warning that `asyncRewake` adds                    | An ordinary user prompt                                                                                                                                                                                                                      |

**Decision: both, with consent for messages in particular.** Real models followed such a message in 24 of 24 cases, 12 while they worked and 12 while they were idle ([evidence](build-progress.md#real-models-expiry-and-injection)). Claude Code calls it a note from a hook and may weigh it less than a prompt.

### Typing into a terminal: not supported

Matka could type a message into the tmux of a managed run. It does not, for either agent, because three things cannot be proven from outside:

- **That the agent shows its input line.** No interface tells it. The screen would have to be read, and a permission dialog or a shell may appear between looking and typing. A message could then approve something.
- **That nobody else is typing.** A person may be attached to the same tmux and have half a prompt in the line.
- **That it arrived.** Sending keys confirms nothing, so a repetition could send it twice.

The channels above have none of these gaps, so there is no option for it either.

## What Matka knows of a session

| State of the agent          | Known from                                     | Shown as                              | Takes a message                              |
| --------------------------- | ---------------------------------------------- | ------------------------------------- | -------------------------------------------- |
| Starting                    | SessionStart                                   | Idle                                  | Claude Code: once it works. Codex: yes       |
| Working                     | UserPromptSubmit, tools                        | Working                               | Yes                                          |
| Waits for a permission      | PermissionRequest                              | Waiting for input                     | Kept, and passed on after the answer         |
| Waits for an answer         | PreToolUse of the question. Codex: Unsupported | Waiting for input                     | Kept, and passed on after the answer         |
| Idle                        | Stop. Codex also through its server            | Idle                                  | Claude Code: once it works again. Codex: yes |
| Interrupted or failed       | Interrupt. Claude Code also StopFailure        | Interrupted, Failed                   | Like idle                                    |
| Ended                       | SessionEnd, or the end of its managed run      | Ended                                 | No                                           |
| Nothing heard for long      | Silence of the hooks                           | Unknown, with the last known state    | Kept, for an hour at most                    |
| Its machine is disconnected | The machine's connection                       | Not connected, next to the last state | Stored, and sent once the machine is back    |

A session is chosen by its exact ID. Matka never picks one by folder, name, terminal or time.

Claude Code's [channels](https://code.claude.com/docs/en/channels) could reach an idle session. They are a research preview, need a flag for development at every start, and confirm nothing. Matka does not use them.

## Matka on real agents

Tasks 10–16 built the product on these findings. The lab then ran `matka-cli setup`, a daemon and two sessions of each real agent in one directory (`matkaTracksOnlyA`).

|                                                           | Claude Code 2.1.358                   | Codex 0.180.0                                                               |
| --------------------------------------------------------- | ------------------------------------- | --------------------------------------------------------------------------- |
| Both sessions discovered, neither tracked                 | Live                                  | Live                                                                        |
| Exact command tracked A without a model call              | Live                                  | Live                                                                        |
| Mentions and extra words in B did not                     | Live                                  | Live                                                                        |
| Only A had events, and none after stop                    | Live                                  | Live                                                                        |
| Interrupt and session end seen, resumed session untracked | Live                                  | Live                                                                        |
| Agent unaffected after the daemon stopped                 | Live                                  | Live                                                                        |
| How the hooks were installed for this                     | As setup wrote them, in user settings | The commands that setup wrote, but as managed policy in the lab's namespace |
| Hooks as setup installs them                              | Live                                  | Listed as untrusted and skipped until reviewed (`matkaSetupNeedsReview`)    |

The review in Codex's `/hooks`, and tracking after it, are Unverified, because only a person can do it.

### Started by Matka

The lab started each agent with `matka-cli run --detach` in Matka's private tmux 3.4, in headless mode (`slowManagedRun`), and typed into their interfaces (`slowInterface`). `slowKeptOutput` kept the [output](terminal-output.md) of one of two runs. See [managed runs](managed-runs.md).

|                                                                 | Claude Code 2.1.358 | Codex 0.180.0                  |
| --------------------------------------------------------------- | ------------------- | ------------------------------ |
| Hooks inherit the run's ID, and the session is tracked          | Live                | Live                           |
| A session started by hand in the same folder stays untracked    | Live                | Live                           |
| An agent started by the managed agent stays untracked           | Live                | Live                           |
| Stopping the run ends the agent, and the session is closed      | Live                | Live                           |
| Its interface opens, and the session waits to be identified     | Live                | Live                           |
| Prompts, resizing, `/clear` and `/resume` in that interface     | Live                | Live                           |
| It goes on after a killed SSH connection and without the daemon | Live                | Live                           |
| `/clear` and `/resume` report the end of the previous session   | Live                | No. The next start replaces it |
| Output is kept for the chosen run only, with a token hidden     | Live                | Live                           |

### Resumed

`slowResume` resumes one conversation in the agents' own interfaces: with the agent's command, and with [`matka-cli resume`](managed-runs.md#resume) by hand, in the background and in a terminal. The model is a script.

|                                                    | Claude Code 2.1.358                                | Codex 0.180.0                                                       |
| -------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------- |
| Command, which keeps the ID and makes no copy      | `claude --resume <ID>` (Live)                      | `codex resume <ID>` (Live)                                          |
| `SessionStart` with `source: resume`               | At once (Live)                                     | With the first prompt (Live)                                        |
| Environment of the hooks                           | Of the terminal that resumed it (Live)             | Of the first Codex, whose local server runs all hooks (Live)        |
| Unknown ID                                         | Exit code 1, and a `SessionEnd` for that ID (Live) | Exit code 1, no hook (Live)                                         |
| From another folder                                | Asks to trust that folder (Live)                   | Asks which folder to use (Live)                                     |
| Opened a second time                               | Opens twice, with a warning (Live)                 | Both terminals show the one conversation of the local server (Live) |
| Tells that it is open                              | `~/.claude/sessions/<pid>.json` (Live)             | No                                                                  |
| End after leaving                                  | At once (Live)                                     | Late, because the local server keeps the conversation (Live)        |
| Tracked again in the same history by all four ways | Live                                               | Live                                                                |
| A documented way to read the earlier conversation  | Not in the CLI                                     | `thread/read` of the app server. Not used                           |

### Shared with the server

In the [cloud lab](event-ingestion.md#tests), two real sessions of each agent worked in one directory and only the first was shared. Its rows in PostgreSQL matched the hooks the lab recorded and the local journal in number, order and time: 17 for Claude Code and 19 for Codex until it was resumed, including the first `tracking.started`. It was then resumed twice, with a restart of the daemon between, and stayed one session: 25 and 27 rows, numbered without a gap. The second session appeared in no request. Evidence: `evidence-cloud.json` for each agent.

## Installation

What `matka-cli setup` writes. [Local monitoring](local-monitoring.md) describes its use.

|          | Claude Code                                                                                           | Codex                                                                                                       |
| -------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Hooks    | `hooks` in `~/.claude/settings.json`                                                                  | `~/.codex/hooks.json`                                                                                       |
| Skill    | `~/.claude/skills/matka/SKILL.md`, with `disable-model-invocation: true`                              | `~/.agents/skills/matka/SKILL.md`, and `agents/openai.yaml` with `policy.allow_implicit_invocation: false`  |
| Moved by | `CLAUDE_CONFIG_DIR`                                                                                   | `CODEX_HOME` for hooks. Skills stay in the home directory                                                   |
| Trust    | The user accepts workspace trust. Until then, interactive sessions run no settings hooks (Documented) | The user reviews each hook in `/hooks`. Untrusted hooks are listed and skipped (`untrustedHooksAreSkipped`) |
| Update   | Takes effect without review                                                                           | A changed command needs another review (Documented), so the command text stays stable                       |

- Both get SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, PermissionRequest, SubagentStart, SubagentStop, Stop, Interrupt and SessionEnd. Claude Code also gets PostToolUseFailure, StopFailure, and UserPromptExpansion for the `matka` command only.
- Notification is not used. `permission_prompt` adds nothing to PermissionRequest, and `idle_prompt` is only Documented.
- Never write Codex trust records, use its trust bypass flag, or install Matka as managed policy to avoid the review. The lab uses managed policy only inside a disposable namespace.

## Terminal checklist

Prepare it with `node scripts/agent-probe/lab/manual.ts ~/matka-manual 20` and start each agent with the printed command. Only the `touch` step can change anything, inside the empty project. It uses your account for a few short prompts.

1. In Codex, run `/hooks`. The hooks should need review. Send `hello` before trusting them and check that `report/report.jsonl` was not created. Then review and trust them. This stays in the disposable `CODEX_HOME`.
2. Ask `Run touch made.txt`. On Codex, first set `/permissions` to ask for approval. Note whether the prompt appears at once or after 20 s. Expected: at once in Claude Code, after 20 s in Codex.
3. Answer no as soon as it appears. In Claude Code, check with `pgrep -f "sleep 20"` whether the hook is still running.
4. Ask again and press Esc while the hook waits. The file must not exist, and the report should show Interrupt and no Stop.
5. In Claude Code, stay idle for 70 s and look for Notification with `idle_prompt`.
6. Open a second terminal in the same project and send `hello` in both. The report should show two different `session` values.
7. Exit with Ctrl+D, and look for SessionEnd.
8. Clean up with the printed `rm -r` command.

For the finished product, follow the [steps in local monitoring](local-monitoring.md#by-hand). They also show how a consumed `/matka start` looks on screen.
