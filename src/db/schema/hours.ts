/** Working hours. */
import { sql } from "drizzle-orm";
import { check, integer, pgTable, text, timestamp, uniqueIndex, uuid, index } from "drizzle-orm/pg-core";
import { companyId, createdAt, id } from "./columns";
import { companies, members } from "./company";
import { workSessionSource } from "./enums";

/** One row per company: the working day ("HH:MM" local), break, grace for lateness and time zone. The weekend is leave_settings'. */
export const workSettings = pgTable("work_settings", {
  companyId: uuid("company_id").primaryKey().references(() => companies.id, { onDelete: "cascade" }),
  dayStart: text("day_start").notNull().default("09:00"),
  dayEnd: text("day_end").notNull().default("17:00"),
  breakMinutes: integer("break_minutes").notNull().default(60),
  graceMinutes: integer("grace_minutes").notNull().default(15),
  timeZone: text("time_zone").notNull().default("Africa/Cairo"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});



/** A stretch of work: from the clock-in button (timer, ended_at null while running) or entered by hand (manual). */
export const workSessions = pgTable(
  "work_sessions",
  {
    id: id(),
    companyId: companyId(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    source: workSessionSource("source").notNull().default("timer"),
    note: text("note"),
    createdById: uuid("created_by_id").references(() => members.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("work_sessions_company_started_idx").on(t.companyId, t.startedAt),
    index("work_sessions_member_started_idx").on(t.memberId, t.startedAt),
    index("work_sessions_created_by_id_idx").on(t.createdById),
    // At most one running session per person
    uniqueIndex("work_sessions_one_open_idx").on(t.memberId).where(sql`${t.endedAt} is null`),
    check("work_sessions_order", sql`${t.endedAt} is null or ${t.endedAt} > ${t.startedAt}`),
  ],
);
