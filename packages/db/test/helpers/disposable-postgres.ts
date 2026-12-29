import { randomUUID } from "node:crypto";
import pg from "pg";
import { connectDatabase } from "../../src/connection.ts";
import { runMigrations } from "../../src/migrate.ts";

export const APPLICATION_TABLES = [
  "users",
  "devices",
  "device_credentials",
  "device_auth_requests",
  "sessions",
  "events",
  "transcript_entries",
  "tool_executions",
  "pending_inputs",
  "approval_audit",
  "notifications",
  "push_tokens",
  "notification_preferences",
  "notification_deliveries",
  "user_preferences",
  "mcp_connections",
  "mcp_assignments",
  "session_message_consents",
  "session_messages",
  "mcp_audit",
  "device_commands",
] as const;

function postgresAdminUrl(connectionString: string): string {
  const url = new URL(connectionString);
  url.pathname = "/postgres";
  return url.toString();
}

function databaseUrl(connectionString: string, databaseName: string): string {
  const url = new URL(connectionString);
  url.pathname = `/${databaseName}`;
  return url.toString();
}

export type DisposablePostgres = {
  databaseName: string;
  connectionString: string;
  cleanup: () => Promise<void>;
};

export async function probePostgresAdmin(
  connectionString: string,
): Promise<boolean> {
  try {
    const client = new pg.Client({
      connectionString: postgresAdminUrl(connectionString),
    });
    await client.connect();
    await client.query("SELECT 1");
    await client.end();
    return true;
  } catch {
    return false;
  }
}

export async function createDisposablePostgres(
  baseConnectionString: string,
): Promise<DisposablePostgres> {
  const databaseName = `matka_test_${randomUUID().replace(/-/g, "")}`;
  const admin = new pg.Client({
    connectionString: postgresAdminUrl(baseConnectionString),
  });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE "${databaseName}"`);
  } finally {
    await admin.end();
  }

  const connectionString = databaseUrl(baseConnectionString, databaseName);
  const cleanup = async (): Promise<void> => {
    const dropper = new pg.Client({
      connectionString: postgresAdminUrl(baseConnectionString),
    });
    await dropper.connect();
    try {
      await dropper.query(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
        [databaseName],
      );
      await dropper.query(`DROP DATABASE IF EXISTS "${databaseName}"`);
    } finally {
      await dropper.end();
    }
  };

  return { databaseName, connectionString, cleanup };
}

export async function migrateDisposable(
  disposable: DisposablePostgres,
): Promise<void> {
  await runMigrations(disposable.connectionString);
}

export async function connectDisposable(disposable: DisposablePostgres) {
  return connectDatabase({
    connectionString: disposable.connectionString,
    maxRetries: 5,
    retryDelayMs: 200,
  });
}
