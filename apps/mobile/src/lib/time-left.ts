import { useEffect, useState } from "react";
import type { InterventionView } from "@matka/protocol";

/** Counts down by the server's clock, whatever this phone's says. */
export function useTimeLeft({
  expiresAt,
  now,
}: Pick<InterventionView, "expiresAt" | "now">): number {
  const left = Date.parse(expiresAt) - Date.parse(now);
  const [start, setStart] = useState({ now, at: Date.now() });
  const [time, setTime] = useState(start.at);
  if (start.now !== now) setStart({ now, at: Date.now() });
  useEffect(() => {
    const timer = setInterval(() => {
      setTime(Date.now());
    }, 1_000);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return left - Math.max(0, time - start.at);
}
