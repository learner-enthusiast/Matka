import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { writeFileSync } from "node:fs";
import { connect, createServer, type AddressInfo, type Socket } from "node:net";
import { createInterface } from "node:readline";
import { sleep, until } from "./world-client.ts";

type Raw = {
  b?: string;
  txt?: string;
  a11y?: string;
  hint?: string;
  cls?: string;
  clickable?: boolean;
  scrollable?: boolean;
  scroll?: boolean;
  enabled?: boolean;
  focused?: boolean;
  c?: Raw[];
};
export type Node = {
  /** What is written there, or what a screen reader says instead. */
  text: string;
  label: string;
  kind: string;
  clickable: boolean;
  enabled: boolean;
  box: { left: number; top: number; right: number; bottom: number };
};
type Match = string | RegExp;
const fits = (text: string, match: Match) =>
  typeof match === "string" ? text === match : match.test(text);

/**
 * An Android emulator of the lab's own, seen and touched as a person would.
 * Maestro reads the screen and types, and touches go through adb.
 */
export class Phone {
  readonly app = "in.arnabsamanta.matka";
  private readonly serial: string;
  private readonly maestro: ChildProcess;
  private next = 0;
  /**
   * All that the phone has open to the server. Removing the tunnel alone would
   * leave these working, so being offline also has to end them.
   */
  private readonly sockets = new Set<Socket>();
  private readonly tunnel = createServer((from) => {
    const to = connect(4000, "127.0.0.1");
    this.sockets.add(from);
    const end = () => {
      this.sockets.delete(from);
      from.destroy();
      to.destroy();
    };
    for (const side of [from, to]) side.on("error", end).on("close", end);
    from.pipe(to).pipe(from);
  });
  private readonly waiting = new Map<number, (value: unknown) => void>();

  constructor(serial: string, maestroHome: string) {
    // Never a real phone that happens to be connected.
    if (!/^emulator-\d+$/u.test(serial)) throw new Error("Not an emulator");
    this.serial = serial;
    this.maestro = spawn(`${maestroHome}/maestro/bin/maestro`, ["mcp"], {
      env: {
        ...{ PATH: process.env["PATH"], HOME: process.env["HOME"] },
        ...{ MAESTRO_CLI_NO_ANALYTICS: "1" },
        JAVA_TOOL_OPTIONS: `-Duser.home=${maestroHome}/home`,
      },
      stdio: ["pipe", "pipe", "ignore"],
    });
    if (this.maestro.stdout)
      createInterface({ input: this.maestro.stdout }).on("line", (line) => {
        if (!line.startsWith("{")) return;
        const { id, result } = JSON.parse(line) as {
          id?: number;
          result?: unknown;
        };
        if (id === undefined) return;
        this.waiting.get(id)?.(result);
        this.waiting.delete(id);
      });
  }
  private request(method: string, params: unknown): Promise<unknown> {
    const id = ++this.next;
    const answer = new Promise<unknown>((resolve, reject) => {
      this.waiting.set(id, resolve);
      setTimeout(reject, 60_000, new Error("Maestro: " + method)).unref();
    });
    this.maestro.stdin?.write(
      JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n",
    );
    return answer;
  }
  private async tool(name: string, input: object): Promise<string> {
    const result = (await this.request("tools/call", {
      name,
      arguments: { device_id: this.serial, ...input },
    })) as { content?: { text?: string }[]; isError?: boolean } | undefined;
    const text = (result?.content ?? []).map((part) => part.text ?? "");
    if (!result || result.isError) throw new Error(text.join(" "));
    return text.at(-1) ?? "";
  }
  connections = () => this.sockets.size;
  async ready() {
    await this.request("initialize", {
      ...{ protocolVersion: "2024-11-05", capabilities: {} },
      clientInfo: { name: "matka-lab", version: "1" },
    });
    await this.tool("inspect_screen", {});
  }
  stop() {
    this.maestro.kill();
    this.tunnel.close();
    for (const socket of this.sockets) socket.destroy();
  }

  async listen() {
    await once(this.tunnel.listen(0, "127.0.0.1"), "listening");
  }
  adb(...args: string[]): string {
    return execFileSync("adb", ["-s", this.serial, ...args], {
      encoding: "utf8",
      maxBuffer: 64 * 1_048_576,
    });
  }
  shell = (...args: string[]) => this.adb("shell", ...args);
  screenshot(file: string) {
    writeFileSync(
      file,
      execFileSync("adb", ["-s", this.serial, "exec-out", "screencap", "-p"], {
        maxBuffer: 64 * 1_048_576,
      }),
    );
  }
  async screen(): Promise<Node[]> {
    const { elements } = JSON.parse(await this.tool("inspect_screen", {})) as {
      elements: Raw[];
    };
    const all: Node[] = [];
    const walk = (raw: Raw) => {
      const [left = 0, top = 0, right = 0, bottom = 0] = (
        raw.b?.match(/-?\d+/gu) ?? []
      ).map(Number);
      all.push({
        ...{ text: raw.txt ?? "", label: raw.a11y ?? "" },
        ...{ kind: raw.cls ?? "", clickable: raw.clickable ?? false },
        ...{ enabled: raw.enabled ?? true, box: { left, top, right, bottom } },
      });
      raw.c?.forEach(walk);
    };
    elements.forEach(walk);
    return all;
  }
  async find(match: Match): Promise<Node | undefined> {
    return (await this.screen()).find(
      ({ text, label, box }) =>
        (fits(text, match) || fits(label, match)) &&
        box.right > box.left &&
        box.bottom > box.top,
    );
  }
  async sees(match: Match): Promise<boolean> {
    return Boolean(await this.find(match));
  }
  async waitFor(match: Match, ms = 20_000): Promise<Node> {
    try {
      return await until(
        "on the phone: " + String(match),
        () => this.find(match),
        ms,
      );
    } catch (error) {
      const seen = (await this.screen())
        .map(({ text, label }) => text || label)
        .filter(Boolean);
      throw new Error(`${String(error)}. Seen: ${seen.join(" | ")}`);
    }
  }
  gone = (match: Match, ms?: number) =>
    until(
      "gone from the phone: " + String(match),
      async () => !(await this.sees(match)),
      ms,
    );
  size() {
    const [width = 0, height = 0] = (
      this.shell("wm", "size").trim().split("\n").at(-1)?.match(/\d+/gu) ?? []
    ).map(Number);
    return { width, height };
  }
  swipe(up: boolean) {
    const { width, height } = this.size();
    const [from, to] = up ? [0.65, 0.35] : [0.35, 0.65];
    const x = String(Math.round(width / 2));
    this.shell(
      ...["input", "swipe", x, String(Math.round(height * from))],
      ...[x, String(Math.round(height * to)), "300"],
    );
  }
  /**
   * Scrolls down until it is there, and fully above the bottom bar. At the end
   * it turns around, because words can appear above after they were passed.
   */
  async reach(match: Match): Promise<Node> {
    let isDown = true;
    let before = "";
    for (let i = 0; i < 40; i++) {
      const found = await this.find(match);
      if (found && found.box.bottom < this.size().height * 0.915) return found;
      this.swipe(isDown);
      await sleep(500);
      const now = JSON.stringify((await this.screen()).map(({ box }) => box));
      if (now === before) isDown = !isDown;
      before = now;
    }
    throw new Error("Not reached by scrolling: " + String(match));
  }
  async tap(match: Match, scroll = false) {
    await (scroll ? this.reach(match) : this.waitFor(match));
    // Once more, since a list may still have been moving.
    await sleep(250);
    const { box } = await this.waitFor(match);
    this.shell(
      ...["input", "tap", String(Math.round((box.left + box.right) / 2))],
      String(Math.round((box.top + box.bottom) / 2)),
    );
  }
  /** Types into the only field on the screen, not into what has the focus. */
  async fill(text: string) {
    const field = () =>
      until("a text field", async () => {
        const fields = (await this.screen()).filter(({ kind }) =>
          kind.includes("EditText"),
        );
        if (fields.length > 1) throw new Error("More than one text field");
        return fields[0];
      });
    // The keyboard moves it, so it is looked up again after a short while.
    await field();
    await sleep(250);
    const { box } = await field();
    this.shell(
      ...["input", "tap", String(Math.round((box.left + box.right) / 2))],
      String(Math.round((box.top + box.bottom) / 2)),
    );
    await until("the keyboard", () =>
      this.shell("dumpsys", "input_method").includes("mInputShown=true"),
    );
    await this.type(text);
  }
  async type(text: string) {
    await this.tool("run", {
      yaml: `appId: ${this.app}\n---\n- inputText: ${JSON.stringify(text)}\n`,
    });
  }
  hideKeyboard() {
    if (this.shell("dumpsys", "input_method").includes("mInputShown=true"))
      this.shell("input", "keyevent", "111");
  }
  back = () => this.shell("input", "keyevent", "4");
  home = () => this.shell("input", "keyevent", "3");
  open(link = "matka:///") {
    this.shell(
      ...["am", "start", "-W", "-a", "android.intent.action.VIEW"],
      ...["-d", link, this.app],
    );
  }
  kill = () => this.shell("am", "force-stop", this.app);
  /** `server`: to Matka only. `all`: also to Clerk, like airplane mode. */
  connect(server: boolean, all = server) {
    const { port } = this.tunnel.address() as AddressInfo;
    if (server) this.adb("reverse", "tcp:4000", `tcp:${String(port)}`);
    else {
      if (this.adb("reverse", "--list").includes("tcp:4000"))
        this.adb("reverse", "--remove", "tcp:4000");
      for (const socket of this.sockets) socket.destroy();
    }
    this.shell(
      ...["cmd", "connectivity", "airplane-mode"],
      all ? "disable" : "enable",
    );
  }
  log = () => this.adb("logcat", "-d", "-v", "brief");
}
