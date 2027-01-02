Matka works with seven coding agents. How much you can do from elsewhere depends on what each one offers.

| Agent           | Name in commands | Follow | Start and resume from elsewhere | Answer from elsewhere    |
| --------------- | ---------------- | ------ | ------------------------------- | ------------------------ |
| Claude Code     | `claude`         | Yes    | Yes                             | Yes                      |
| Codex           | `codex`          | Yes    | Yes                             | Permissions and messages |
| Grok Build      | `grok`           | Yes    | Yes                             | If Matka starts it       |
| Cursor CLI      | `cursor`         | Yes    | Yes                             | If Matka starts it       |
| Copilot CLI     | `copilot`        | Yes    | Yes                             | If Matka starts it       |
| Antigravity CLI | `agy`            | Yes    | Yes                             | If Matka starts it       |
| Gemini CLI      | `gemini`         | Yes    | Yes                             | If Matka starts it       |

The last five ask only the program that started them. So [Matka has to start them](/docs/answer) if you want to approve, deny, answer and send messages from elsewhere. In any other session of theirs, Matka shows that the agent waits for you.

## Good to know

- **Codex** skips Matka's hooks until you trust them in `/hooks`. It asks questions of its own only in plan mode.
- **Cursor CLI** shows that it waits for you only for shell commands.
- **Copilot CLI and Antigravity CLI** appear after their first prompt.
- **Claude Code, Grok Build, Cursor CLI, Antigravity CLI and Gemini CLI** run hooks once you trust the folder.

`matka-cli doctor` shows which agents you have, whether their version was tested, and what each one does not tell Matka.

Everything was tested on Linux. [Agent capabilities](https://github.com/learner-enthusiast/Matka/blob/main/docs/agent-capabilities.md) has the versions and the evidence.
