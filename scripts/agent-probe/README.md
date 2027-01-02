# Agent probe

Development-only tools that establish what the hooks of Claude Code, Codex and the other agents really do. Nothing here is part of the shipped CLI. Results are in [agent capabilities](../../docs/agent-capabilities.md).

| Path                         | What it is                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------- |
| `src/`                       | The probe, a neutral hook that writes a report without any payload content      |
| `lab/`                       | Experiments that run the installed agent binaries                               |
| `fixtures/*/events.json`     | Sanitized payloads captured from those binaries, used by the unit tests         |
| `fixtures/*/evidence*.json`  | Results of the latest recorded lab run                                          |
| `fixtures/capabilities.json` | What is known about each agent, and how. Its schema is in `src/capabilities.ts` |
| `test/`                      | Tests of the probe alone. They start no agent and prove nothing about agents    |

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

The agents that Matka can only follow run in their own interfaces, in a terminal that the lab types into:

```sh
node lab/launch.ts copilot        # payloads, tracking, managed, switching, uninstall, resume. Also gemini
node lab/launch.ts grok --sign-in grok=FILE      # also cursor and agy. A real model, with a few tiny prompts
node lab/launch.ts mixed          # all of them at once with one daemon
LAB_MANY=60,4,101 node lab/launch.ts copilot slowMany --shards 1      # also gemini. Minutes, agents at a time, seed
```

Cursor CLI and Grok Build cannot use a scripted model. They need network and the sign-in in FILE, which is copied into the empty home and deleted with it. This uses that account.

Antigravity CLI keeps its sign-in in the keyring of the computer. FILE is `~/.gemini/antigravity-cli/cache/onboarding.json`, which only says that its owner has completed the first page. Complete that page yourself: the lab never does. `LAB_BUS` is a socket that leads to the keyring and to nothing else:

```sh
xdg-dbus-proxy "$DBUS_SESSION_BUS_ADDRESS" /path/lab.bus --filter --talk=org.freedesktop.secrets &
LAB_BUS=/path/lab.bus node lab/launch.ts agy --sign-in agy=FILE
```

Three experiments belong to [remote agents](../../docs/remote-launch.md):

- `slowCloudRemote` starts, resumes and stops one agent over a real server and database. `node apps/server/test/live/remote-lab.ts <agent>` starts it, with `MATKA_TEST_DATABASE_URL` set and `--record` to keep the evidence. `--models ONE,OTHER --short` tries only a start with one model and the change to another, and `--efforts ONE,OTHER` does the same for the effort. Give each agent some room: on a full computer the lab runs out of time.
- `slowNativeCommands` runs `/compact` and `/review` in an open Codex session, through Matka's own client.
- `childLineage` (Claude Code, Codex, Copilot CLI) starts subagents, also below each other, and passes what the hooks say through the shipped adapter. `slowSideQuestion` types `/btw` into Claude Code.

`slowMany` starts as many real processes as fit, each with one prompt, some of them with `matka-cli run` and some by hand or resumed. It compares what the lab's own hooks heard with what Matka kept.

What installed agents say and send without a sign-in or a model:

```sh
node lab/inventory.ts            # --record replaces fixtures/newcomers.json
```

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
