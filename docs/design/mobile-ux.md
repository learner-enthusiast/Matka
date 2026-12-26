# Phone app decisions

For [apps/mobile](../../apps/mobile/README.md). The [design system](../design-system.md) and the [dashboard decisions](ux-decisions.md) still apply. This page has only what is different on a phone.

## Tasks

Someone takes out the phone because an agent may be waiting. So the app opens on what waits, not on a list of sessions.

| Task                       | Path                                                                     |
| -------------------------- | ------------------------------------------------------------------------ |
| Does anything wait for me? | Inbox, the first screen. The count is also in the tab                    |
| Answer it                  | Inbox → question → Deny, Approve… and Approve, or text and Send          |
| Know what became of it     | The question stays open and changes: saved, received, passed on, unclear |
| See what a session did     | Sessions → session → events, or from the question to its session         |
| Lost a machine             | Devices → Revoke → Revoke access                                         |
| Hand the phone on          | Account → Sign out. Without a connection: Clear data… → Clear this phone |

```
Inbox                   Live      ‹ Question              Live      ‹ Session               Live
2 questions are waiting           Wants to run a command            Claude Code 3804ff92
─────────────────────────         Claude Code 3804ff92              Status   Waiting for you
Wants to run a command              on workstation                  Machine  workstation
rm -r build                       8 minutes left                    ─────────────────────────
Claude Code 3804ff92              ┌─────────────────────┐           Wants to run a command
  on workstation                  │ rm -r build         │           rm -r build
8 minutes left                    └─────────────────────┘           ─────────────────────────
─────────────────────────         [  Deny  ] [ Approve… ]           Events
Idle sessions                                                       Wants to use a tool
…                                                                   3:40:02 PM, from PreToolUse
Inbox (2) Sessions Devices Account                                  …
```

## Decisions

1. **A question has a screen of its own.** In a list, a new question could push the buttons away under a thumb. On its own screen nothing above the buttons grows.
2. **The whole command comes before the buttons.** It is never cut or scrolled inside a box, so nobody approves something they could have overlooked.
3. **Approve takes two steps**, as on the dashboard. The second step names the machine.
4. **Nothing is assumed.** The screen changes only when the server confirms it. A failed answer says that it may not have been saved, and is not sent again by itself.
5. **Tabs are words without icons.** Four short words fit, and nobody has to learn a picture.
6. **"Live" is in every header.** Without a connection it says so, and what is shown is called outdated.
7. **Touch targets are at least 48 units high**, and text follows the size set on the phone. Rows wrap instead of cutting. Only the tab words stop growing at 130%, because four of them share one line.
8. **No gestures without a button.** Pulling down to refresh is only an addition, because everything refreshes by itself.
9. **The app says that it does not notify.** Otherwise someone would rely on it.

## References

The same sources at the same revisions as [for the dashboard](ux-decisions.md#references), and in addition:

| Source                                                                                                         | Revision                                   | License | Used for                                                     |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ------- | ------------------------------------------------------------ |
| [Vercel react-native-skills](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-native-skills) | `18e8440f8e9eebe072fe1617bf19af957e942a97` | MIT     | Virtual lists, stable rows, `Pressable`, text only in `Text` |

Read as text. Nothing was installed or run from them.

Not followed: Vercel's advice to use native tabs and a third-party list. JavaScript tabs let the app show words without icons, and React Native's own list is enough for pages of this size.
