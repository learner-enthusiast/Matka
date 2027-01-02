Nothing leaves your machine until you choose it, for one session at a time. This page is also the privacy policy of the website, the command line and the phone app.

## What each choice sends

| Your choice                   | What your account gets                                                                   |
| ----------------------------- | ---------------------------------------------------------------------------------------- |
| `matka-cli login`             | Your machine's name, system and Matka version                                            |
| `matka-cli share`             | The agent, session ID, times, kinds of events, and tool groups such as "shell" or "edit" |
| `matka-cli remote`            | Also what the agent asks, with the command, file names or address, and your answers      |
| `matka-cli launch allow`      | Also the names of the folders you allow, your agents and their models                    |
| `matka-cli logs <run> upload` | Also what that agent prints                                                              |

With `matka-cli share` alone, these are never sent: prompts, answers, transcripts, commands, output, file names, paths and project names.

> Matka hides text that looks like a password or key in questions and output, but it cannot recognize every secret.

## What is kept, and where

- **Account.** [Clerk](https://clerk.com/legal/privacy) handles sign-in and keeps your email address and sign-in details.
- **Sessions.** Events, questions, answers and uploaded output are stored in a PostgreSQL database hosted by [Neon](https://neon.com/privacy-policy). They are encrypted on the way, but not separately inside the database. They are not deleted automatically yet.
- **Connection.** The website and API are reached through [Cloudflare](https://www.cloudflare.com/privacypolicy/).
- **Your machine.** Settings, waiting events and kept output are in `~/.matka`, which only you can read.
- **Your phone.** Sign-in tokens are in its encrypted storage. Sessions and questions are only in memory.

There are no ads and no analytics, and nothing is sold. Only the services above process data, to run Matka.

## Stop and delete

- `matka-cli unshare`, `matka-cli unremote` and `matka-cli logs <run> unupload` stop sending at once.
- `matka-cli logout`, or revoking the machine under [Devices](/devices), ends its access.
- What your account already has stays until it is deleted. To have your account and its data deleted, [open an issue](https://github.com/learner-enthusiast/Matka/issues). Issues are public, so leave out your email address and anything private.

## Run it yourself

With [your own server](/docs/self-hosting), sessions go to your database and not to ours.
