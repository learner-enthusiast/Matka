Start an agent on your own computer from the browser or your phone, go on with an earlier conversation, and stop it again.

The agent runs on your machine, as you, and only while that machine is awake. Nothing runs in a cloud.

## Allow it on the machine

Name the folders where agents may be started. Run this in your own terminal. Matka refuses it inside an agent's shell.

```sh
matka-cli launch allow --folder ~/code/app
matka-cli launch allow --folder ~/code/app --yes
```

| Option       | Also allows                                          |
| ------------ | ---------------------------------------------------- |
| `--answers`  | [Answers](/docs/answer) and messages to these agents |
| `--sessions` | A list of your earlier sessions in these folders     |
| `--max 8`    | Up to 8 at a time, instead of 4                      |

Only these folders can be used, and their paths stay on your machine. Sessions that start this way are tracked and shared, because you could not see them otherwise.

`matka-cli launch status` shows what is allowed, and `matka-cli launch forbid` ends it. Agents that already run go on.

## Start one

Open [Start an agent](/sessions/new) and choose the machine, the folder and the agent. You can give it a first message, a model and an effort, which is how hard the model thinks. Codex, Copilot CLI and Antigravity CLI need a first message.

With `--answers`, Grok Build, Cursor CLI, Copilot CLI, Antigravity CLI and Gemini CLI run without their own screen: Matka shows their messages and questions in the terminal and on your dashboard instead. Claude Code and Codex keep their own screen. [Answer from elsewhere](/docs/answer) has the details.

If the machine is not connected, the request is refused at once. Nothing starts later by surprise.

## Change the model

Use `/model` and `/effort` on the session's page, for any agent that was started from elsewhere. Matka stops the agent and opens the same conversation again with your choice, so what it does at that moment is cut off.

Grok Build and Cursor CLI keep the choice as their usual setting. The page says so first.

## Limits

- You can stop only what was started from elsewhere.
- An agent may ask something on the machine first, for example whether it may trust the folder. Matka never answers that. `matka-cli attach` opens it in a terminal.
