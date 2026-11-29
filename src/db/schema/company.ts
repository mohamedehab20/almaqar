/** Companies, members, invites and departments (the core every room depends on). */
import { type AnyPgColumn, boolean, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid, index } from "drizzle-orm/pg-core";
import type { Localized } from "../../lib/localized";
import { companyId, createdAt, id } from "./columns";
import { departmentColor, memberRole, presenceStatus } from "./enums";
import { roles } from "./permissions";

export const companies = pgTable("companies", {
  id: id(),
  slug: text("slug").notNull().unique(),
  /** Code employees type on the company login page */
  code: text("code").notNull().unique(),
  name: jsonb("name").$type<Localized>().notNull(),
  plan: text("plan").notNull().default("free"),
  /** Floor size in metres, e.g. { widthM: 18.5, depthM: 12.2 } */
  floor: jsonb("floor").$type<{ widthM: number; depthM: number }>(),
  createdAt: createdAt(),
});



export const departments = pgTable("departments", {
  id: id(),
  companyId: companyId(),
  name: jsonb("name").$type<Localized>().notNull(),
  color: departmentColor("color").notNull().default("blue"),
  /** A stopped department stays with its members but is not offered for new ones */
  active: boolean("active").notNull().default(true),
  managerId: uuid("manager_id").references((): AnyPgColumn => members.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("departments_company_id_idx").on(t.companyId), index("departments_manager_id_idx").on(t.managerId)]);



/**
 * The company's choice for each room of the HQ (hr, operations, marketing, …): on or off, and who runs it.
 * No row = on, no manager. Rooms still being built ("coming soon") cannot be turned on.
 */
export const companyRooms = pgTable(
  "company_rooms",
  {
    companyId: companyId(),
    room: text("room").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    managerId: uuid("manager_id").references((): AnyPgColumn => members.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.companyId, t.room] }), index("company_rooms_manager_id_idx").on(t.managerId)],
);



export const members = pgTable(
  "members",
  {
    id: id(),
    companyId: companyId(),
    /** Clerk user id (e.g. "user_2abc…") — null for an invited member who has not signed in yet */
    userId: text("user_id"),
    /** Invite address: an invited member is linked to the auth user with this email on first sign-in */
    email: text("email"),
    /** WhatsApp number the invite was sent to (international digits, e.g. 201012345678) */
    phone: text("phone"),
    /** "owner" marks the company owner (all permissions). Everyone else gets permissions from roleId + overrides. */
    role: memberRole("role").notNull().default("employee"),
    /** Permission role (roles table); null = no permissions beyond what overrides grant */
    roleId: uuid("role_id").references((): AnyPgColumn => roles.id, { onDelete: "set null" }),
    name: jsonb("name").$type<Localized>().notNull(),
    title: jsonb("title").$type<Localized>(),
    departmentId: uuid("department_id").references(() => departments.id, { onDelete: "set null" }),
    status: presenceStatus("status").notNull().default("offline"),
    currentTask: jsonb("current_task").$type<Localized>(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("members_company_user_idx").on(t.companyId, t.userId),
    index("members_user_idx").on(t.userId),
    index("members_department_id_idx").on(t.departmentId),
    index("members_role_id_idx").on(t.roleId),
  ],
);
