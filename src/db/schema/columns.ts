/** Column helpers every table uses. Functions, not consts: they are hoisted, so sections that import each other in a cycle can still call them. */
import { timestamp, uuid } from "drizzle-orm/pg-core";
import { companies } from "./company";

export function id() {
  return uuid("id").primaryKey().defaultRandom();
}

export function companyId() {
  return uuid("company_id")
    .notNull()
    .references(() => companies.id, { onDelete: "cascade" });
}

export function createdAt() {
  return timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
}
