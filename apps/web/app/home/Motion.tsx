"use client";
import { useRef, type ReactNode } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/**
 * Moves the home page as it is scrolled. The parts say with a class or a data
 * attribute what they want. Without this, all of it simply stands there.
 */
export function Motion({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add(
        {
          moves: "(prefers-reduced-motion: no-preference)",
          wide: "(width >= 64rem) and (prefers-reduced-motion: no-preference)",
        },
        ({ conditions }) => {
          if (!conditions?.["moves"]) return;
          // Fonts change where things are.
          void document.fonts.ready.then(() => {
            ScrollTrigger.refresh();
          });
          const all = gsap.utils.selector(root);
          const each = (
            name: string,
            play: (find: gsap.utils.SelectorFunc, element: Element) => void,
          ) => {
            for (const element of all(name))
              play(gsap.utils.selector(element), element);
          };
          /** Plays once, when enough of the element can be seen. */
          const seen = (trigger: Element, start = "top 74%") =>
            gsap.timeline({ scrollTrigger: { trigger, start, once: true } });

          // Headings, word by word, and then what belongs to them.
          each("[data-head]", (find, element) => {
            const play = seen(element, "top 84%").from(find(".word > span"), {
              ...{ yPercent: 115, rotate: 5, duration: 0.8 },
              ...{ ease: "power4.out", stagger: 0.06 },
            });
            const rest = find("[data-lead]");
            if (rest.length)
              play.from(
                rest,
                { autoAlpha: 0, y: 22, duration: 0.6, ease: "power3.out" },
                "-=0.55",
              );
          });
          each("[data-rows]", (find, element) => {
            const play = seen(element, "top 88%").from(find("[data-row]"), {
              ...{ autoAlpha: 0, y: 28, duration: 0.55 },
              ...{ ease: "power3.out", stagger: 0.07 },
            });
            const ticks = find("[data-pop]");
            if (ticks.length)
              play.from(
                ticks,
                {
                  ...{ scale: 0, rotate: -50, duration: 0.55 },
                  ...{ ease: "back.out(2.6)", stagger: 0.035 },
                },
                "<0.2",
              );
          });

          // The names run past each other, as far as the page is scrolled.
          each(".names", (_, element) => {
            const back = element.matches("[data-back]");
            gsap.fromTo(
              element,
              { xPercent: back ? -38 : -4 },
              {
                ...{ xPercent: back ? -4 : -38, ease: "none" },
                scrollTrigger: {
                  ...{ trigger: element, start: "top bottom" },
                  ...{ end: "bottom top", scrub: 0.6 },
                },
              },
            );
          });
          // The panels beside the pot are nearer than the pot.
          if (conditions["wide"])
            each("[data-depth]", (_, element) => {
              gsap.to(element, {
                ...{ y: Number(element.getAttribute("data-depth")) },
                ease: "none",
                scrollTrigger: {
                  ...{ trigger: element, start: "top 60%" },
                  ...{ end: "bottom top", scrub: 0.5 },
                },
              });
            });

          each(".list", (find, element) => {
            const waits = find("[data-tone=ask]");
            seen(element)
              .from(element, { autoAlpha: 0, y: 50, duration: 0.6 })
              .from(
                find("li"),
                {
                  ...{ autoAlpha: 0, x: -36, duration: 0.55 },
                  ...{ ease: "power3.out", stagger: 0.12 },
                },
                "<0.15",
              )
              .fromTo(
                waits,
                { backgroundColor: "rgba(255, 181, 36, 0)" },
                {
                  ...{ backgroundColor: "rgba(255, 181, 36, 0.2)" },
                  ...{ duration: 0.4, repeat: 3, yoyo: true },
                  clearProps: "backgroundColor",
                },
              );
          });
          each(".talk", (find, element) => {
            const play = seen(element);
            find("p").forEach((bubble, index) => {
              play.from(
                bubble,
                {
                  ...{ autoAlpha: 0, scale: 0.3, duration: 0.6 },
                  transformOrigin: index % 2 ? "100% 100%" : "0% 100%",
                  ease: "back.out(1.8)",
                },
                index * 0.55,
              );
            });
          });
          each(".phone", (find, element) => {
            seen(element)
              .from(element, { y: 140, duration: 0.9, ease: "back.out(1.3)" })
              .from(
                find("dd > span"),
                {
                  ...{ clipPath: "inset(0 100% 0 0)", duration: 0.45 },
                  ...{ ease: "steps(9)", stagger: 0.4 },
                },
                "-=0.25",
              )
              .to(find(".press"), {
                ...{ scale: 0.92, duration: 0.12, repeat: 1, yoyo: true },
              })
              .from(
                find(".sent"),
                { autoAlpha: 0, yPercent: 60, duration: 0.45 },
                ">-0.05",
              )
              .to(find(".press > :first-child"), { autoAlpha: 0 }, "<");
          });
          each(".shell-demo", (find, element) => {
            const typed = find("[data-typed]");
            const answers = find("[data-said]");
            const play = seen(element).from(element, {
              ...{ autoAlpha: 0, y: 50, duration: 0.6 },
            });
            typed.forEach((line, index) => {
              play.from(line, {
                clipPath: "inset(0 100% 0 0)",
                duration: 0.9,
                ease: `steps(${String(line.textContent.length)})`,
              });
              const said = answers[index];
              if (said)
                play.from(said, { autoAlpha: 0, duration: 0.01 }, "+=0.3");
              if (said && index === 0)
                play
                  .to(element, {
                    ...{ x: 7, duration: 0.06, repeat: 5, yoyo: true },
                  })
                  .from(find("[data-cut]"), {
                    ...{ scaleX: 0, duration: 0.5, ease: "power3.inOut" },
                  });
            });
          });

          // The cat climbs onto the edge, and is asleep at once.
          each(".climbs", (find, element) => {
            seen(element, "top 92%").from(find("svg"), {
              ...{ yPercent: 105, duration: 1.1, ease: "back.out(1.4)" },
            });
          });
        },
      );
    },
    { scope: root },
  );
  return <div ref={root}>{children}</div>;
}
