import { AppError } from "@matka/core";
import type { Logger } from "@matka/logger";
import {
  deviceFrameSchema,
  INTERVENTION_VERSION,
  LINK_VERSION,
  machineFrameSchema,
  type LinkFrame,
  type LinkRequest,
  type ServerFrame,
} from "@matka/protocol";
import {
  RateLimiter,
  type DevicePrincipal,
  type IngestionService,
  type InterventionService,
  type LaunchService,
} from "@matka/services/auth";
import type { BatchIngress } from "./batch-ingress.ts";

export type LinkServices = {
  interventions: Pick<
    InterventionService,
    "deliver" | "undelivered" | "register" | "report" | "setRemote"
  >;
  launches: Pick<LaunchService, "deliver" | "undelivered" | "offer" | "report">;
  ingestion: Pick<IngestionService, "endRun" | "continueRun">;
  batches: Pick<BatchIngress, "connect">;
};
/** What one connection offers to whoever speaks on it. */
export type Peer = {
  principal: DevicePrincipal;
  generation: string;
  /** False once it closed or a newer connection took its place. */
  isCurrent: () => boolean;
  send: (frame: LinkFrame | ServerFrame) => void;
  /** Closes the connection. The machine connects again if it may. */
  fail: (error: unknown) => void;
};
type Kind = "intervention" | "launch";
export type Speaker = {
  /** False when the message makes no sense. */
  receive: (json: unknown) => boolean;
  /** Something about this question or request was committed. */
  notice: (id: string, kind: Kind) => void;
  close: () => void;
};

export const linkDefaults = {
  /** A command without a receipt is sent again after this long. */
  receiptMs: 10_000,
  /** On one connection. Later ones come from the relay. */
  attempts: 3,
  /** Requests that wait for their turn. */
  waiting: 64,
};

/** One at a time, so frames keep their order and work stays bounded. */
function line(peer: Peer) {
  let last = Promise.resolve();
  return (action: () => Promise<void>) => {
    last = last.then(async () => {
      if (!peer.isCurrent()) return;
      try {
        await action();
      } catch (error) {
        peer.fail(error);
      }
    });
  };
}

/** A machine that keeps its connection and sends everything over it. */
export function speakLink(
  peer: Peer,
  { interventions, launches, ingestion, batches }: LinkServices,
  logger: Logger,
  options: Partial<typeof linkDefaults> = {},
): Speaker {
  const { principal, generation, send } = peer;
  const limits = { ...linkDefaults, ...options };
  // Apart from each other, so requests never wait for a delivery.
  const [requests, deliveries] = [line(peer), line(peer)];
  const queued = new Set<string>();
  const sent = new Map<string, { attempts: number; timer: NodeJS.Timeout }>();
  /** The command that is read right now, until its receipt overtakes that. */
  let reading: string | undefined;
  let waiting = 0;
  /** An older machine would close the connection at a `launch`. */
  let takesLaunches = false;
  const ingress = batches.connect(principal, send);
  const v = LINK_VERSION;

  const settle = (id: string) => {
    clearTimeout(sent.get(id)?.timer);
    sent.delete(id);
  };
  /** `isNews` for a notice, of which several can tell of the same change. */
  const deliver = (id: string, kind: Kind, isNews = false) => {
    if (queued.has(id) || (kind === "launch" && !takesLaunches)) return;
    queued.add(id);
    deliveries(async () => {
      queued.delete(id);
      reading = id;
      const delivery = await (
        kind === "launch" ? launches : interventions
      ).deliver(principal, id);
      const isReceived = reading !== id;
      reading = undefined;
      if (!delivery || !peer.isCurrent()) {
        settle(id);
        return;
      }
      if (delivery.type === "closed") {
        settle(id);
        send({ v, ...delivery });
        return;
      }
      // What was read is older than the receipt.
      if (isReceived) return;
      // Another notice came first, while this one waited for its turn.
      if (isNews && sent.has(id)) return;
      const attempts = (sent.get(id)?.attempts ?? 0) + 1;
      settle(id);
      send(
        delivery.type === "launch"
          ? { v, type: "launch", generation, command: delivery.command }
          : { v, type: "command", generation, command: delivery.command },
      );
      if (attempts >= limits.attempts) return;
      const timer = setTimeout(() => {
        deliver(id, kind);
      }, limits.receiptMs);
      sent.set(id, { attempts, timer });
    });
  };

  async function answer({ call, body }: LinkRequest): Promise<unknown> {
    switch (call) {
      case "consent":
        await interventions.setRemote(principal, body.enabled);
        logger.info("remote answers changed", {
          outcome: body.enabled ? "on" : "off",
        });
        return { status: "updated" };
      case "register": {
        const result = await interventions.register(principal, body);
        logger.info("intervention registered", {
          ...{ runId: body.runId, interventionId: body.id },
          outcome: result.status === "refused" ? result.reason : result.status,
        });
        return result;
      }
      case "report": {
        const result = await interventions.report(principal, body);
        settle(body.id);
        if (reading === body.id && result.status !== "unknown")
          reading = undefined;
        logger.info("intervention reported", {
          interventionId: body.id,
          outcome: result.status === "unknown" ? "unknown" : body.outcome,
        });
        return result;
      }
      case "end_run": {
        const result = await ingestion.endRun(principal, body);
        logger.info("run ended", {
          ...{ runId: body.runId, outcome: result.status },
        });
        return result;
      }
      case "continue_run": {
        const result = await ingestion.continueRun(principal, body);
        logger.info("run continued", { outcome: result.status });
        return result;
      }
      case "offer": {
        launches.offer(principal, body.offer);
        takesLaunches = true;
        for (const id of await launches.undelivered(principal))
          deliver(id, "launch");
        return { status: "updated" };
      }
      case "launched": {
        const result = await launches.report(principal, body);
        settle(body.id);
        if (reading === body.id) reading = undefined;
        logger.info("launch reported", {
          launchId: body.id,
          outcome:
            result.status !== "recorded"
              ? result.status
              : "reason" in body
                ? body.reason
                : body.outcome,
        });
        return result;
      }
    }
  }
  function request(frame: LinkRequest) {
    const { n } = frame;
    if (waiting >= limits.waiting) {
      send({
        ...{ v, type: "error", n, error: "rate_limited", retryAfterMs: 1_000 },
      });
      return;
    }
    waiting++;
    requests(async () => {
      try {
        // Only after the commit, so it is as good as a receipt.
        const result = await answer(frame);
        send({ v, type: "result", n, result });
      } catch (error) {
        if (error instanceof AppError && error.code === "UNAUTHENTICATED")
          throw error;
        send({ v, type: "error", n, error: "unavailable" });
      } finally {
        waiting--;
      }
    });
  }

  return {
    receive(json) {
      const { data: frame } = machineFrameSchema.safeParse(json);
      if (!frame) return false;
      if (frame.type === "request") request(frame);
      else if (frame.type === "sync")
        deliveries(async () => {
          const waiting = await interventions.undelivered(principal);
          for (const id of new Set([...frame.open, ...waiting]))
            deliver(id, "intervention");
        });
      else void ingress.receive(frame);
      return true;
    },
    notice(id, kind) {
      // Its receipt is awaited, or it is sent again soon.
      if (!sent.has(id)) deliver(id, kind, true);
    },
    close() {
      launches.offer(principal, null);
      ingress.close();
      for (const id of [...sent.keys()]) settle(id);
    },
  };
}

/** Older machines connect only while a question waits, and use HTTP besides. */
export function speakLegacy(
  peer: Peer,
  { interventions }: Pick<LinkServices, "interventions">,
): Speaker {
  const { principal, send } = peer;
  const enqueue = line(peer);
  const queued = new Set<string>();
  const v = INTERVENTION_VERSION;
  const deliver = (id: string) => {
    if (queued.has(id)) return;
    queued.add(id);
    enqueue(async () => {
      queued.delete(id);
      const delivery = await interventions.deliver(principal, id);
      if (!delivery || !peer.isCurrent()) return;
      if (delivery.type === "closed") {
        send({ v, ...delivery });
        return;
      }
      const { commandId, deliveryId, runId, payload } = delivery.command;
      send({
        ...{ v, type: "decision", id: commandId, runId, deliveryId },
        decision: payload.decision,
      });
    });
  };
  return {
    receive(json) {
      const { data: frame } = deviceFrameSchema.safeParse(json);
      for (const id of frame?.ids ?? []) deliver(id);
      return frame !== undefined;
    },
    notice: (id, kind) => {
      if (kind === "intervention") deliver(id);
    },
    close: () => undefined,
  };
}

/** Closes connections that send without end. A normal machine stays far below. */
export const messageLimit = (perMinute: number) => {
  const limiter = new RateLimiter(perMinute, 60_000);
  return () => limiter.attempt("messages") > 0;
};
