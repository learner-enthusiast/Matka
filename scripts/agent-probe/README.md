# Agent probe

Development-only tools that establish what Claude Code and Codex hooks really do. Nothing here is part of the shipped CLI. Results are in [agent capabilities](../../docs/agent-capabilities.md).

| Path                        | What it is                                                                   |
| --------------------------- | ---------------------------------------------------------------------------- |
| `src/`                      | The probe, a neutral hook that writes a report without any payload content   |
| `lab/`                      | Experiments that run the installed agent binaries                            |
| `fixtures/*/events.json`    | Sanitized payloads captured from those binaries, used by the unit tests      |
| `fixtures/*/evidence*.json` | Results of the latest recorded lab run                                       |
| `test/`                     | Tests of the probe alone. They start no agent and prove nothing about agents |

## The probe

```sh
node src/main.ts --init DIR
node src/main.ts --agent claude_code --event Stop --report DIR < payload.json
```

It reads at most 1 MiB for at most 1 second, never writes to stdout or stderr, and always exits 0. Both agents define that as "no decision". `DIR/report.jsonl` holds the time, event, field names and types, a few enumerated values, and keyed hashes of the session, turn and subagent IDs. The key is random for each directory, so hashes cannot be compared between tests.

## The lab

Linux only. Needs `bwrap`, and `claude` or `codex` on the PATH.

```sh
pnpm --filter @matka/agent-probe lab claude            # all but the slow and direct ones
pnpm --filter @matka/agent-probe lab codex lifecycle   # one by name
pnpm --filter @matka/agent-probe lab claude --direct   # the agents' own sandboxes
pnpm --filter @matka/agent-probe lab claude slowScheduledPrompt slowScheduledPromptInvocableSkill
```

`slowCloudSharesOnlyA` needs a server and is started by the [cloud lab](../../docs/event-ingestion.md#tests), not directly.

Results go to the ignored `lab/.out`. Add `--record` to replace the committed evidence.

The agents are unmodified and are driven through their documented headless protocols. A scripted local HTTP server plays the model, so a run needs no account and costs nothing. Each run gets a namespace with no network, a private `/etc`, an empty home and an empty environment, and is deleted afterwards. Your settings, credentials and history are not visible inside.

`--direct` runs without the namespace, because the agents' sandboxes cannot start inside another one. It still uses a temporary home and a clean environment.

`lab/world.ts` is one logical machine for the [dashboard lab](../gate/README.md), which starts it. It types into the agents like a person, but never answers for the dashboard.

Codex runs only hooks that a person has reviewed, or that come from managed policy. The lab uses managed policy, in the namespace's private `/etc/codex/requirements.toml`. It never writes trust records or uses the trust bypass flag.

## Checks a person must do

The lab does not type into the agents' terminal interfaces, so anything that exists only there needs a person. This prepares a disposable directory and prints the commands. The second argument makes PermissionRequest wait that many seconds before it gives no decision.

```sh
node lab/manual.ts ~/matka-manual 20
```

Use a directory outside `/tmp`, which Codex warns about. Claude Code uses your normal account and settings, with the probe added for that one session. It will ask you to trust the empty project. Codex uses an empty `CODEX_HOME`, so it will ask you to sign in there. Clean up with the printed `rm -r` command, which also removes that sign-in. Claude Code keeps its usual transcript and trust entry for the project.

Then follow the [terminal checklist](../../docs/agent-capabilities.md#terminal-checklist).
