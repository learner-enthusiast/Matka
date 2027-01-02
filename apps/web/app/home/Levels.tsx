"use client";
import { useId, useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const levels = [
  {
    command: "matka-cli track",
    // The height of the water, in the units of the drawing.
    water: 66,
    title: "Only this machine",
    what: "Matka follows one session. Nothing leaves your machine.",
  },
  {
    command: "matka-cli share",
    water: 45,
    title: "State and events",
    what: "Your account sees when the agent works, waits or ends. Prompts, commands, file names and output are not sent.",
  },
  {
    command: "matka-cli remote",
    water: 24,
    title: "Questions too",
    what: "Your account also gets what the agent asks, so that you can answer. That can include a command or a file name.",
  },
] as const;
const body =
  "M31 12h38c-1 13 5 17 13 21 9 5 14 13 14 24 0 21-20 33-46 33S4 78 4 57c0-11 5-19 14-24 8-4 14-8 13-21Z";

/** How much of a session leaves the machine. Every choice fills the pot more. */
export function Levels() {
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".water", {
          ...{ y: 90, duration: 1.1, ease: "power2.out", stagger: 0.3 },
          scrollTrigger: {
            trigger: list.current,
            start: "top 75%",
            once: true,
          },
        });
      });
    },
    { scope: list },
  );
  return (
    <ul ref={list} className="mt-14 grid gap-x-10 gap-y-14 md:grid-cols-3">
      {levels.map(({ command, water, title, what }, index) => (
        <li
          key={command}
          className="grid grid-cols-[6.5rem_1fr] gap-x-6 md:flex md:flex-col md:items-center md:text-center"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 100 92"
            className="row-span-3 w-full md:mb-7 md:w-52"
          >
            <clipPath id={`${id}${String(index)}`}>
              <path d={body} />
            </clipPath>
            <path d={body} className="fill-well" />
            <g clipPath={`url(#${id}${String(index)})`}>
              <path
                className="water fill-water"
                d={`M-20 ${String(water)}c10-4 20-4 30 0s20 4 30 0 20-4 30 0 20 4 30 0 20-4 30 0v200h-150Z`}
              />
            </g>
            <path
              d={body}
              fill="none"
              strokeWidth="2.5"
              className="stroke-foreground"
            />
            <rect
              x="24"
              y="5"
              width="52"
              height="8"
              rx="3"
              className="fill-foreground"
            />
          </svg>
          <h3 className="wide text-xl sm:text-2xl">{title}</h3>
          <code className="mt-2 w-fit text-base">{command}</code>
          <p className="mt-2 max-w-[38ch] leading-6 text-muted-foreground">
            {what}
          </p>
        </li>
      ))}
    </ul>
  );
}
