import type { AgentKind } from "@matka/protocol";
import { expect, test } from "vitest";
import {
  daemonProcess,
  hook,
  matka,
  payload,
  temporaryHome,
} from "./helpers.ts";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";

/**
 * The whole local product with the built CLI, a real daemon process and
 * captured payloads. It proves Matka's side only. Real agents are covered by
 * the lab in scripts/agent-probe.
 */
test.each(["claude_code", "codex"] as const)(
  "%s: two sessions in one directory, only A is tracked",
  async (agent: AgentKind) => {
    const home = temporaryHome();
    const daemon = await daemonProcess(home);
    const cli = async (...args: string[]) => matka(home, args).done;
    const send = (event: string, session: string, changes = {}) =>
      hook(home, agent, event, payload(agent, event, session, changes));
    const neutral = { code: 0, stdout: "", stderr: "" };

    for (const session of [A, B])
      expect(await send("SessionStart", session)).toEqual(neutral);
    const discovered = (await cli("sessions")).stdout;
    expect(discovered.match(/not tracked/gu)).toHaveLength(2);
    // Both have the same folder, which is not shown unless asked for.
    expect(discovered).not.toContain("project");

    const [event, start, stop] =
      agent === "codex"
        ? ([
            "UserPromptSubmit",
            { prompt: "$matka start" },
            "$matka stop",
          ] as const)
        : ([
            "UserPromptExpansion",
            { command_args: "start", command_source: "userSettings" },
            "",
          ] as const);
    if (agent === "claude_code")
      await send("UserPromptSubmit", A, { prompt: "/matka start" });
    const activated = await send(event, A, start);
    expect(activated).toMatchObject({ code: 0, stderr: "" });
    expect(JSON.parse(activated.stdout)).toMatchObject({
      decision: "block",
      reason: expect.stringContaining("now tracking") as string,
    });

    const secret = "SECRET";
    const events = ["PreToolUse", "PermissionRequest", "PostToolUse", "Stop"];
    for (const name of events)
      await Promise.all(
        [A, B].map(async (session) =>
          expect(
            await send(name, session, {
              tool_input: { command: secret },
              // Distinguishes B's events should they ever reach A's history.
              ...(session === B && name !== "Stop"
                ? { tool_name: "OnlyB" }
                : {}),
            }),
          ).toEqual(neutral),
        ),
      );
    const history = (await cli("events", A)).stdout;
    expect(history.match(/ {2}\S+(?: \S+)?$/gmu)?.map((x) => x.trim())).toEqual(
      [
        "tool.started Bash",
        "permission.requested Bash",
        "tool.finished Bash",
        "turn.completed",
      ],
    );
    expect(history).not.toMatch(/SECRET|OnlyB|\//u);
    expect(await cli("events", B)).toMatchObject({
      code: 1,
      stderr: "That session is not tracked.\n",
    });
    const listed = (await cli("sessions")).stdout.split("\n");
    expect(listed.find((line) => line.includes("0000000a"))).toContain(
      "idle  tracked, 4 events",
    );
    expect(listed.find((line) => line.includes("0000000b"))).toContain(
      "idle  not tracked",
    );
    expect((await cli("status")).stdout).toMatch(
      /Not paired[\s\S]*Daemon: running, 2 open sessions seen, 1 tracked/u,
    );

    if (agent === "codex") await send(event, A, { prompt: stop });
    else
      await send(event, A, {
        command_args: "stop",
        command_source: "userSettings",
      });
    for (const name of events) await send(name, A);
    expect(await cli("events", A)).toMatchObject({ code: 1, stdout: "" });
    expect((await cli("sessions")).stdout).not.toMatch(/ tracked, /u);
    // Tracking again shows that nothing was collected in between.
    await cli("track", A);
    expect((await cli("events", A)).stdout).toBe("No events yet.\n");

    daemon.child.kill("SIGINT");
    expect((await daemon.done).code).toBe(0);
    for (const name of events) expect(await send(name, A)).toEqual(neutral);
    expect((await cli("status")).stdout).toContain("Daemon: not running");
  },
  30_000,
);
