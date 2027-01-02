# Subagents

An agent can start others for a part of its work. The page of a session shows those that the agent itself reported: who started whom, what became of them and which kinds of tools they used. They can only be watched. Messages and commands go to the session itself.

| Agent                             | Each one         | Who started it             | Their tools   | Start and end |
| --------------------------------- | ---------------- | -------------------------- | ------------- | ------------- |
| Claude Code                       | Yes              | Yes, also below each other | Kinds, counts | Yes           |
| Codex                             | Yes              | Not reported               | Kinds, counts | Yes           |
| Copilot CLI                       | Only direct ones | The session                | No            | Yes           |
| Grok, Cursor, Antigravity, Gemini | No               | No                         | No            | No            |

Tested on Linux x64 with real programs and a scripted model: Claude Code [2.1.358](../scripts/agent-probe/fixtures/claude/evidence-subagents.json), Codex [0.180.0](../scripts/agent-probe/fixtures/codex/evidence-subagents.json) and Copilot CLI [1.0.114](../scripts/agent-probe/fixtures/copilot/evidence-subagents.json). The lab passed what the hooks said through Matka's own code.

After an update of Matka, Copilot CLI needs `matka-cli setup` again, because Matka uses one more of its hooks.

## What is shown

- **Working** only between a reported start and end, while the session is open. If the session ended first, it says that the end was not reported.
- **The one that started it** only when the agent said so. In Claude Code that is the answer of its Agent tool, which names the new subagent. If nothing proves it, the subagent stands under "Not known who started these". Order, times and names are never used to guess.
- **A subagent is never a session of its own** in the list of sessions.
- Up to 200 for a session, from its latest 5,000 events about them. The page says if there were more.

### Helpers

Claude Code reports the end of helpers that it uses itself, for example for `/btw` or to suggest a prompt. They have no kind and no start. The page counts them below the list and does not call them subagents.

## What is sent

For sessions that you [share](event-ingestion.md): the ID that the agent gave the subagent, its kind and the ID of the one that started it. A kind that is not one of the agent's own is sent only as "custom", because you may have chosen its name. What a subagent was asked and what it answered is not collected.

## Not possible

- **Writing to a subagent, stopping it or answering for it alone.** No agent has a documented and tested way for that from outside. Its permission requests appear with the session.
- **Its conversation or result.** That would need a consent of its own, like [terminal output](terminal-output.md).
- **Subagents of subagents in Copilot CLI.** It reports them under a session that Matka does not know, so they are left out.
- **Subagents of subagents in Codex.** With its default settings Codex 0.180.0 refused to start them, and with `max_depth = 3` none was seen either.

## How it works

The adapters take the IDs out of the hooks. `packages/core/src/tracking/subagents.ts` builds the list from stored events, without a table of its own. An event counts once, however often it arrives. A subagent cannot have two parents, itself as parent or a circle of parents.

Older servers refuse the new fields, so the daemon sends them only if the server said that it takes them. Update the server before the command line, and restart the daemon after an update. Events that an older version sent have no IDs. The page counts what it cannot place.
