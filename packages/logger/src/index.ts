type Event =
  | "listening"
  | "invalid configuration"
  | "listener failed"
  | "request failed"
  | "stopping"
  | "shutdown failed";
export function log(event: Event, metadata: { port?: number } = {}) {
  const { port } = metadata;
  const safePort =
    typeof port === "number" &&
    Number.isInteger(port) &&
    port > 0 &&
    port <= 65535
      ? port
      : undefined;
  process.stdout.write(JSON.stringify({ event, port: safePort }) + "\n");
}
