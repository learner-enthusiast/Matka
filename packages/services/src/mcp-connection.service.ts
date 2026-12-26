import { AppError } from "@matka/core";
import {
  models,
  type DatabaseExecutor,
  type MatkaDatabase,
  type McpAuditDetails,
  type McpConnectionRow,
} from "@matka/db";
import {
  MAX_CONNECTIONS,
  MCP_CALLBACK_PORT,
  mcpScopeSchema,
  type ConnectionView,
  type CreateConnectionInput,
  type McpAccess,
  type McpAuditEntry,
  type McpScope,
  type UpdateConnectionInput,
} from "@matka/protocol";
import type {
  ConnectionPrincipal,
  EndedConnection,
  OAuthClients,
  OAuthVerifier,
  VerifiedOAuthToken,
} from "./principal.ts";
import { decodePosition, encodePosition, paginate } from "./utils/cursor.ts";

const knownScopes = (scopes: readonly string[]): McpScope[] =>
  scopes.flatMap((scope) => mcpScopeSchema.safeParse(scope).data ?? []);

/** On the agent's own machine, because it opened the browser there. */
const redirectUris = [
  `http://localhost:${String(MCP_CALLBACK_PORT)}/callback`,
  `http://127.0.0.1:${String(MCP_CALLBACK_PORT)}/callback`,
  // Any port, as RFC 8252 describes it.
  "http://127.0.0.1/callback",
];
/** `result` says what a failure left behind. */
const atProvider = <T>(change: Promise<T>, result: string): Promise<T> =>
  change.catch((cause: unknown) => {
    throw new AppError("AUTH_UNAVAILABLE", {
      cause,
      publicMessage: `The sign-in provider did not accept this. ${result}. Try again`,
    });
  });

type Assignment = Awaited<ReturnType<typeof models.listAssignments>>[number];
function toView(
  {
    connection,
    state,
  }: Awaited<ReturnType<typeof models.listConnections>>[number],
  assignments: readonly Assignment[],
): ConnectionView {
  const own = assignments.filter(
    ({ connectionId }) => connectionId === connection.id,
  );
  return {
    id: connection.id,
    name: connection.name,
    clientKind: connection.clientKind,
    oauthClientId: connection.oauthClientId,
    scopes: knownScopes(connection.scopes),
    state,
    access: {
      allDevices: connection.allDevices,
      devices: own.flatMap(({ deviceId, sessionId, futureRuns }) =>
        sessionId ? [] : [{ deviceId, futureRuns }],
      ),
      sessionIds: own.flatMap(({ sessionId }) => sessionId ?? []),
    },
    createdAt: connection.createdAt.toISOString(),
    expiresAt: connection.expiresAt.toISOString(),
    lastUsedAt: connection.lastUsedAt?.toISOString() ?? null,
    revokedAt: connection.revokedAt?.toISOString() ?? null,
  };
}

const toAuditEntry = ({
  audit,
  connectionName,
}: McpAuditDetails): McpAuditEntry => ({
  id: audit.id,
  at: audit.createdAt.toISOString(),
  connection: { id: audit.connectionId, name: connectionName },
  action: audit.action,
  outcome: audit.outcome,
  sessionId: audit.sessionId,
  interventionId: audit.pendingInputId,
  messageId: audit.messageId,
});

export type McpOptions = {
  verifier: OAuthVerifier;
  clients: OAuthClients;
  /** The address of the MCP endpoint, exactly as tokens must name it. */
  resource: string;
  /** Who issues the tokens. */
  issuer: string;
};

/**
 * Agents that a person connected. Every connection has an OAuth client of its
 * own, because a token names a client but no grant. So one can be revoked
 * without touching the others. See docs/mcp/adr-001-connections-and-schema.md.
 */
export class McpConnectionService {
  private readonly db: MatkaDatabase;
  private readonly clients: OAuthClients | undefined;
  private readonly verifier: OAuthVerifier | undefined;
  /** The address that agents connect to. Null when MCP is off. */
  private readonly resource: string | null;

  constructor(db: MatkaDatabase, options?: McpOptions) {
    this.db = db;
    this.clients = options?.clients;
    this.verifier = options?.verifier;
    this.resource = options?.resource ?? null;
  }

  private provider(): OAuthClients {
    if (!this.clients)
      throw new AppError("AUTH_UNAVAILABLE", {
        publicMessage: "This server does not offer MCP",
      });
    return this.clients;
  }

  /**
   * The grant behind an access token, if it is active now. Its scopes are
   * those that both the person and the token allow. Undefined for every token
   * that gives no access, without a reason. Only the person's own agent, with
   * a valid token, learns that its connection ended. Signing in again would
   * not help it.
   */
  async authenticate(
    accessToken: string,
    requestId?: string,
  ): Promise<ConnectionPrincipal | EndedConnection | undefined> {
    if (!this.verifier) throw new AppError("AUTH_UNAVAILABLE");
    let token: VerifiedOAuthToken | undefined;
    try {
      token = await this.verifier.verify(accessToken);
    } catch (error) {
      // Nothing is known about the token, so nobody gets in and the client may
      // try again. It must not throw its token away.
      throw new AppError("AUTH_UNAVAILABLE", { cause: error });
    }
    if (!token || token.expiresAt * 1000 <= Date.now()) return undefined;
    const { clientId, scopes, subject } = token;
    const userId = await models.findUserIdByClerkId(this.db, subject);
    if (!userId) return undefined;
    const client = { userId, oauthClientId: clientId };
    const row = await models.useConnection(this.db, client);
    if (!row) {
      const ended = await models.endedConnection(this.db, client);
      return ended && { kind: "ended", ended };
    }
    return {
      kind: "connection",
      ...{ connectionId: row.id, userId: row.userId, name: row.name },
      scopes: knownScopes(row.scopes).filter((scope) => scopes.includes(scope)),
      ...(requestId ? { requestId } : {}),
      expiresAt: row.expiresAt,
    };
  }

  // For people

  async list(userId: string) {
    const rows = await models.listConnections(this.db, userId);
    const assignments = await models.listAssignments(
      this.db,
      rows.map(({ connection }) => connection.id),
    );
    return {
      resource: this.resource,
      items: rows.map((row) => toView(row, assignments)),
    };
  }

  /** The same failure for unknown connections and other people's. */
  async get(userId: string, connectionId: string): Promise<ConnectionView> {
    const [row] = await models.listConnections(this.db, userId, connectionId);
    if (!row) throw new AppError("NOT_FOUND");
    return toView(row, await models.listAssignments(this.db, [connectionId]));
  }

  async create(
    userId: string,
    input: CreateConnectionInput,
  ): Promise<ConnectionView> {
    const { name, clientKind, scopes, access, expiresInDays } = input;
    const clients = this.provider();
    // Checked before anything is created at the provider, and again below.
    await this.assertRoom(this.db, userId);
    const client = await atProvider(
      clients.create({ name: `Matka: ${name}`, redirectUris, scopes }),
      "Nothing was created",
    );
    let row: McpConnectionRow;
    try {
      row = await this.db.transaction(async (tx) => {
        await models.lockConnections(tx, userId);
        await this.assertRoom(tx, userId);
        const row = await models.insertConnection(tx, {
          ...{ userId, name, clientKind, scopes },
          allDevices: access.allDevices,
          oauthClientId: client.clientId,
          oauthApplicationId: client.applicationId,
          ttlSeconds: expiresInDays * 86_400,
        });
        await this.assign(tx, { userId, connectionId: row.id }, access);
        await this.record(tx, row, "connect");
        return row;
      });
    } catch (error) {
      // Without a row in Matka the client can do nothing, but should not stay.
      await clients.remove(client.applicationId).catch(() => undefined);
      throw error;
    }
    return this.get(userId, row.id);
  }

  /**
   * Replaces scopes and assignments. A wider scope needs a new sign-in by the
   * agent, because its token does not have it yet.
   */
  async update(
    userId: string,
    { connectionId, scopes, access }: UpdateConnectionInput,
  ): Promise<ConnectionView> {
    const clients = this.provider();
    const { name, oauthApplicationId } = await this.db.transaction(
      async (tx) => {
        const connection = { userId, connectionId };
        const row = await models.lockActiveConnection(tx, connection);
        if (!row) throw new AppError("NOT_FOUND");
        await models.updateConnection(tx, connection, {
          ...{ scopes, allDevices: access.allDevices },
        });
        await this.assign(tx, connection, access);
        await this.record(tx, row, "change");
        return row;
      },
    );
    // After the commit, so that taking something away never waits for others.
    // Always, so that repeating a change repairs a failure here.
    await atProvider(
      clients.update(oauthApplicationId, { name: `Matka: ${name}`, scopes }),
      "Matka saved the change, but new permissions do not work yet",
    );
    return this.get(userId, connectionId);
  }

  /** Effective at the commit, whatever the provider does afterwards. */
  async revoke(
    userId: string,
    connectionId: string,
  ): Promise<{ status: "revoked"; provider: "removed" | "unconfirmed" }> {
    const row = await this.db.transaction(async (tx) => {
      const row = await models.revokeConnection(tx, { userId, connectionId });
      if (!row) throw new AppError("NOT_FOUND");
      await models.cancelMessages(tx, { connectionId });
      await this.record(tx, row, "revoke");
      return row;
    });
    const provider = await this.clients
      ?.remove(row.oauthApplicationId)
      .then(() => "removed" as const)
      .catch(() => undefined);
    return { status: "revoked", provider: provider ?? "unconfirmed" };
  }

  async audit(
    userId: string,
    { cursor, limit }: { cursor?: string | undefined; limit: number },
  ) {
    const rows = await models.listMcpAudit(this.db, userId, {
      after: decodePosition(cursor),
      limit: limit + 1,
    });
    return paginate(rows, limit, toAuditEntry, (row) =>
      encodePosition({ at: row.position, id: row.audit.id }),
    );
  }

  private async assertRoom(db: DatabaseExecutor, userId: string) {
    if ((await models.countActiveConnections(db, userId)) >= MAX_CONNECTIONS)
      throw new AppError("CONFLICT", {
        publicMessage: "Too many connected agents. Revoke one first",
      });
  }

  private record(
    tx: DatabaseExecutor,
    { id, userId }: McpConnectionRow,
    action: "connect" | "change" | "revoke",
  ) {
    return models.insertMcpAudit(tx, {
      ...{ connectionId: id, userId, action, outcome: "recorded" },
    });
  }

  /** Keeps what stays the same, so its time does not change. */
  private async assign(
    tx: DatabaseExecutor,
    { userId, connectionId }: { userId: string; connectionId: string },
    access: McpAccess,
  ) {
    const wantedDevices = new Map(
      access.devices.map(({ deviceId, futureRuns }) => [deviceId, futureRuns]),
    );
    const wantedRuns = new Set(access.sessionIds);
    const owned = await models.ownedTargets(tx, userId, {
      deviceIds: [...wantedDevices.keys()],
      sessionIds: [...wantedRuns],
    });
    // One answer for unknown targets and other people's.
    if (
      owned.machines.length !== wantedDevices.size ||
      owned.runs.length !== wantedRuns.size
    )
      throw new AppError("NOT_FOUND");
    const current = await models.listAssignments(tx, [connectionId]);
    const kept = current.filter(({ sessionId, deviceId, futureRuns }) =>
      sessionId
        ? wantedRuns.has(sessionId)
        : wantedDevices.get(deviceId) === futureRuns,
    );
    const isKept = (deviceId: string, sessionId: string | null) =>
      kept.some(
        (row) =>
          row.sessionId === sessionId &&
          (sessionId !== null || row.deviceId === deviceId),
      );
    await models.removeAssignments(
      tx,
      current.filter((row) => !kept.includes(row)).map(({ id }) => id),
    );
    const base = { userId, connectionId };
    await models.insertAssignments(tx, [
      ...[...wantedDevices]
        .filter(([deviceId]) => !isKept(deviceId, null))
        .map(([deviceId, futureRuns]) => ({
          ...{ ...base, deviceId, futureRuns, sessionId: null },
        })),
      ...owned.runs
        .filter((run) => !isKept(run.deviceId, run.sessionId))
        .map((run) => ({ ...base, ...run, futureRuns: false })),
    ]);
  }
}
