"use client";
import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const levels = [
  {
    command: "matka-cli track",
    color: "bg-foreground",
    reach: "w-[38%]",
    what: "Follows one session. Everything stays on your machine.",
  },
  {
    command: "matka-cli share",
    color: "bg-reply",
    reach: "w-[70%]",
    what: "Your account sees that session's state and events. Prompts, commands, file names and output are not sent.",
  },
  {
    command: "matka-cli remote",
    color: "bg-ask",
    reach: "w-full",
    what: "Your account also gets the agent's questions, so you can answer them.",
  },
] as const;

/** How far each choice lets a session travel. */
export function Reach() {
  const list = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".reach", {
          ...{ scaleX: 0, transformOrigin: "0% 50%", ease: "none" },
          stagger: 0.5,
          scrollTrigger: {
            ...{ trigger: list.current, start: "top 80%" },
            ...{ end: "bottom 65%", scrub: 0.5 },
          },
        });
      });
    },
    { scope: list },
  );
  return (
    <div ref={list} className="mt-10">
      <div
        aria-hidden="true"
        className="flex justify-between text-body text-muted-foreground"
      >
        <span>Your machine</span>
        <span>Your account</span>
      </div>
      <ul>
        {levels.map(({ command, color, reach, what }) => (
          <li key={command} className="border-b border-border py-6">
            <div aria-hidden="true" className="h-2 rounded-full bg-input">
              <div className={`reach h-full rounded-full ${color} ${reach}`} />
            </div>
            <div className="mt-4 grid gap-1 sm:grid-cols-[14rem_1fr]">
              <h3 className="font-mono text-heading">{command}</h3>
              <p className="max-w-[62ch] text-base leading-6 text-muted-foreground">
                {what}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
