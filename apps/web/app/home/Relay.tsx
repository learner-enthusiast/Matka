"use client";
import { useRef, useState, type RefObject } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { Mark } from "@matka/welcome";
import { Button } from "../ui";

gsap.registerPlugin(useGSAP);
const MOTION = "(prefers-reduced-motion: no-preference)";
type Answer = "approved" | "declined";

/** From the middle of one element to the middle of another. */
function between(from: Element, to: Element) {
  const [a, b] = [from.getBoundingClientRect(), to.getBoundingClientRect()];
  return {
    x: b.left + b.width / 2 - (a.left + a.width / 2),
    y: b.top + b.height / 2 - (a.top + a.height / 2),
  };
}

/** Carries the drop from one side into the pot and out on the other. */
function carry(
  drop: RefObject<HTMLElement | null>,
  pot: RefObject<HTMLElement | null>,
  from: RefObject<HTMLElement | null>,
  to: RefObject<HTMLElement | null>,
) {
  const timeline = gsap.timeline();
  if (!drop.current || !pot.current || !from.current || !to.current)
    return timeline;
  // The drop rests in the middle of the pot, so everything is measured from it.
  const start = between(pot.current, from.current);
  const end = between(pot.current, to.current);
  const mouth = -pot.current.offsetHeight * 0.75;
  return timeline
    .set(drop.current, { ...start, scale: 1, autoAlpha: 1 })
    .to(drop.current, { x: 0, duration: 0.55, ease: "none" })
    .to(drop.current, { y: mouth, duration: 0.55, ease: "power2.out" }, "<")
    .to(drop.current, { y: 0, scale: 0.4, duration: 0.25, ease: "power2.in" })
    .set(drop.current, { autoAlpha: 0 })
    .to(pot.current, {
      ...{ scaleX: 1.12, scaleY: 0.88, transformOrigin: "50% 100%" },
      ...{ duration: 0.12, ease: "power2.out" },
    })
    .to(pot.current, {
      ...{ scaleX: 1, scaleY: 1, duration: 0.7, ease: "elastic.out(1, 0.4)" },
    })
    .set(drop.current, { autoAlpha: 1 }, "<")
    .to(drop.current, { y: mouth, scale: 1, duration: 0.25 }, "<")
    .to(drop.current, { ...end, duration: 0.5, ease: "power2.inOut" }, "<0.2")
    .to(drop.current, { autoAlpha: 0, scale: 2.5, duration: 0.2 });
}

/** One question of an agent on its way to a person, and the answer back. */
export function Relay() {
  const [answer, setAnswer] = useState<Answer>();
  const scene = useRef<HTMLDivElement>(null);
  const terminal = useRef<HTMLDivElement>(null);
  const pot = useRef<HTMLDivElement>(null);
  const drop = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add(MOTION, () => {
        if (answer) {
          // The first animation was undone, and with it what it revealed.
          gsap.set(card.current, { autoAlpha: 1 });
          carry(drop, pot, card, terminal).from(".reply", {
            ...{ autoAlpha: 0, duration: 0.2, stagger: 0.35 },
          });
        } else
          gsap
            .timeline({ delay: 0.5 })
            .add(carry(drop, pot, terminal, card))
            .fromTo(
              card.current,
              { autoAlpha: 0, scale: 0.96 },
              { autoAlpha: 1, scale: 1, duration: 0.3, ease: "back.out(1.6)" },
              "-=0.2",
            );
      });
    },
    { scope: scene, dependencies: [answer], revertOnUpdate: true },
  );

  return (
    <div
      ref={scene}
      className="grid items-center gap-8 lg:grid-cols-[1fr_auto_1fr] lg:gap-12"
    >
      <div
        ref={terminal}
        className="min-h-64 rounded-field border border-border bg-black p-5 font-mono text-body leading-6"
      >
        <p>$ matka-cli run claude</p>
        <p className="mt-3">I need to apply the new migration.</p>
        <p className="mt-3 text-muted-foreground">Run this command?</p>
        <p>pnpm db:migrate</p>
        {answer ? (
          <>
            <p className="reply mt-3 text-reply">
              {answer === "approved"
                ? "Approved from the browser"
                : "Declined from the browser"}
            </p>
            <p className="reply text-muted-foreground">
              {answer === "approved"
                ? "4 migrations applied."
                : "I will leave the database as it is."}
            </p>
          </>
        ) : (
          <p className="mt-3 text-ask">Waiting for an answer</p>
        )}
      </div>

      <div className="relative mx-auto h-24 w-24 lg:h-36 lg:w-36">
        <span
          ref={drop}
          aria-hidden="true"
          className={`invisible absolute top-1/2 left-1/2 -mt-2 -ml-2 size-4 rounded-full ${answer ? "bg-reply" : "bg-ask"}`}
        />
        <div ref={pot} className="h-full w-full">
          <Mark className="h-full w-full" cutout="stroke-background" />
        </div>
      </div>

      <div
        ref={card}
        className={`rounded-panel border bg-card p-6 shadow-panel transition-colors motion-safe:invisible ${answer ? "border-reply" : "border-ask"}`}
      >
        <p className="text-body text-muted-foreground">
          Claude Code on your laptop
        </p>
        <h2 className="mt-1 text-heading font-semibold tracking-tight">
          Run this command?
        </h2>
        <p className="mt-4 rounded-field bg-input p-3 font-mono text-body">
          pnpm db:migrate
        </p>
        <div className="mt-5 flex min-h-10 flex-wrap items-center gap-2">
          {answer ? (
            <>
              <p className="mr-auto text-body text-reply">
                {answer === "approved" ? "You approved it" : "You declined it"}
              </p>
              <Button
                variant="secondary"
                onClick={() => {
                  setAnswer(undefined);
                }}
              >
                Ask again
              </Button>
            </>
          ) : (
            <>
              <Button
                onClick={() => {
                  setAnswer("approved");
                }}
              >
                Approve
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setAnswer("declined");
                }}
              >
                Decline
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
