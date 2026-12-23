"use client";
import { useState } from "react";
import { createClient } from "@matka/trpc/client";

const client = createClient("http://127.0.0.1:4000/trpc");
export default function Health() {
  const [message, setMessage] = useState("");
  const pending = message === "Checking…";
  async function check() {
    setMessage("Checking…");
    try {
      const health = await client.health.query(undefined, {
        signal: AbortSignal.timeout(5000),
      });
      setMessage(
        health.status === "ok"
          ? "Local server is online."
          : "Unexpected server response.",
      );
    } catch {
      setMessage("Cannot reach the local server. It may be offline.");
    }
  }
  return (
    <section className="mt-6" aria-label="Local server">
      <button
        className="min-h-10 w-full cursor-pointer rounded-control bg-primary px-4 py-2 text-body font-medium text-primary-foreground transition-colors duration-(--duration-controls) enabled:hover:bg-primary-hover enabled:active:bg-primary-pressed focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-wait disabled:bg-input disabled:text-foreground motion-reduce:transition-none forced-colors:border"
        disabled={pending}
        onClick={() => void check()}
      >
        Check server
      </button>
      <p
        className="text-body leading-5 text-muted-foreground [&:not(:empty)]:mt-3"
        role="status"
      >
        {message}
      </p>
    </section>
  );
}
