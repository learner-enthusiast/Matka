import { relations } from "drizzle-orm";
import { approvalAudit, pendingInputs } from "./approvals.ts";
import { deviceAuthRequests } from "./device-auth.ts";
import { deviceCredentials, devices } from "./devices.ts";
import {
  notificationDeliveries,
  notifications,
  pushTokens,
} from "./notifications.ts";
import { notificationPreferences, userPreferences } from "./preferences.ts";
import { events, sessions } from "./sessions.ts";
import { transcriptEntries, toolExecutions } from "./transcripts.ts";
import { users } from "./users.ts";

export const usersRelations = relations(users, ({ many, one }) => ({
  devices: many(devices),
  notificationPreferences: one(notificationPreferences),
  userPreferences: one(userPreferences),
  notifications: many(notifications),
  pushTokens: many(pushTokens),
}));

export const devicesRelations = relations(devices, ({ one, many }) => ({
  user: one(users, { fields: [devices.userId], references: [users.id] }),
  credentials: many(deviceCredentials),
  sessions: many(sessions),
}));

export const deviceCredentialsRelations = relations(
  deviceCredentials,
  ({ one }) => ({
    device: one(devices, {
      fields: [deviceCredentials.deviceId],
      references: [devices.id],
    }),
  }),
);

export const deviceAuthRequestsRelations = relations(
  deviceAuthRequests,
  ({ one }) => ({
    approvedByUser: one(users, {
      fields: [deviceAuthRequests.approvedByUserId],
      references: [users.id],
    }),
    device: one(devices, {
      fields: [deviceAuthRequests.deviceId],
      references: [devices.id],
    }),
  }),
);

export const sessionsRelations = relations(sessions, ({ one, many }) => ({
  device: one(devices, {
    fields: [sessions.deviceId],
    references: [devices.id],
  }),
  events: many(events),
  transcriptEntries: many(transcriptEntries),
  toolExecutions: many(toolExecutions),
  pendingInputs: many(pendingInputs),
}));

export const eventsRelations = relations(events, ({ one }) => ({
  session: one(sessions, {
    fields: [events.sessionId],
    references: [sessions.id],
  }),
}));

export const transcriptEntriesRelations = relations(
  transcriptEntries,
  ({ one }) => ({
    session: one(sessions, {
      fields: [transcriptEntries.sessionId],
      references: [sessions.id],
    }),
    parent: one(transcriptEntries, {
      fields: [transcriptEntries.parentEntryId],
      references: [transcriptEntries.id],
    }),
  }),
);

export const toolExecutionsRelations = relations(toolExecutions, ({ one }) => ({
  session: one(sessions, {
    fields: [toolExecutions.sessionId],
    references: [sessions.id],
  }),
  parent: one(toolExecutions, {
    fields: [toolExecutions.parentExecutionId],
    references: [toolExecutions.id],
  }),
  outputEntry: one(transcriptEntries, {
    fields: [toolExecutions.outputEntryId],
    references: [transcriptEntries.id],
  }),
}));

export const pendingInputsRelations = relations(
  pendingInputs,
  ({ one, many }) => ({
    session: one(sessions, {
      fields: [pendingInputs.sessionId],
      references: [sessions.id],
    }),
    answeredByUser: one(users, {
      fields: [pendingInputs.answeredByUserId],
      references: [users.id],
    }),
    toolExecution: one(toolExecutions, {
      fields: [pendingInputs.toolExecutionId],
      references: [toolExecutions.id],
    }),
    auditEntries: many(approvalAudit),
  }),
);

export const approvalAuditRelations = relations(approvalAudit, ({ one }) => ({
  pendingInput: one(pendingInputs, {
    fields: [approvalAudit.pendingInputId],
    references: [pendingInputs.id],
  }),
  actorUser: one(users, {
    fields: [approvalAudit.actorUserId],
    references: [users.id],
  }),
}));

export const notificationsRelations = relations(
  notifications,
  ({ one, many }) => ({
    user: one(users, {
      fields: [notifications.userId],
      references: [users.id],
    }),
    session: one(sessions, {
      fields: [notifications.sessionId],
      references: [sessions.id],
    }),
    device: one(devices, {
      fields: [notifications.deviceId],
      references: [devices.id],
    }),
    pendingInput: one(pendingInputs, {
      fields: [notifications.pendingInputId],
      references: [pendingInputs.id],
    }),
    event: one(events, {
      fields: [notifications.eventId],
      references: [events.id],
    }),
    deliveries: many(notificationDeliveries),
  }),
);

export const pushTokensRelations = relations(pushTokens, ({ one, many }) => ({
  user: one(users, { fields: [pushTokens.userId], references: [users.id] }),
  deliveries: many(notificationDeliveries),
}));

export const notificationDeliveriesRelations = relations(
  notificationDeliveries,
  ({ one }) => ({
    notification: one(notifications, {
      fields: [notificationDeliveries.notificationId],
      references: [notifications.id],
    }),
    pushToken: one(pushTokens, {
      fields: [notificationDeliveries.pushTokenId],
      references: [pushTokens.id],
    }),
  }),
);

export const notificationPreferencesRelations = relations(
  notificationPreferences,
  ({ one }) => ({
    user: one(users, {
      fields: [notificationPreferences.userId],
      references: [users.id],
    }),
  }),
);

export const userPreferencesRelations = relations(
  userPreferences,
  ({ one }) => ({
    user: one(users, {
      fields: [userPreferences.userId],
      references: [users.id],
    }),
  }),
);
