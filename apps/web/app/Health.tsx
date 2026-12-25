"use client";
import { useState } from "react";
import { createClient } from "@matka/trpc/client";
import { trpcUrl } from "../lib/config";
import { Button } from "./ui";

const client = createClient(trpcUrl);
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
      <Button
        className="w-full"
        disabled={pending}
        onClick={() => void check()}
      >
        Check server
      </Button>
      <p
        className="text-body leading-5 text-muted-foreground [&:not(:empty)]:mt-3"
        role="status"
      >
        {message}
      </p>
    </section>
  );
}
