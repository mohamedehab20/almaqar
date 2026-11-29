/** Leave. */
import { sql } from "drizzle-orm";
import { check, date, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, uuid, index } from "drizzle-orm/pg-core";
import { companyId, createdAt, id } from "./columns";
import { companies, members } from "./company";
import { leaveStatus, leaveType } from "./enums";

/** One row per company: yearly days per leave type (null = no limit) and the weekend days (0 = Sunday). */
export const leaveSettings = pgTable("leave_settings", {
  companyId: uuid("company_id").primaryKey().references(() => companies.id, { onDelete: "cascade" }),
  allowances: jsonb("allowances").$type<Partial<Record<string, number | null>>>().notNull().default({}),
  weekendDays: integer("weekend_days").array().notNull().default([5, 6]),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});



/** A per-employee allowance for one year and type, replacing the company default (null = no limit). */
export const leaveBalances = pgTable(
  "leave_balances",
  {
    companyId: companyId(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    year: integer("year").notNull(),
    type: leaveType("type").notNull(),
    allowance: numeric("allowance", { mode: "number" }),
  },
  (t) => [
    primaryKey({ columns: [t.memberId, t.year, t.type] }),
    index("leave_balances_company_id_idx").on(t.companyId),
    check("leave_balances_allowance_positive", sql`${t.allowance} is null or ${t.allowance} >= 0`),
  ],
);



/** A leave request. `days` = working days between the dates, computed by the server when it is made. */
export const leaveRequests = pgTable(
  "leave_requests",
  {
    id: id(),
    companyId: companyId(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    type: leaveType("type").notNull(),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on").notNull(),
    days: integer("days").notNull(),
    reason: text("reason"),
    status: leaveStatus("status").notNull().default("pending"),
    decidedById: uuid("decided_by_id").references(() => members.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decisionNote: text("decision_note"),
    createdAt: createdAt(),
  },
  (t) => [
    index("leave_requests_company_starts_on_idx").on(t.companyId, t.startsOn),
    index("leave_requests_member_id_idx").on(t.memberId),
    index("leave_requests_decided_by_id_idx").on(t.decidedById),
    check("leave_requests_dates", sql`${t.endsOn} >= ${t.startsOn}`),
    check("leave_requests_days_positive", sql`${t.days} > 0`),
  ],
);
