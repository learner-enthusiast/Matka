import { listenDatabase, type DatabaseListener } from "@matka/db";
import { describeError, type Logger } from "@matka/logger";
import { COMMAND_OUTBOX_CHANNEL, readCommandNotice } from "@matka/protocol";
import type { CommandProducer } from "@matka/queue";
import type { CommandService } from "@matka/services/auth";

const SWEEP_MS = 5_000;
const FIRST_MS = 15_000;
const MAX_MS = 5 * 60_000;

/**
 * Passes committed commands on to the delivery queue. PostgreSQL is the outbox
 * and says what is left to do, so nothing is lost with this process, with a
 * notice or with everything in Redis. For a machine that stays away it slows
 * down, because connecting starts the delivery anyway.
 */
export class CommandRelay {
  private readonly listener: DatabaseListener;
  private readonly timer: NodeJS.Timeout;
  private readonly tried = new Map<string, { at: number; wait: number }>();
  private sweeping: Promise<void> | undefined;
  private readonly options: {
    connectionString: string;
    producer: Pick<CommandProducer, "deliver">;
    commands: Pick<CommandService, "undelivered">;
    logger: Logger;
    sweepMs?: number;
    now?: () => number;
  };

  constructor(options: CommandRelay["options"]) {
    this.options = options;
    this.listener = listenDatabase({
      connectionString: options.connectionString,
      channel: COMMAND_OUTBOX_CHANNEL,
      onMessage: (payload) => {
        const notice = readCommandNotice(payload);
        if (notice) void options.producer.deliver(notice);
      },
      onGap: () => {
        void this.sweep();
      },
    });
    this.timer = setInterval(() => {
      void this.sweep();
    }, options.sweepMs ?? SWEEP_MS);
    void this.sweep();
  }

  sweep(): Promise<void> {
    this.sweeping ??= this.run()
      .catch((error: unknown) => {
        this.options.logger.warn("sweep failed", describeError(error));
      })
      .finally(() => {
        this.sweeping = undefined;
      });
    return this.sweeping;
  }

  private async run() {
    const { commands, producer } = this.options;
    const now = (this.options.now ?? (() => performance.now()))();
    const waiting = await commands.undelivered();
    const known = new Set(waiting.map(({ commandId }) => commandId));
    for (const id of this.tried.keys())
      if (!known.has(id)) this.tried.delete(id);
    for (const notice of waiting) {
      const last = this.tried.get(notice.commandId);
      if (last && now - last.at < last.wait) continue;
      // Not marked while Redis does not take it, so the next sweep tries again.
      if (!(await producer.deliver(notice))) return;
      const wait = last ? Math.min(MAX_MS, last.wait * 2) : FIRST_MS;
      this.tried.set(notice.commandId, { at: now, wait });
    }
  }

  async ready() {
    await this.listener.ready;
  }
  async close() {
    clearInterval(this.timer);
    await this.listener.close();
    await this.sweeping;
  }
}
