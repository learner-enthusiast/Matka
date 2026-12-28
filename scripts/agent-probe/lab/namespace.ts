import { execFileSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

const repo = resolve(import.meta.dirname, "../../..");
const node = dirname(dirname(realpathSync(process.execPath)));

export const findAgent = (name: string) =>
  realpathSync(
    execFileSync("which", [name], { encoding: "utf8" }).split("\n")[0] ?? "",
  );

type Options = {
  /** Real binaries by agent name. */
  agents: Record<string, string>;
  /** The only directory whose contents outlive the namespace. */
  out: string;
  /** Shared with a server outside. Only the labs with a server set it. */
  bridge: string | undefined;
  env?: Record<string, string>;
  /**
   * Files with the person's sign-in, by agent. They can be read inside, never
   * changed, and the namespace then has a network, to reach the real models.
   */
  signIn?: Record<string, string>;
  /** Downloaded versions of Copilot, to be used and not changed. */
  updates?: string;
  /** What the machine calls itself. */
  hostname?: string;
  script: string;
  args: string[];
};

/** Arguments for bwrap. See launch.ts for what the namespace guarantees. */
export function namespace(options: Options): string[] {
  // sshd would give terminals to a group that does not exist in here.
  const groups = process.env["LAB_SSH"] ? [] : ["group"];
  const etc = [
    ...["alternatives", ...groups, "hosts", "ld.so.cache", "ld.so.conf"],
    ...["ld.so.conf.d", "localtime", "nsswitch.conf", "passwd", "ssl"],
  ]
    .map((name) => join("/etc", name))
    .filter(existsSync)
    .flatMap((path) => ["--ro-bind", path, path]);
  const home = "/home/lab";
  const { agents, bridge } = options;
  const mounts = Object.entries(agents).flatMap(([name, binary]) =>
    // The Codex release directory holds helpers next to the binary, and that
    // of Cursor everything that its start script needs.
    name === "codex"
      ? ["--ro-bind", dirname(dirname(binary)), `${home}/agents/codex`]
      : name === "cursor-agent"
        ? ["--ro-bind", dirname(binary), `${home}/agents/${name}/bin`]
        : [
            // Matka looks at the real name, which tells the version of Grok.
            ...[
              "--ro-bind",
              binary,
              `${home}/agents/${name}/${basename(binary)}`,
            ],
            ...["--symlink", `../${basename(binary)}`],
            `${home}/agents/${name}/bin/${name}`,
          ],
  );
  // A directory with bin/tmux, for systems that do not have it installed.
  const tmux = process.env["LAB_TMUX"];
  if (tmux) mounts.push("--ro-bind", resolve(tmux), `${home}/agents/tmux`);
  // An unpacked OpenSSH server, likewise.
  const ssh = process.env["LAB_SSH"];
  if (ssh) mounts.push("--ro-bind", resolve(ssh), `${home}/ssh`);
  if (options.updates)
    mounts.push("--ro-bind", options.updates, `${home}/.cache/copilot/pkg`);
  const { signIn } = options;
  /** Where the sign-in of Antigravity can be asked for. */
  const bus = signIn?.["agy"] && process.env["LAB_BUS"];
  if (signIn) {
    const names = "/run/systemd/resolve/stub-resolv.conf";
    mounts.push("--ro-bind", names, "/etc/resolv.conf");
    for (const [name, file] of Object.entries(signIn))
      mounts.push("--ro-bind", file, `${home}/sign-in/${name}.json`);
    if (bus) mounts.push("--ro-bind", resolve(bus), "/run/lab-bus");
  }
  const path = [...Object.keys(agents), ...(tmux ? ["tmux"] : [])].map(
    (name) => `${home}/agents/${name}/bin`,
  );
  const env = {
    HOME: home,
    LAB_ROOT: home,
    LANG: "C.UTF-8",
    PATH: [...path, `${node}/bin`, "/usr/bin", "/bin"].join(":"),
    ...(ssh ? { LAB_SSH_ROOT: `${home}/ssh` } : {}),
    ...(bus ? { DBUS_SESSION_BUS_ADDRESS: "unix:path=/run/lab-bus" } : {}),
    ...options.env,
  };
  return [
    ...["--ro-bind", "/", "/", "--dev", "/dev", "--proc", "/proc"],
    ...["--tmpfs", "/tmp", "--tmpfs", "/run", "--tmpfs", "/home"],
    ...["--tmpfs", "/etc", ...etc, "--dir", "/etc/codex"],
    ...["--ro-bind", repo, repo, "--ro-bind", node, node, ...mounts],
    ...["--bind", options.out, `${home}/out`, "--dir", `${home}/work`],
    ...(bridge ? ["--bind", bridge, `${home}/bridge`] : []),
    ...["--unshare-uts", "--hostname", options.hostname ?? "lab"],
    ...[...(signIn ? [] : ["--unshare-net"]), "--unshare-pid", "--unshare-ipc"],
    ...["--die-with-parent", "--new-session", "--clearenv"],
    ...Object.entries(env).flatMap(([key, value]) => ["--setenv", key, value]),
    ...["--chdir", home, `${node}/bin/node`, options.script, ...options.args],
  ];
}
