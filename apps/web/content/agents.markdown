Matka works with seven coding agents. How much you can do from elsewhere depends on what each one offers.

| Agent           | Name in commands | Follow | Start and resume from elsewhere | Answer from elsewhere    |
| --------------- | ---------------- | ------ | ------------------------------- | ------------------------ |
| Claude Code     | `claude`         | Yes    | Yes                             | Yes                      |
| Codex           | `codex`          | Yes    | Yes                             | Permissions and messages |
| Grok Build      | `grok`           | Yes    | Yes                             | No                       |
| Cursor CLI      | `cursor`         | Yes    | Yes                             | No                       |
| Copilot CLI     | `copilot`        | Yes    | Yes                             | No                       |
| Antigravity CLI | `agy`            | Yes    | Yes                             | No                       |
| Gemini CLI      | `gemini`         | Yes    | Yes                             | No                       |

For the last five, no way was found to answer exactly the question on the screen. Matka says so instead of guessing, and shows that the agent waits for you.

## Good to know

- **Codex** skips Matka's hooks until you trust them in `/hooks`. Its own questions can only be answered in its terminal.
- **Cursor CLI** shows that it waits for you only for shell commands.
- **Copilot CLI and Antigravity CLI** appear after their first prompt.
- **Claude Code, Grok Build, Cursor CLI, Antigravity CLI and Gemini CLI** run hooks once you trust the folder.

`matka-cli doctor` shows which agents you have, whether their version was tested, and what each one does not tell Matka.

Everything was tested on Linux. [Agent capabilities](https://github.com/learner-enthusiast/Matka/blob/main/docs/agent-capabilities.md) has the versions and the evidence.
