# Security review

Of remote answers, on 2026-12-25. No known critical or high finding is open. This was a review by the implementer, not an independent one.

## Checked

| Risk                                   | What prevents it                                                                                    | Evidence                                                     |
| -------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Reading or answering for someone else  | Every query is limited to the owner. Foreign and unknown IDs look the same                          | `api` family, J22                                            |
| A foreign or stolen machine credential | Bound to its device. Checked for every request, frame and delivery                                  | J23, J35, J36                                                |
| Mixing up credentials                  | Machine and person tokens are accepted only by their own endpoints                                  | Contract snapshots, J23                                      |
| Answer to the wrong session or run     | The answer names question and run. Both are compared on the server, in the daemon and before output | `state` and `delivery` families, planted defects, J10 to J15 |
| Two different answers                  | First one wins in a transaction                                                                     | `api` family, J18                                            |
| Applying an answer twice               | Start of delivery is on disk first. An unclear one is not repeated                                  | `storage` and `delivery` families                            |
| Approving something unseen             | Approve is missing when the text was cut or is unknown. Invisible characters are shown              | `protocol` family                                            |
| An agent approves itself               | `remote` refuses to run inside an agent's shell, and needs `--yes`                                  | `apps/cli/test/remote.test.ts`                               |
| Secrets in stored commands             | Recognized patterns are hidden on the machine                                                       | `protocol` family, J24                                       |
| Script in the page                     | Text is only ever rendered as text                                                                  | `web` family with hostile text                               |
| Tokens in addresses or logs            | Header only. Logs are searched after each run                                                       | J40, `api` family                                            |
| Another site opens the connection      | Requests with a foreign origin are refused                                                          | J23, contract snapshots                                      |
| Flooding                               | Limits per address, machine, connection and frame                                                   | Contract test, `delivery` family                             |
| A planted Codex socket                 | Target and directory must belong to the user, and others cannot write                               | `apps/cli/test/codex-thread.test.ts`                         |

## Accepted, and worth knowing

| Finding                                                                                | Severity | Why, and what would help                                                                             |
| -------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------- |
| Whoever takes over the Matka account can approve commands in opted-in sessions         | Inherent | It is the feature. The terms say so. A second factor in Clerk helps                                  |
| Not every secret in a command is recognized                                            | Medium   | Patterns cannot be complete. The terms say so before consent                                         |
| Questions and answers are stored without encryption of their own or automatic deletion | Medium   | Decide on a retention period before real use                                                         |
| Any program of the same user can talk to the daemon and to Codex                       | Low      | It could also change the agent's files. It cannot be prevented at this level                         |
| The check whether an agent runs `matka remote` looks at environment variables          | Low      | A determined program can remove them. It is a guard against mistakes and suggestions, not a boundary |
| People behind one address share the limit of 300 page requests a minute                | Low      | One can slow the others down. The agent's own prompt still works. A limit per account would help     |
| Limits and signals live in one process                                                 | Low      | Several servers need a shared store first                                                            |
