/** Permissions. */
import { jsonb, pgEnum, pgTable, primaryKey, text, uniqueIndex, uuid, index } from "drizzle-orm/pg-core";
import type { Localized } from "../../lib/localized";
import { companyId, createdAt, id } from "./columns";
import { members } from "./company";

export const permissionEffect = pgEnum("permission_effect", ["grant", "deny"]);



/**
 * A permission role the owner defines (e.g. "Sales manager"). system_key marks the two default roles of
 * every company ("admin", "employee"): renamable, not deletable.
 */
export const roles = pgTable(
  "roles",
  {
    id: id(),
    companyId: companyId(),
    name: jsonb("name").$type<Localized>().notNull(),
    systemKey: text("system_key"),
    createdAt: createdAt(),
  },
  (t) => [index("roles_company_id_idx").on(t.companyId), uniqueIndex("roles_company_system_key_idx").on(t.companyId, t.systemKey)],
);



/** One permission of a role. departmentIds: null = every department; otherwise only those (scoped permissions). */
export const rolePermissions = pgTable(
  "role_permissions",
  {
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permission: text("permission").notNull(),
    departmentIds: uuid("department_ids").array(),
  },
  (t) => [primaryKey({ columns: [t.roleId, t.permission] })],
);



/** Per-member exception on top of the role: grant or deny one permission (optionally for some departments). */
export const memberPermissionOverrides = pgTable(
  "member_permission_overrides",
  {
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    permission: text("permission").notNull(),
    effect: permissionEffect("effect").notNull(),
    departmentIds: uuid("department_ids").array(),
  },
  (t) => [primaryKey({ columns: [t.memberId, t.permission] })],
);
