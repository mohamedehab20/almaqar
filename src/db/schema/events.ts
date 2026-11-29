/** Events, agents, academy. */
import { integer, jsonb, pgTable, primaryKey, text, timestamp, uuid, index } from "drizzle-orm/pg-core";
import type { Localized } from "../../lib/localized";
import { companyId, createdAt, id } from "./columns";
import { members } from "./company";
import { agentKind, agentStatus, eventSeverity, eventSource } from "./enums";

/** Append-only activity log (no update/delete policies) */
export const events = pgTable(
  "events",
  {
    id: id(),
    companyId: companyId(),
    type: text("type").notNull(),
    source: eventSource("source").notNull(),
    severity: eventSeverity("severity").notNull().default("info"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    /** Member who did it (null for the system, automations and client portal users) */
    actorId: uuid("actor_id").references(() => members.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("events_company_created_idx").on(t.companyId, t.createdAt), index("events_actor_id_idx").on(t.actorId)],
);



export const agents = pgTable("agents", {
  id: id(),
  companyId: companyId(),
  kind: agentKind("kind").notNull(),
  name: jsonb("name").$type<Localized>().notNull(),
  role: jsonb("role").$type<Localized>(),
  description: jsonb("description").$type<Localized>(),
  skills: jsonb("skills").$type<Localized[]>().notNull().default([]),
  area: jsonb("area").$type<Localized>(),
  status: agentStatus("status").notNull().default("active"),
  tasksDone: integer("tasks_done").notNull().default(0),
  queue: integer("queue").notNull().default(0),
  createdAt: createdAt(),
}, (t) => [index("agents_company_id_idx").on(t.companyId)]);



/** Course content stays in code (src/modules/academy/mock.ts); only progress is stored. */
export const lessonProgress = pgTable(
  "lesson_progress",
  {
    userId: text("user_id").notNull(),
    lessonId: text("lesson_id").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.lessonId] })],
);
