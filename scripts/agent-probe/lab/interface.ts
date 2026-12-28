import { execFileSync, spawn, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { userInfo } from "node:os";
import { join, resolve } from "node:path";
import { REAL, sleep, until, type Bench, type Json } from "./bench.ts";
import type { Matka } from "./matka.ts";

/** The person's own terminal, played by a tmux that Matka knows nothing of. */
export class Terminal {
  private readonly socket: string;
  private readonly matka: Matka;
  private readonly cwd: string;
  constructor(matka: Matka, cwd: string, name = "person") {
    this.matka = matka;
    this.cwd = cwd;
    this.socket = `/tmp/${name}-${String(Math.random()).slice(2)}`;
  }
  tmux(...args: string[]) {
    return spawnSync("tmux", ["-f", "/dev/null", "-S", this.socket, ...args], {
      env: { ...this.matka.env, TERM: "xterm-256color" },
      cwd: this.cwd,
      encoding: "utf8",
    }).stdout;
  }
  open(command = "sh") {
    this.tmux("new-session", "-d", "-x", "100", "-y", "40", command);
  }
  screen = () => this.tmux("capture-pane", "-p").trimEnd();
  key = (...names: string[]) => this.tmux("send-keys", ...names);
  type = (text: string) => this.tmux("send-keys", "-l", text);
  /** As when a window is closed or an SSH connection is lost. */
  vanish = () => this.tmux("kill-server");
  async shows(text: string | RegExp, timeoutMs = REAL ? 60_000 : 20_000) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const screen = this.screen();
      if (typeof text === "string" ? screen.includes(text) : text.test(screen))
        return screen;
      if (Date.now() > deadline)
        throw new Error(`Not shown: ${String(text)}\n${screen}`);
      await sleep(50);
    }
  }
}

/** A real SSH server and login, on the namespace's own loopback only. */
export async function startSsh(directory: string) {
  mkdirSync(directory, { mode: 0o700 });
  const file = (name: string) => join(directory, name);
  for (const key of ["host", "user"])
    execFileSync("ssh-keygen", [
      ...["-q", "-t", "ed25519", "-N", "", "-f", file(key)],
    ]);
  copyFileSync(file("user.pub"), file("authorized"));
  writeFileSync(
    file("config"),
    [
      ...["Port 2222", "ListenAddress 127.0.0.1", `HostKey ${file("host")}`],
      `AuthorizedKeysFile ${file("authorized")}`,
      ...["StrictModes no", "UsePAM no", "PasswordAuthentication no"],
      `PidFile ${file("pid")}`,
    ].join("\n"),
  );
  const root = process.env["LAB_SSH_ROOT"];
  const child = spawn(
    `${root ?? ""}/usr/sbin/sshd`,
    ["-D", "-e", "-f", file("config")],
    {
      stdio: ["ignore", "ignore", "pipe"],
      env: {
        ...process.env,
        ...(root
          ? { LD_LIBRARY_PATH: `${root}/usr/lib/x86_64-linux-gnu` }
          : {}),
      },
    },
  );
  let log = "";
  child.stderr.on("data", (chunk) => (log += String(chunk)));
  await until("sshd", () => log.includes("Server listening"));
  return {
    /** The command that a person would type at another computer. */
    login: (command: string) =>
      [
        ...["ssh", "-tt", "-p", "2222", "-i", file("user")],
        ...["-o", "StrictHostKeyChecking=no", "-o", "LogLevel=ERROR"],
        ...["-o", "UserKnownHostsFile=/dev/null"],
        ...[`${userInfo().username}@127.0.0.1`, `'${command}'`],
      ].join(" "),
    log: () => log,
    stop: () => child.kill(),
  };
}

type Options = {
  bench: Bench;
  matka: Matka;
  agent: "claude" | "codex";
  /** Answers what the agent asks at its first start, as a person would. */
  settleIn: (terminal: Terminal) => Promise<void>;
  /** How the agent shows the reply of the scripted model. */
  reply: RegExp;
  words: { status: string; quit: string };
};
const cli = resolve(import.meta.dirname, "../../../apps/cli/dist/main.js");

/** One person at a keyboard, with the agent's own interface. */
export async function interfaceRun(options: Options): Promise<Json> {
  const { bench, matka, agent, settleIn, reply, words } = options;
  const command = (...args: string[]) =>
    [process.execPath, cli, ...args].join(" ");
  const rows = () =>
    matka
      .run("sessions")
      .text.split("\n")
      .filter((line) => line.startsWith(agent));
  const current = () => rows().find((line) => line.includes(" run "));
  const said = (line: string | undefined) =>
    line?.split("  ").slice(1, 3).join(", ") ?? "none";
  const enter = async (terminal: Terminal, text: string) => {
    terminal.type(text);
    await terminal.shows(text);
    // The agents treat keys that arrive all at once as pasted.
    await sleep(600);
    terminal.key("Enter");
  };
  const newSession = (before: string | undefined) =>
    until("new session", () => {
      const row = current();
      return row && row.split("  ")[0] !== before?.split("  ")[0] && row;
    }).catch((error: unknown) => {
      throw new Error(
        `${String(error)}\n${rows().join("\n")}\n${home.screen()}`,
      );
    });

  const home = new Terminal(matka, bench.project, "home");
  home.open();
  home.type(command("run", agent));
  home.key("Enter");
  await settleIn(home);
  await enter(home, "LAB:plain");
  await home.shows(reply);
  const first = await until("idle", () => {
    const row = current();
    return row?.includes("  idle  ") && row;
  });
  const short = /run ([\da-f]{8})/u.exec(first)?.[1] ?? "";
  await enter(home, words.status);
  const status = await home.shows(/tracking|tracked/u);

  await enter(home, "/clear");
  await sleep(1_500);
  await enter(home, "LAB:plain");
  const second = await newSession(first);
  const firstAfterClear = rows().find((line) =>
    line.startsWith(first.split("  ")[0] ?? ""),
  );
  await enter(home, "/resume");
  await sleep(2_000);
  const picker = home.screen();
  // Codex lists the session that is open first.
  if (agent === "codex") {
    home.key("Down");
    await sleep(600);
  }
  home.key("Enter");
  await sleep(2_500);
  await enter(home, "LAB:plain");
  const third = await newSession(second);

  home.key("C-b");
  home.key("d");
  await home.shows("goes on in the background");
  home.vanish();

  const ssh = await startSsh(join(bench.root, "ssh"));
  const environment = Object.entries({ ...matka.env, TERM: "xterm-256color" })
    .map(([name, value]) => `${name}="${value ?? ""}"`)
    .join(" ");
  const remote = async () => {
    const terminal = new Terminal(matka, bench.project, "away");
    terminal.open();
    terminal.type(
      ssh.login(
        `test -n "$SSH_CONNECTION" && env -i ${environment} ${command("attach", short)}`,
      ),
    );
    terminal.key("Enter");
    await terminal.shows(/^[❯›]/mu).catch((error: unknown) => {
      throw new Error(`${ssh.log()}\n${String(error)}`);
    });
    return terminal;
  };
  const inside = (format: string) =>
    spawnSync(
      "tmux",
      [
        ...["-S", join(matka.home, ".matka/run/t", short)],
        ...["list-clients", "-F", format],
      ],
      { encoding: "utf8" },
    ).stdout.trim();

  const away = await remote();
  await until("attached", () => inside("#{client_width}") === "100");
  away.tmux("resize-window", "-x", "72", "-y", "30");
  await until("resized", () => inside("#{client_width}") === "72");
  const before = current();
  await enter(away, "LAB:read");
  const overSsh = await until("work over SSH", () => {
    const row = current();
    return row !== before && row?.includes("  idle  ") && row;
  });
  spawnSync("pkill", ["-KILL", "-x", "ssh"]);
  await until("connection lost", () => inside("#{client_width}") === "");
  const afterLoss = said(current());

  matka.run("daemon", "stop", "--yes");
  const withoutDaemon = matka.run("sessions").text.includes(`run ${short}`);
  matka.run("--detach");

  const again = await remote();
  await until("attached again", () => inside("#{client_width}") !== "");
  await enter(again, words.quit);
  const ended = /run [\da-f]{8} (ended[^\n]*)/u.exec(
    await again.shows(/run [\da-f]{8} ended/u),
  )?.[1];
  again.vanish();
  ssh.stop();
  return {
    ...{ first: said(first), commandAnswered: status.includes("track") },
    ...{ afterClear: said(second), firstAfterClear: said(firstAfterClear) },
    ...{ resumePicker: /resume/iu.test(picker), afterResume: said(third) },
    ...{ overSsh: said(overSsh), afterLoss, withoutDaemon, ended },
    left: matka.run("daemon", "status").text.split("\n").at(-1),
    daemon: matka.run("daemon", "stop", "--yes").code,
  };
}
