import { randomUUID } from "node:crypto";
import { LINK_VERSION } from "@matka/protocol";
import { expect, it, vi } from "vitest";
import { speakLink } from "../src/realtime/device-link.ts";

type Services = Parameters<typeof speakLink>[1];
type Peer = Parameters<typeof speakLink>[0];

it("sends no command again whose receipt arrives while it is read", async () => {
  const id = randomUUID();
  const sent: { type: string }[] = [];
  const reads: ((delivery: unknown) => void)[] = [];
  const peer = {
    ...{ principal: {}, generation: randomUUID() },
    isCurrent: () => true,
    send: (frame: { type: string }) => sent.push(frame),
    fail: (error: unknown) => {
      throw error;
    },
  } as unknown as Peer;
  const services = {
    interventions: {
      deliver: () => new Promise((done) => reads.push(done)),
      report: () => Promise.resolve({ status: "recorded" }),
    },
    launches: { offer: () => undefined },
    batches: { connect: () => ({ close: () => undefined }) },
  } as unknown as Services;
  const logger = { info: () => undefined } as unknown as Parameters<
    typeof speakLink
  >[2];
  const speaker = speakLink(peer, services, logger);
  const command = { type: "command", command: { commandId: id } };
  const kinds = () => sent.map(({ type }) => type);

  speaker.notice(id, "intervention");
  await vi.waitFor(() => expect(reads).toHaveLength(1));
  // The notice of the relay, while the first one is still at work.
  speaker.notice(id, "intervention");
  reads[0]?.(command);
  await vi.waitFor(() => expect(reads).toHaveLength(2));
  expect(kinds()).toEqual(["command"]);
  const report = { v: 1, id, outcome: "received" };
  expect(
    speaker.receive({
      ...{ v: LINK_VERSION, type: "request", n: 1, call: "report" },
      body: report,
    }),
  ).toBe(true);
  await vi.waitFor(() => expect(kinds()).toEqual(["command", "result"]));
  // What it read is from before the receipt.
  reads[1]?.(command);
  await new Promise((done) => setTimeout(done, 20));
  expect(kinds()).toEqual(["command", "result"]);
  speaker.close();
});
