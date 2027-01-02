# Matka for phones

See shared agent sessions and answer them from a phone. It is an Expo app for Android and iOS that uses the same API and the same Clerk account as the [web dashboard](../../docs/remote-answers.md).

## Run it

You need the server and Clerk set up as in [authentication](../../docs/device-authentication.md#set-up-clerk).

1. In the root `.env`, set `MATKA_NATIVE_CLIENTS=true` and restart the server. It refuses the app's sign-in until then. [Why this is a choice](../../docs/device-authentication.md#phone-app).
2. Copy `.env.example` to `.env.local` in this directory and set `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` to the key that the web app uses. Never put a secret key there, because everything in that file can be read in the finished app.
3. In your Clerk application, open **Native applications** and turn on the native API.
4. Make the server reachable from the phone, as below, then run `pnpm dev:mobile` in the repository root and open the QR code in [Expo Go](https://expo.dev/go) for SDK 58.

| Phone                              | How it reaches the server                                                                    |
| ---------------------------------- | -------------------------------------------------------------------------------------------- |
| Android, by USB or in the emulator | Run `adb reverse tcp:4000 tcp:4000`. `127.0.0.1:4000` on the phone is then your computer     |
| iOS simulator                      | It shares the computer's `127.0.0.1`, so the default works                                   |
| Any phone without a cable          | Put HTTPS in front of the server and set `EXPO_PUBLIC_MATKA_API_URL` to that `https` address |

`localhost` on a phone is the phone itself. The app refuses plain HTTP to any other address, also in your own network, because the sign-in token could be read on the way.

## What it does

| Screen           | Purpose                                                                                                                |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Inbox            | Questions that block an agent, oldest first. Below them, idle sessions with an offer                                   |
| Question         | Everything the agent asks, where the answer goes, and what became of it                                                |
| Sessions         | All shared sessions, with filters for state, agent and machine                                                         |
| Session          | Machine, agent, state, open and earlier questions, and every event since sharing started                               |
| Devices          | Paired machines, and revoking them                                                                                     |
| Dashboard        | What agents did and how you answered, in graphs, for a day, a week or a month. An example if there is nothing to count |
| Connected agents | Agents that use Matka through MCP, what each may do, and a way to revoke it. Opened from Account                       |
| Account          | Signing out, clearing the phone, and connection details without anything confidential                                  |

Not in the app: creating an account, signing in through Google or GitHub (use the emailed code for that account's address), pairing a machine, and the Activity page. A session does show its earlier questions. **It does not notify you in the background.** Questions appear while the app is open.

## How it behaves

- It asks for your finger, face or PIN when it starts and after a minute in the background, if the phone has a screen lock. Account turns this off. It guards the screens of this app only, and the phone's list of recent apps may still show the last one.
- Clerk's tokens are in the phone's encrypted store. Sessions, questions and unsent answers are only in memory.
- One connection is open while the app is on screen, and none in the background. Coming back reads everything again.
- An answer that could not be sent is never kept for later, since it could be wrong by then.
- A person's data hangs on their account ID. Signing out or switching drops the connection, all content and every draft.
- "Clear this phone" also works without a connection. It removes the tokens and restarts the app.

## Code

`src/app` holds only routes, `src/screens` the screens, `src/ui` the shared parts and `src/lib` everything without a look. Reading, live updates and wording come from `@matka/client`, which the web app uses too. [Design decisions](../../docs/design/mobile-ux.md) has the reasons.

## Check it

| Command                                                                  | What it covers                                                        |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| `pnpm --filter @matka/mobile test`                                       | Screens and logic with a scripted server and scripted Clerk           |
| `pnpm --filter @matka/mobile compat`                                     | Versions that belong to this Expo SDK                                 |
| `pnpm --filter @matka/mobile build`                                      | JavaScript for Android and iOS                                        |
| `node lab/phone-app.ts FILE.apk`, then `lab/mobile.ts` in `scripts/gate` | A release build on an emulator, with real agents, daemons and sign-in |

The last one is described in [mobile evidence](../../docs/testing/mobile-evidence.md). It needs about 10 GB of free memory: build the app **before** you start the emulator.
