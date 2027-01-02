"use client";
import { useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { cn } from "cn";
import { Button, State } from "../ui";
import { PotArt } from "./PotArt";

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

const others = [
  ["Codex", "workstation", "work", "Working"],
  ["Gemini CLI", "workstation", "work", "Working"],
  ["Cursor CLI", "laptop", "rest", "Idle"],
] as const;

/**
 * What Matka is for, as a small play. A question falls into the pot. You answer
 * it, and the answer goes back to the terminal. Everything stands still, and can
 * be used, for those who want no motion or have no JavaScript.
 */
export function Stage() {
  const [answer, setAnswer] = useState<Answer>();
  const scene = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const find = gsap.utils.selector(scene);
      const media = gsap.matchMedia();
      media.add(MOTION, () => {
        const [slip] = find(".slip");
        const [pot] = find(".vessel");
        const [card] = find(".question");
        const [asking] = find(".asking");
        if (!slip || !pot || !card || !asking) return;
        // The slip rests at the mouth of the pot, so all is measured from there.
        const terminal = between(slip, asking);
        const squash = (to: gsap.core.Timeline, at: string) =>
          to
            .to(
              pot,
              {
                ...{ scaleY: 0.95, scaleX: 1.025, duration: 0.1 },
                ease: "power2.out",
              },
              at,
            )
            .to(pot, {
              ...{ scaleY: 1, scaleX: 1, duration: 0.8 },
              ease: "elastic.out(1.1, 0.35)",
            });
        gsap.set(pot, { transformOrigin: "50% 100%" });
        const play = gsap.timeline();
        if (answer) {
          gsap.set(card, { autoAlpha: 1, animation: "none" });
          play
            .set(slip, { autoAlpha: 1, y: 120, x: 0 })
            .to(slip, { y: -110, duration: 0.4, ease: "power3.out" })
            .to(slip, { x: terminal.x, duration: 0.55, ease: "power1.inOut" })
            .to(slip, { y: terminal.y, duration: 0.55, ease: "power2.in" }, "<")
            .to(slip, { autoAlpha: 0, duration: 0.12 })
            .from(find(".reply"), {
              autoAlpha: 0,
              duration: 0.15,
              stagger: 0.4,
            });
          squash(play, "0.1");
          if (answer === "approved")
            find(".spark").forEach((spark) => {
              const far = gsap.utils.random(-260, 260);
              const time = gsap.utils.random(0.9, 1.5);
              play
                .set(spark, { autoAlpha: 1, x: 0, y: 40 }, 0.15)
                .to(
                  spark,
                  {
                    ...{ x: far, rotate: far * 2, ease: "none" },
                    duration: time,
                  },
                  0.15,
                )
                .to(
                  spark,
                  {
                    y: gsap.utils.random(-190, -60),
                    ...{ duration: time * 0.45, ease: "power2.out" },
                  },
                  0.15,
                )
                .to(
                  spark,
                  {
                    ...{ y: 170, duration: time * 0.55, ease: "power2.in" },
                    autoAlpha: 0,
                  },
                  0.15 + time * 0.45,
                );
            });
          return;
        }
        gsap.set(card, { animation: "none" });
        play
          .set(slip, { autoAlpha: 1, x: terminal.x, y: terminal.y }, 0.35)
          .from(slip, { scale: 0.6, duration: 0.2, ease: "back.out(2)" })
          .to(slip, { x: 0, duration: 0.6, ease: "power1.inOut" })
          .to(
            slip,
            {
              y: Math.min(-120, terminal.y - 40),
              duration: 0.35,
              ease: "power2.out",
            },
            "<",
          )
          .to(slip, { y: 130, duration: 0.3, ease: "power2.in" }, ">-0.02")
          .set(slip, { autoAlpha: 0 })
          .fromTo(
            card,
            { autoAlpha: 0, scale: 0.9, y: 16 },
            {
              autoAlpha: 1,
              scale: 1,
              y: 0,
              duration: 0.45,
              ease: "back.out(1.7)",
            },
            "-=0.05",
          );
        squash(play, "<");
      });
    },
    { scope: scene, dependencies: [answer], revertOnUpdate: true },
  );

  return (
    <div
      ref={scene}
      className="relative grid items-end gap-6 lg:grid-cols-[1fr_minmax(0,34rem)_1fr] lg:gap-0"
    >
      <div
        data-depth="-70"
        className="relative z-10 rounded-panel border border-border bg-well p-5 font-mono text-[0.875rem] leading-6 sm:min-h-64 lg:mb-20 lg:-mr-3 lg:self-end"
      >
        <p className="mb-3 font-sans text-caption text-muted-foreground">
          In the terminal on your laptop
        </p>
        <p>$ matka-cli run claude</p>
        <p className="mt-2">I need to apply the new migration.</p>
        <p className="asking mt-2 w-fit text-muted-foreground">
          Run this command?
        </p>
        <p>pnpm db:migrate</p>
        {answer ? (
          <>
            <p className="reply mt-2 text-reply">
              {answer === "approved"
                ? "Approved from the browser"
                : "Declined from the browser"}
            </p>
            <p className="reply">
              {answer === "approved"
                ? "4 migrations applied."
                : "I will leave the database as it is."}
            </p>
          </>
        ) : (
          <p className="mt-2 text-ask">Waiting for an answer</p>
        )}
      </div>

      <div className="relative mx-auto w-[30rem] max-w-none max-sm:-mx-12 max-sm:w-auto sm:w-[34rem]">
        {/* Behind the pot, so that it disappears into the mouth. */}
        <span
          aria-hidden="true"
          className={cn(
            "slip invisible absolute top-0 left-1/2 -ml-20 w-40 rounded-md px-3 py-2 text-center font-mono text-sm leading-5 font-semibold text-background",
            answer ? "bg-reply" : "bg-foreground",
          )}
        >
          {answer ?? "db:migrate?"}
        </span>
        {/* What splashes out of the pot after an approval. */}
        <span aria-hidden="true" className="absolute top-0 left-1/2">
          {Array.from({ length: 22 }, (_, index) => (
            <span
              key={index}
              className={cn(
                "spark invisible absolute size-3 rounded-[60%_0_60%_60%]",
                ["bg-reply", "bg-ask", "bg-foreground"][index % 3],
              )}
            />
          ))}
        </span>
        <div className="vessel relative">
          <PotArt className="h-auto w-full" />
          <div
            data-state={answer ? "answered" : "waiting"}
            className="question absolute inset-x-[15%] top-[29%] bottom-[16%] flex flex-col justify-center rounded-t-panel rounded-b-[3rem] bg-background p-4 pb-7 sm:p-8"
          >
            <p className="text-sm leading-5 text-muted-foreground">
              Claude Code on your laptop
            </p>
            <h2 className="mt-1 text-xl leading-7 font-bold">
              Run this command?
            </h2>
            <p className="mt-3 rounded-field bg-well px-3 py-2.5 font-mono text-sm leading-5">
              pnpm db:migrate
            </p>
            <div className="mt-4 flex min-h-10 flex-wrap items-center gap-2">
              {answer ? (
                <>
                  <State tone="reply" className="mr-auto font-semibold">
                    {answer === "approved"
                      ? "You approved it"
                      : "You declined it"}
                  </State>
                  <Button
                    variant="secondary"
                    size="sm"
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
      </div>

      <div
        data-depth="-120"
        className="relative z-10 hidden rounded-panel border border-border bg-card p-5 lg:mb-20 lg:-ml-3 lg:block"
      >
        <p className="text-caption text-muted-foreground">
          In your browser and on your phone
        </p>
        <ul className="mt-2 divide-y divide-border">
          <li className="py-3">
            <p className="font-semibold">
              Claude Code{" "}
              <span className="font-normal text-muted-foreground">
                on laptop
              </span>
            </p>
            <State
              tone={answer === "approved" ? "work" : answer ? "rest" : "ask"}
            >
              {answer === "approved"
                ? "Working"
                : answer
                  ? "Idle"
                  : "Waiting for you"}
            </State>
          </li>
          {others.map(([agent, machine, tone, state]) => (
            <li key={agent} className="py-3 last:pb-0">
              <p className="font-semibold">
                {agent}{" "}
                <span className="font-normal text-muted-foreground">
                  on {machine}
                </span>
              </p>
              <State tone={tone}>{state}</State>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
