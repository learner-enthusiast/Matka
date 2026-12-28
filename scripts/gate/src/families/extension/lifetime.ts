import { listen } from "@matka/client";
import { sql } from "@matka/db/testing";
import { paths, socketCloseCodes, type Signal } from "@matka/protocol";
import { BatchService, type DevicePrincipal } from "@matka/services/auth";
import fc from "fast-check";
import { listenToOthers } from "../../../../../apps/server/src/realtime/notices.ts";
import { terminalStream } from "../../../../../apps/server/test/helpers/batches.ts";
import {
  connectSocket,
  device,
  until,
} from "../../../../../apps/server/test/helpers/device.ts";
import {
  buildHarness,
  disposableDatabase,
} from "../../../../../apps/server/test/helpers/harness.ts";
import { linkSocket } from "../../../../../apps/server/test/helpers/link.ts";
import { check, same, type Family } from "../../family.ts";

const some = <T extends string>(...values: T[]) => fc.constantFrom(...values);
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const nonsense = [
  ...["", "{", "null", "[]", '{"v":2}', '{"v":2,"type":"command"}'],
  ...['{"v":2,"type":"request","n":1,"call":"shell","body":{}}'],
  ...['{"v":2,"type":"sync","open":["x"]}', '{"v":2,"type":"sync"}'],
  ...['{"v":2,"type":"sync","open":[],"deviceId":"other"}'],
] as const;
const machines = fc.record({
  kind: some("machine"),
  steps: fc.array(
    fc.oneof(
      {
        weight: 5,
        arbitrary: fc.record({
          do: some("connect", "connect", "connect twice"),
          of: fc.nat({ max: 2 }),
          old: fc.boolean(),
        }),
      },
      {
        weight: 3,
        arbitrary: fc.record({ do: some("drop"), of: fc.nat({ max: 2 }) }),
      },
      {
        weight: 3,
        arbitrary: fc.record({
          do: some("nonsense"),
          of: fc.nat({ max: 2 }),
          text: fc.nat({ max: nonsense.length }),
        }),
      },
      {
        weight: 3,
        arbitrary: fc.record({ do: some("ask"), of: fc.nat({ max: 2 }) }),
      },
      {
        weight: 1,
        arbitrary: fc.record({
          do: some("revoke", "log out"),
          of: fc.nat({ max: 2 }),
        }),
      },
      { weight: 1, arbitrary: fc.record({ do: some("the server cuts all") }) },
    ),
    { minLength: 4, maxLength: 16 },
  ),
});
const pages = fc.record({
  kind: some("page"),
  /** Printed before anybody looks. */
  before: fc.nat({ max: 3 }),
  steps: fc.array(
    fc.oneof(
      {
        weight: 6,
        arbitrary: fc.record({
          do: some("print"),
          run: fc.nat({ max: 1 }),
          times: fc.integer({ min: 1, max: 12 }),
          /** Whether the next step begins while this still goes on. */
          wait: fc.boolean(),
        }),
      },
      {
        weight: 3,
        arbitrary: fc.record({
          do: some("cut", "cut", "another page", "pause"),
        }),
      },
      {
        weight: 1,
        arbitrary: fc.record({ do: some("delete", "notices are lost") }),
      },
    ),
    { minLength: 2, maxLength: 9 },
  ),
});
type Of<T> = T extends fc.Arbitrary<infer U> ? U : never;

async function open() {
  const { database, cleanup, connectionString } = await disposableDatabase();
  /** People and machines act here. The connections are in another process. */
  const api = buildHarness(database);
  const gateway = buildHarness(database);
  const others = listenToOthers(connectionString, gateway.auth);
  await others.ready();
  const server = await gateway.listen({
    ...{ refusalsPerAddress: 1e9, connectionsPerMinute: 1e9, recheckMs: 300 },
    live: { perUser: 100 },
  });
  let people = 0;

  type Socket = {
    /** Closed with this code, if it is. */
    closed: () => number | undefined;
    refused: () => number | undefined;
    link?: Awaited<ReturnType<typeof linkSocket>>;
    drop: () => void;
    say: (text: string) => void;
  };
  async function connect(token: string, old: boolean): Promise<Socket> {
    if (old) {
      const one = await connectSocket(server.origin, token);
      const { closed, refused, close: drop, socket } = one;
      return {
        closed,
        refused,
        drop,
        say: (text) => {
          socket.send(text);
        },
      };
    }
    const link = await linkSocket(server.origin, token);
    const { closed, refused, close: drop, socket } = link;
    return {
      ...{ closed, refused, link, drop },
      say: (text) => {
        socket.send(text);
      },
    };
  }

  /** At most one connection of each machine, and only while it may. */
  async function machineScenario({ steps }: Of<typeof machines>) {
    const owner = `lasting${String(++people)}`;
    const mine = await Promise.all(
      [0, 1, 2].map(async () => ({
        ...(await device(api, owner)),
        socket: undefined as Socket | undefined,
        allowed: true,
      })),
    );
    const person = api.human(owner);
    await Promise.all(mine.map((one) => one.remote(true)));
    const all: Socket[] = [];
    try {
      for (const step of steps) {
        const one = mine["of" in step ? step.of : 0];
        if (!one) continue;
        const { socket } = one;
        if ("old" in step) {
          const sockets = await Promise.all(
            Array.from({ length: step.do === "connect twice" ? 2 : 1 }, () =>
              connect(one.token, step.old),
            ),
          );
          all.push(...sockets);
          if (!one.allowed) {
            for (const each of sockets)
              same(each.refused(), 401, "A machine without access");
            continue;
          }
          // Whichever came first, only one of them stays.
          await until(
            () =>
              sockets.filter((each) => each.closed() === undefined).length ===
                1 &&
              (!socket || socket.closed() !== undefined),
            "one connection",
          );
          for (const each of [...sockets, ...(socket ? [socket] : [])])
            if (each.closed() !== undefined)
              same(each.closed(), socketCloseCodes.replaced, "Close code");
          one.socket = sockets.find((each) => each.closed() === undefined);
        } else if (step.do === "drop") {
          socket?.drop();
          one.socket = undefined;
        } else if (step.do === "nonsense" && socket && "text" in step) {
          const text = nonsense[step.text];
          socket.say(text ?? "x".repeat(3 * 1_048_576));
          await until(() => socket.closed(), "the end of a bad connection");
          check(
            [socketCloseCodes.invalid, 1009, 1006].includes(
              socket.closed() ?? 0,
            ),
            `Close code ${String(socket.closed())}`,
          );
          one.socket = undefined;
        } else if (step.do === "ask" && socket?.link && one.allowed) {
          const runId = await one.run();
          const id = crypto.randomUUID();
          const answer = await socket.link.call("register", {
            ...{ v: 1, id, runId, ttlSeconds: 60 },
            request: { kind: "prompt" },
          });
          same(answer["status"], "registered", "A question");
          await person.interventions.decide.mutate({
            ...{ id, sessionId: runId },
            decision: { kind: "prompt", text: "go on" },
          });
          // Said in one process, to a connection in the other. The relay is
          // not part of this, so the machine asks what waits for it.
          socket.link.sync();
          await until(
            () =>
              socket.link
                ?.commands()
                .some(({ command }) => command.commandId === id),
            "the message",
          );
          await socket.link.call("report", { v: 1, id, outcome: "received" });
        } else if (step.do === "revoke" || step.do === "log out") {
          if (!one.allowed) continue;
          if (step.do === "revoke")
            await person.devices.revoke.mutate({ deviceId: one.deviceId });
          else await api.logout(one.token);
          one.allowed = false;
          if (socket) {
            same(
              await until(() => socket.closed(), "the end of its access"),
              socketCloseCodes.unauthorized,
              "Close code",
            );
            one.socket = undefined;
          }
        } else if (step.do === "the server cuts all") {
          server.cut();
          for (const each of mine) {
            const { socket: cut } = each;
            if (cut) await until(() => cut.closed(), "a cut connection");
            each.socket = undefined;
          }
        }
        for (const each of mine) {
          // The others notice nothing of it.
          if (each.socket)
            same(each.socket.closed(), undefined, "An unrelated connection");
          await until(
            () =>
              server.sockets.isConnected(each.deviceId) ===
              (each.socket !== undefined),
            "whether it is connected",
          );
        }
      }
    } finally {
      for (const each of all) each.drop();
    }
  }

  let used = 0;
  let viewer!: {
    name: string;
    by: DevicePrincipal;
    run: () => Promise<string>;
  };
  /** A page and a phone follow what two agents print. */
  async function pageScenario({ before, steps }: Of<typeof pages>) {
    if (used++ % 20 === 0) {
      const name = `viewer${String(++people)}`;
      const one = await device(api, name);
      await api.human(name).sessions.setLogSettings.mutate({
        ...{ terminalOutput: true, retentionDays: 30 },
      });
      const by = await api.auth.devices.authenticate(one.token);
      viewer = { name, by, run: () => one.run() };
    }
    const { name, by } = viewer;
    // Stores like a worker does, in a process where nobody listens.
    const worker = new BatchService(database.db);
    let serial = 0;
    const runs = await Promise.all(
      [0, 1].map(async (which) => {
        const runId = await viewer.run();
        const stream = terminalStream(runId);
        const run = {
          ...{ runId, text: "" },
          async print() {
            const text = `${String(which)}.${String(++serial)} größe `;
            const { status } = await worker.store(by, stream.batch({ text }));
            same(status, "persisted", "Storing");
            run.text += text;
          },
        };
        return run;
      }),
    );
    /**
     * A page begins with the newest four pieces and misses nothing after it.
     * What was printed before can be asked for.
     */
    const isShown = ({ text }: { text: string }, shown: string) => {
      const pieces = (of: string) => of.split(" größe ").length - 1;
      return text.endsWith(shown) && pieces(shown) >= Math.min(4, pieces(text));
    };
    const views: {
      texts: string[];
      repeated: boolean;
      resets: number[];
      ended: number;
      signals: Signal[];
      close: () => Promise<void>;
    }[] = [];
    function look(who: string) {
      const abort = new AbortController();
      const view: (typeof views)[number] = {
        ...{ texts: ["", ""], repeated: false, resets: [0, 0] },
        ...{ ended: 0, signals: [] },
        async close() {
          abort.abort();
          await live.done;
        },
      };
      const live = listen({
        url: server.origin + paths.live,
        getToken: () => Promise.resolve(`human.${who}`),
        onSignal: (signal) => view.signals.push(signal),
        onState: () => undefined,
        signal: abort.signal,
        random: () => 0,
      });
      for (const [n, { runId }] of runs.entries()) {
        // Of this run since it began anew, because a cursor is a position.
        const seen = new Set<string>();
        live.watch(runId, {
          onEnd: () => view.ended++,
          onPage({ page, reset }) {
            if (reset) {
              view.texts[n] = "";
              view.resets[n] = (view.resets[n] ?? 0) + 1;
              seen.clear();
            }
            for (const { cursor, records } of page.items) {
              if (seen.has(cursor)) view.repeated = true;
              seen.add(cursor);
              for (const record of records)
                if (record.kind === "output") view.texts[n] += record.text;
            }
          },
        });
      }
      views.push(view);
      return view;
    }
    try {
      for (let n = 0; n < before; n++)
        for (const run of runs) await run.print();
      look(name);
      const stranger = look("stranger");
      let work = Promise.resolve();
      let wasDeleted = false;
      for (const step of steps) {
        if (step.do === "print" && "run" in step) {
          const run = runs[step.run];
          work = work.then(async () => {
            for (let n = 0; n < step.times; n++) await run?.print();
          });
          if (step.wait) await work;
        } else if (step.do === "cut") server.cut();
        else if (step.do === "another page") {
          if (views.length < 5) look(name);
        } else if (step.do === "pause") await pause(30);
        else if (step.do === "delete") {
          await work;
          const [run] = runs;
          if (!run) continue;
          await api
            .human(name)
            .sessions.removeTerminal.mutate({ sessionId: run.runId });
          run.text = "";
          wasDeleted = true;
        } else if (step.do === "notices are lost")
          await database.db.execute(
            sql`SELECT pg_terminate_backend(pid) FROM pg_stat_activity
                WHERE datname = current_database() AND query LIKE 'LISTEN%'`,
          );
      }
      await work;
      for (const view of views) {
        if (view === stranger) continue;
        try {
          await until(
            () => runs.every((run, n) => isShown(run, view.texts[n] ?? "")),
            "all that was printed",
            15_000,
          );
        } catch {
          same(
            view.texts,
            runs.map(({ text }) => text),
            "What a page shows",
          );
        }
        check(!view.repeated, "Something was shown twice");
        // It begins anew when output was deleted, and never for a mere break.
        for (const count of view.resets)
          check(wasDeleted || count <= 1, `Began ${String(count)} times`);
        await until(
          () => view.signals.some(({ type }) => type === "ready"),
          "a page that is ready",
        );
      }
      await until(() => stranger.ended >= 2, "a refusal for the stranger");
      same(stranger.texts, ["", ""], "What a stranger sees");
      check(
        stranger.signals.every(({ type }) => type === "ready"),
        "A stranger hears of it",
      );
    } finally {
      await Promise.all(views.map(({ close }) => close()));
    }
  }
  return {
    ...{ machineScenario, pageScenario },
    async close() {
      await server.close();
      await others.close();
      await cleanup();
    },
  };
}

export const lifetime: Family = {
  id: "lifetime",
  title: "Connections of machines and pages: ends, repeats and lost notices",
  minimum: 1_000,
  environment:
    "Real: two servers with a database between them, sockets, PostgreSQL notifications, the client of the web page and the phone. Simulated: people's identity, the worker's process",
  database: true,
  async open() {
    const world = await open();
    return {
      scenarios: fc.oneof(
        { weight: 1, arbitrary: machines },
        { weight: 1, arbitrary: pages },
      ),
      run: (scenario) =>
        scenario.kind === "machine"
          ? world.machineScenario(scenario as unknown as Of<typeof machines>)
          : world.pageScenario(scenario as unknown as Of<typeof pages>),
      close: () => world.close(),
    };
  },
};
