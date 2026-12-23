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
    <section aria-label="Local server">
      <button disabled={pending} onClick={() => void check()}>
        Check server
      </button>
      <p role="status">{message}</p>
    </section>
  );
}
