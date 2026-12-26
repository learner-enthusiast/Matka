import { AppError } from "@matka/core";
import { models, type MatkaDatabase } from "@matka/db";
import type {
  DecideInput,
  McpDevice,
  McpScope,
  SendMessageInput,
  TerminalInput,
} from "@matka/protocol";
import type { DeviceService } from "./device.service.ts";
import { scopeOf, type InterventionService } from "./intervention.service.ts";
import type { MessageService } from "./message.service.ts";
import type { ConnectionPrincipal } from "./principal.ts";
import type { SessionService } from "./session.service.ts";
import type { TerminalService } from "./terminal.service.ts";
import { RateLimiter } from "./utils/rate-limiter.ts";

type Services = {
  devices: Pick<DeviceService, "list">;
  sessions: SessionService;
  interventions: InterventionService;
  messages: MessageService;
  terminal: Pick<TerminalService, "log">;
};
type Page = { cursor?: string | undefined; limit: number };

/** Changes that one connection may ask for in a minute. */
export const WRITES_PER_MINUTE = 30;

/**
 * Everything a connected agent can do. Each call checks its scope and then
 * uses the same service as the dashboard, which limits it to the assigned
 * runs. Failed changes are recorded as well.
 */
export class McpService {
  private readonly db: MatkaDatabase;
  private readonly services: Services;
  private readonly writes = new RateLimiter(WRITES_PER_MINUTE, 60_000);
  constructor(db: MatkaDatabase, services: Services) {
    this.db = db;
    this.services = services;
  }

  private allow(by: ConnectionPrincipal, scope: McpScope) {
    if (!by.scopes.includes(scope))
      throw new AppError("FORBIDDEN", {
        publicMessage: `This connection lacks the permission ${scope}`,
      });
  }

  private async change<T>(
    by: ConnectionPrincipal,
    scope: McpScope,
    action: string,
    run: () => Promise<T>,
  ): Promise<T> {
    // Before anything is written, so refusals are limited as well.
    if (this.writes.attempt(by.connectionId))
      throw new AppError("RATE_LIMITED");
    try {
      this.allow(by, scope);
      return await run();
    } catch (error) {
      if (error instanceof AppError)
        // The target is left out, because the caller may not know it exists.
        await models.insertMcpAudit(this.db, {
          ...{ connectionId: by.connectionId, userId: by.userId, action },
          outcome: error.code.toLowerCase(),
          requestId: by.requestId,
        });
      throw error;
    }
  }

  connection(by: ConnectionPrincipal) {
    this.allow(by, "matka:connection:read");
    return {
      id: by.connectionId,
      name: by.name,
      scopes: [...by.scopes],
      expiresAt: by.expiresAt.toISOString(),
      /** A token proves the connection, not which agent session uses it. */
      callerSession: "unknown" as const,
    };
  }

  async devices(by: ConnectionPrincipal): Promise<{ items: McpDevice[] }> {
    this.allow(by, "matka:devices:read");
    const devices = await this.services.devices.list(by);
    return {
      items: devices.map(
        ({ id, name, os, lastSeenAt, revokedAt, connected }) => ({
          ...{ id, name, os, lastSeenAt, connected },
          revoked: revokedAt !== null,
        }),
      ),
    };
  }
  async device(by: ConnectionPrincipal, deviceId: string) {
    const found = (await this.devices(by)).items.find(
      ({ id }) => id === deviceId,
    );
    if (!found) throw new AppError("NOT_FOUND");
    return found;
  }

  async sessions(
    by: ConnectionPrincipal,
    input: Parameters<SessionService["list"]>[1],
  ) {
    this.allow(by, "matka:sessions:read");
    return this.services.sessions.list(by, input);
  }
  async session(by: ConnectionPrincipal, sessionId: string) {
    this.allow(by, "matka:sessions:read");
    return this.services.sessions.get(by, sessionId);
  }
  async progress(by: ConnectionPrincipal, sessionId: string) {
    this.allow(by, "matka:sessions:read");
    return this.services.sessions.progress(by, sessionId);
  }
  async events(by: ConnectionPrincipal, input: Page & { sessionId: string }) {
    this.allow(by, "matka:events:read");
    return this.services.sessions.events(by, input);
  }

  async log(by: ConnectionPrincipal, input: TerminalInput) {
    this.allow(by, "matka:logs:read");
    return this.services.terminal.log(by, input);
  }

  async inputs(
    by: ConnectionPrincipal,
    input: Page & { sessionId?: string | undefined },
  ) {
    this.allow(by, "matka:inputs:read");
    return this.services.interventions.list(by, { ...input, scope: "open" });
  }
  async input(by: ConnectionPrincipal, id: string) {
    this.allow(by, "matka:inputs:read");
    return this.services.interventions.get(by, id);
  }

  async answer(by: ConnectionPrincipal, input: DecideInput) {
    const scope = scopeOf(input.decision);
    const action =
      input.decision.kind === "permission"
        ? input.decision.action
        : input.decision.kind === "prompt"
          ? "prompt"
          : "reply";
    return this.change(by, scope, action, async () => {
      const result = await this.services.interventions.decide(by, input);
      await models.insertMcpAudit(this.db, {
        ...{ connectionId: by.connectionId, userId: by.userId, action },
        ...{ outcome: result.status, requestId: by.requestId },
        ...{ sessionId: input.sessionId, pendingInputId: input.id },
      });
      return result;
    });
  }
  async escalate(
    by: ConnectionPrincipal,
    target: { id: string; sessionId: string },
  ) {
    return this.change(by, "matka:inputs:escalate", "escalate", () =>
      this.services.interventions.escalate(by, target),
    );
  }

  async messages(by: ConnectionPrincipal, input: Page & { sessionId: string }) {
    this.allow(by, "matka:messages:read");
    return this.services.messages.list(by, input);
  }
  async message(by: ConnectionPrincipal, id: string) {
    this.allow(by, "matka:messages:read");
    return this.services.messages.get(by, id);
  }
  async receive(by: ConnectionPrincipal, sessionId: string) {
    return this.change(by, "matka:messages:read", "receive", () =>
      this.services.messages.receive(by, sessionId),
    );
  }
  async send(by: ConnectionPrincipal, input: SendMessageInput) {
    return this.change(by, "matka:messages:write", "send", () =>
      this.services.messages.send(by, input),
    );
  }
}
