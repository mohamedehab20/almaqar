/** Approvals. */
import { sql } from "drizzle-orm";
import { check, date, jsonb, pgTable, text, timestamp, uuid, index } from "drizzle-orm/pg-core";
import { companyId, createdAt, id } from "./columns";
import { members } from "./company";
import { StoredFile, approvalKind, approvalStatus } from "./enums";

/** Someone asks a specific colleague to approve an action or a position, with files as evidence. */
export const approvalRequests = pgTable(
  "approval_requests",
  {
    id: id(),
    companyId: companyId(),
    requesterId: uuid("requester_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    approverId: uuid("approver_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    kind: approvalKind("kind").notNull().default("action"),
    title: text("title").notNull(),
    details: text("details"),
    dueOn: date("due_on"),
    attachments: jsonb("attachments").$type<StoredFile[]>().notNull().default([]),
    status: approvalStatus("status").notNull().default("pending"),
    decisionNote: text("decision_note"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("approval_requests_company_created_idx").on(t.companyId, t.createdAt),
    index("approval_requests_requester_id_idx").on(t.requesterId),
    index("approval_requests_approver_id_idx").on(t.approverId),
    check("approval_requests_not_self", sql`${t.requesterId} <> ${t.approverId}`),
  ],
);
