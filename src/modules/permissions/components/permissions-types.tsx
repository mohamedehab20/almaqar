/** The types the permissions screen's parts share. */

import { type PermissionKey } from "@/modules/permissions/catalog";
import { PermissionsOverview } from "./permissions-manager";

export type Role = PermissionsOverview["roles"][number];

export type MemberRow = PermissionsOverview["members"][number];

export type Department = PermissionsOverview["departments"][number];

/** null = every department; a list = only those */
export type Scope = string[] | null;

export type Override = { key: PermissionKey; effect: "grant" | "deny"; departmentIds: Scope };
