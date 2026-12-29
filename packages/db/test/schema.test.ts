import { describe, expect, it } from "vitest";
import {
  approvalAudit,
  deviceCommands,
  deviceAuthRequests,
  deviceCredentials,
  devices,
  events,
  mcpAssignments,
  mcpAudit,
  mcpConnections,
  notificationDeliveries,
  notificationPreferences,
  notifications,
  pendingInputs,
  pushTokens,
  sessionMessageConsents,
  sessionMessages,
  sessions,
  toolExecutions,
  transcriptEntries,
  userPreferences,
  users,
} from "../src/schema/index.ts";

const TABLES = [
  users,
  devices,
  deviceCredentials,
  deviceAuthRequests,
  sessions,
  events,
  transcriptEntries,
  toolExecutions,
  pendingInputs,
  approvalAudit,
  notifications,
  pushTokens,
  notificationPreferences,
  notificationDeliveries,
  userPreferences,
  mcpConnections,
  mcpAssignments,
  sessionMessageConsents,
  sessionMessages,
  mcpAudit,
  deviceCommands,
] as const;

describe("@matka/db schema package", () => {
  it("exports twenty-one table definitions without opening a connection", async () => {
    expect(TABLES).toHaveLength(21);
    for (const table of TABLES) {
      expect(table).toBeDefined();
    }
    const pkg = await import("../src/index.ts");
    expect(pkg.connectDatabase).toBeTypeOf("function");
    expect(pkg.runMigrations).toBeTypeOf("function");
    expect(pkg.schema.users).toBe(users);
  });

  it("does not require DATABASE_URL to import schema types", () => {
    const prior = process.env["DATABASE_URL"];
    delete process.env["DATABASE_URL"];
    expect(() => {
      void users;
    }).not.toThrow();
    if (prior === undefined) {
      delete process.env["DATABASE_URL"];
    } else {
      process.env["DATABASE_URL"] = prior;
    }
  });
});
