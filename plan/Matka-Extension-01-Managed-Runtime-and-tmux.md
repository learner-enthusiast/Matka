# Phase 01 — Managed runtime, tmux and CLI (E01–E04)

Read Matka-Extension-00-Architecture-and-Roadmap.md and the current repository instructions before touching code. This phase deliberately does not change backend transport or enable terminal input injection. Keep the existing connection implementation during E01–E04; establish lifecycle ownership so Phase 03 can maintain one authenticated bidirectional WSS from daemon startup to shutdown even with zero sessions. Retain local hooks as structured event collectors and private tmux for consented terminal output (Option A). No new daemon HTTP event uploader.

## E01 — Baseline audit and runtime ownership

- Map existing CLI entry points, registry, command handlers, daemon lock/Unix socket, setup/track/untrack, hooks, device credentials, local state and actual platform support. Record baseline tests and current versions. Inspect existing native-agent adapters and capability matrix.
- Define runtime ownership explicitly: foreground-owned, detached-managed, existing daemon reused, unavailable, starting, stopping, failed. Separate CLI view lifetime from daemon lifetime.
- Enforce exactly one daemon per OS user and configured Matka device/profile. Use atomic existing singleton mechanisms; make simultaneous launch commands safe. Validate socket peer/permissions where platform supports it; keep credentials/private runtime paths accessible only to owner. Use authenticated or owner-isolated IPC; reject stale sockets safely, not based on PID alone.
- Foreground Matka can start a foreground-owned daemon; closing the owner view shuts it down gracefully only if still foreground-owned and not required by detached runs. An already detached daemon must survive any UI closing.
- If a foreground daemon exists and a managed run/--detach is requested, implement safe handover only if local state can be flushed and waiters preserved. Otherwise refuse promotion while active and provide explicit instructions to detach/restart when safe; do not spawn a second daemon or silently lose a pending intervention. Record source of the conflict.
- Retain the current hook-only workflow and user-level opt-in. Do not couple it to tmux availability. Daemon lifetime, not active agent count or attached Ink views, owns the eventual persistent socket. Foreground/detached promotion must not create duplicate active device connections or leak credentials.

## E02 — Private tmux runtime

Create a small typed process adapter (actual package placement follows repo). Use child process argument arrays, no shell interpolation of user input. tmux's own command parsing matters: verify version behavior and avoid building user-controlled shell strings. Use an owned executable/launcher with validated arguments if needed.

- Use a private Matka tmux server/socket under a permission-restricted runtime directory, distinct from the user's default server. Ensure owned config is minimal, no inherited untrusted tmux config, no global config changes, no default server kill, no unrelated panes. Resolve absolute paths securely and avoid symlink traversal.
- One background daemon process per paired local profile, hosted in its own Matka-managed session. Separate tmux sessions/panes for agent runs. Do not launch a dummy shell that accidentally accepts remote prompt text after the agent exits.
- Track a stable managed run ID/generation, actual tmux session/pane IDs, native session identity when observed through verified hooks, lifecycle and owning device. Persist verified metadata locally. Use immutable IDs, never name/path alone.
- Ensure attach/detach behavior works in real TTY, over SSH and from another terminal. Handle nested tmux deliberately, non-TTY direct commands, no phantom background launches, terminal resize, exit codes, Ctrl+C, daemon crash, agent crash, stale metadata and concurrent launches. Standard tmux detach key behavior should be documented; do not overload existing CLI /exit.
- Launch explicit agent executable through supported adapter for claude/codex and validated argv/cwd. Do not bypass native permissions, approvals or sandbox. Isolate any Matka-owned configuration that is needed; preserve user login/config access only through documented provider-supported mechanisms. Never modify actual global provider configurations in tests.
- Before launch establish a capture-ready managed run boundary, but only enable raw capture in Phase 02. Auto-activation uses trusted run metadata and verified native session identity handshake. If identity is not verified, show connecting/unsupported and fail closed; do not track a sibling in same cwd.
- Reconcile existing live Matka-owned tmux runs at daemon restart. Never resurrect an exited agent without an explicit user request. Detached survives terminal/SSH disappearance, not reboot. Cleanup only owned run resources after exit and retention decisions.

## E03 — Shared typed command registry

Implement or extend direct and interactive equivalents where appropriate (do not duplicate handlers). Proposed:

- matka, matka --detach
- matka run claude [--detach] [supported agent args]
- matka run codex [--detach] [supported agent args]
- matka attach SESSION_ID
- matka sessions; matka status; matka daemon status; matka daemon stop
- matka stop SESSION_ID
- optional /detach, /sessions, /run, /attach if compatible with Ink and real terminal ownership.

Provide machine activity in Ink from current daemon events: session discovered, activation, agent, status, hook name, safe sequence/timestamp, upload backlog and errors. Do not claim terminal streaming until E05–E08. Bound visible buffers and preserve scrollback. If attaching a native TUI from Ink, release and restore terminal state correctly. Test direct/interactive parity, non-TTY, completion, interrupts, narrow terminal and monochrome.

Stopping an agent is scoped and explicit; daemon stop does not implicitly kill agents. If daemon stop disables ongoing delivery, show that fact. Do not kill user's unrelated tmux sessions. Keep current /login /logout /status authorization semantics.

## E04 — npm and platform distribution

Goal: managed mode works without requiring users to manually install tmux where a compatible Matka-distributed binary is supported.

- Detect and version-check an existing trusted tmux binary before using a bundled one. Resolve PATH to absolute executable; reject unsupported versions with explainable errors.
- If absent, use platform-specific vetted binary package/artifact (optional dependencies or explicit managed runtime installation), pinned version, hash/integrity verification and provenance with license notices, dependencies, architecture and libc compatibility. Prefer per-user installation/cache; atomic install with safe permissions. No sudo, remote shell scripts, silent apt/brew install, global config mutations or downloading unverified executables. If distribution is not ready, provide documented install instructions and label managed mode unavailable rather than faking support.
- Check current tmux license and third-party dependencies; preserve required notices. Document Linux distributions and libc, macOS architectures and runtime library compatibility. Native Windows must not be advertised as supported unless proven; WSL is a separate environment. Hook-only mode remains usable wherever existing adapter supports it without tmux.
- Keep the base npm package lightweight; use platform-specific optional artifacts rather than every binary in every install. Verify package availability/name before publishing claims; do not publish.
- Test npm pack, clean local install in temporary prefix, existing tmux reuse, missing binary path, corrupted artifact rejection, incompatible host, upgrade/version pin and offline failure. No dependency fetch without approved environment/network.

## Phase gate

Tests: unit and process integration for singleton race, identity, exact run targeting, lifecycle, terminal attach/detach and cleanup, temporary tmux with unrelated session surviving, npm packaging. Run actual local tmux if installed; actual Claude/Codex smoke only with permission and available credentials; separate fixtures from real journeys. Record precise versions, commands and results. Run existing repo lint/typecheck/build/test and regressions. Update master and progress log. Stop after E04. No transport changes, raw log upload or remote prompt injection.
