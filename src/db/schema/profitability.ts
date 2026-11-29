/** Client profitability. */
import { sql } from "drizzle-orm";
import { check, date, integer, jsonb, numeric, pgTable, text, timestamp, uuid, index } from "drizzle-orm/pg-core";
import { clients } from "./clients";
import { companyId, createdAt, id } from "./columns";
import { companies, members } from "./company";
import { scheduleKind, scheduleStatus } from "./enums";
import { tasks } from "./operations";

/**
 * The company schedule (Operations room → «الجدولة»): meetings, appointments, trips outside the office and
 * interviews. Items linked to a client also count toward that client's profitability (unless cancelled).
 */
export const meetings = pgTable("meetings", {
  id: id(),
  companyId: companyId(),
  clientId: uuid("client_id").references(() => clients.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  durationMinutes: integer("duration_minutes").notNull(),
  kind: scheduleKind("kind").notNull().default("meeting"),
  status: scheduleStatus("status").notNull().default("scheduled"),
  /** A room, an address outside, or a meeting link */
  location: text("location"),
  organizerId: uuid("organizer_id").references(() => members.id, { onDelete: "set null" }),
  attendeeIds: uuid("attendee_ids").array().notNull().default([]),
  /** Who we meet outside the company (or the candidate) */
  contactName: text("contact_name"),
  contactPhone: text("contact_phone"),
  contactRole: text("contact_role"),
  purpose: text("purpose"),
  /** companyCar | ownCar | taxi | online | none */
  transport: text("transport"),
  notes: text("notes"),
  createdAt: createdAt(),
}, (t) => [
  index("meetings_company_id_idx").on(t.companyId),
  index("meetings_client_id_idx").on(t.clientId),
  index("meetings_organizer_id_idx").on(t.organizerId),
  index("meetings_company_starts_at_idx").on(t.companyId, t.startsAt),
  check("meetings_duration_positive", sql`${t.durationMinutes} > 0`),
]);



/** Invoices to clients: income per month (`period` = first day of the month billed) and payment delays */
export const invoices = pgTable("invoices", {
  id: id(),
  companyId: companyId(),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  period: date("period").notNull(),
  amount: numeric("amount", { mode: "number" }).notNull(),
  issuedOn: date("issued_on").notNull(),
  dueOn: date("due_on").notNull(),
  paidOn: date("paid_on"),
  createdAt: createdAt(),
}, (t) => [index("invoices_company_id_idx").on(t.companyId), index("invoices_client_id_idx").on(t.clientId), check("invoices_amount_positive", sql`${t.amount} >= 0`)]);



/** What the agency paid freelancers for a client's work */
export const freelancerPayments = pgTable("freelancer_payments", {
  id: id(),
  companyId: companyId(),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
  freelancer: text("freelancer").notNull(),
  amount: numeric("amount", { mode: "number" }).notNull(),
  paidOn: date("paid_on").notNull(),
  createdAt: createdAt(),
}, (t) => [index("freelancer_payments_company_id_idx").on(t.companyId), index("freelancer_payments_client_id_idx").on(t.clientId), index("freelancer_payments_task_id_idx").on(t.taskId), check("freelancer_payments_amount_positive", sql`${t.amount} >= 0`)]);



/** One row per company: standard time per task type, minutes per revision, and monthly costs for the internal hourly cost */
export const profitabilitySettings = pgTable("profitability_settings", {
  companyId: uuid("company_id").primaryKey().references(() => companies.id, { onDelete: "cascade" }),
  standardMinutes: jsonb("standard_minutes").$type<Record<string, number>>().notNull().default({}),
  revisionMinutes: integer("revision_minutes").notNull().default(30),
  monthlySalaries: numeric("monthly_salaries", { mode: "number" }).notNull().default(0),
  monthlyRent: numeric("monthly_rent", { mode: "number" }).notNull().default(0),
  monthlyTools: numeric("monthly_tools", { mode: "number" }).notNull().default(0),
  monthlyHours: numeric("monthly_hours", { mode: "number" }).notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
