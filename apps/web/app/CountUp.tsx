"use client";
import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

gsap.registerPlugin(useGSAP);

/** A number that runs from what it was to what it is. */
export function CountUp({ value }: { value: number }) {
  const element = useRef<HTMLSpanElement>(null);
  const last = useRef(0);
  useGSAP(
    () => {
      const from = { value: last.current };
      last.current = value;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      gsap.to(from, {
        ...{ value, duration: 0.9, ease: "power3.out" },
        onUpdate: () => {
          if (element.current)
            element.current.textContent = Math.round(
              from.value,
            ).toLocaleString();
        },
      });
    },
    { dependencies: [value] },
  );
  return <span ref={element}>{value.toLocaleString()}</span>;
}
