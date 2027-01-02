"use client";
import { useRef, type ReactNode } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/** Plays its parts marked `step` in order, once, when it comes into view. */
export function Scene({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const scene = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".step", {
          ...{ autoAlpha: 0, y: 8, duration: 0.35, ease: "power2.out" },
          stagger: 0.28,
          scrollTrigger: {
            trigger: scene.current,
            start: "top 78%",
            once: true,
          },
        });
      });
    },
    { scope: scene },
  );
  return (
    <div ref={scene} aria-hidden="true" className={className}>
      {children}
    </div>
  );
}
