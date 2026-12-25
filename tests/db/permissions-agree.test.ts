/**
 * The permission rules live in two places: the database decides (private.has_permission, used by every
 * server check and RLS) and getMyPermissions (TypeScript) tells the screens what to show. These tests keep
 * them in agreement, and keep every key the code and the SQL use inside the catalog.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";
import { sql } from "drizzle-orm";
import { rowsOf } from "../../src/server/context";
import { getMyPermissions, type PermissionScope } from "../../src/server/permissions";
import * as company from "../../src/modules/company/service";
import * as hq from "../../src/modules/hq/service";
import * as permissions from "../../src/modules/permissions/service";
import { EMPLOYEE_DEFAULTS, PERMISSION_KEYS, SCOPED_KEYS, type PermissionKey } from "../../src/modules/permissions/catalog";
import { ROOM_VIEW } from "../../src/lib/rooms";
import { createTestDb, L, user } from "./setup";

let t: Awaited<ReturnType<typeof createTestDb>>;
let companyId = "";
const depts: string[] = [];
const owner = user("owner@agree.test");
const admin = user("admin@agree.test");
const staff = user("staff@agree.test");
const lead = user("lead@agree.test");
const people = { owner, admin, staff, lead };

before(async () => {
  t = await createTestDb();
  companyId = await t.as(owner, async ({ tx }) => {
    const res = await tx.execute(sql`select public.create_company('agree', 'AGRE1', ${JSON.stringify(L("Co"))}::jsonb, ${JSON.stringify(L("Owner"))}::jsonb) as id`);
    return (res as unknown as { rows: { id: string }[] }).rows[0].id;
  });
  await t.pg.query("UPDATE companies SET plan = 'pro' WHERE id = $1", [companyId]);
  for (const name of ["Sales", "Support"]) depts.push((await t.as(owner, (ctx) => company.createDepartment(ctx, { companyId, name: L(name) }))).id);
  const roles = (await t.as(owner, (ctx) => permissions.getPermissionsOverview(ctx, companyId))).roles;
  const adminRole = roles.find((r) => r.systemKey === "admin")!.id;
  const employeeRole = roles.find((r) => r.systemKey === "employee")!.id;

  await t.as(owner, (ctx) => company.inviteMember(ctx, { companyId, email: admin.email!, name: L("Admin"), roleId: adminRole }));
  await t.as(owner, (ctx) => company.inviteMember(ctx, { companyId, email: staff.email!, name: L("Staff"), departmentId: depts[0] }));
  await t.as(owner, (ctx) => company.inviteMember(ctx, { companyId, email: lead.email!, name: L("Lead"), departmentId: depts[1] }));
  const ids: Record<string, string> = {};
  for (const [name, who] of Object.entries({ admin, staff, lead })) {
    await t.as(who, ({ tx }) => tx.execute(sql`select public.claim_invites()`));
    ids[name] = (await t.as(who, (ctx) => hq.setMyStatus(ctx, { companyId, status: "available" }))).id;
  }
  // The lead: a custom role scoped to Sales, plus a scoped grant and a full deny as exceptions
  const custom = await t.as(owner, (ctx) => permissions.createRole(ctx, { companyId, name: L("Lead"), copyFromRoleId: employeeRole }));
  await t.as(owner, (ctx) =>
    permissions.setRolePermissions(ctx, {
      roleId: custom.id,
      permissions: [
        ...EMPLOYEE_DEFAULTS.map((key) => ({ key, departmentIds: null })),
        { key: "members.edit", departmentIds: [depts[0]] },
        { key: "tasks.manage", departmentIds: [depts[0]] },
        { key: "members.invite", departmentIds: null },
      ],
    }),
  );
  await t.as(owner, (ctx) => permissions.assignRole(ctx, { memberId: ids.lead, roleId: custom.id }));
  await t.as(owner, (ctx) =>
    permissions.setMemberOverrides(ctx, {
      memberId: ids.lead,
      overrides: [
        { key: "hours.manage", effect: "grant", departmentIds: [depts[1]] },
        // On top of what the role gives: Sales from the role plus Support, and every department plus Sales
        { key: "tasks.manage", effect: "grant", departmentIds: [depts[1]] },
        { key: "members.invite", effect: "grant", departmentIds: [depts[0]] },
        { key: "operations.create", effect: "deny", departmentIds: null },
      ],
    }),
  );
});

/** What getMyPermissions says about one key in one department (null = not about a department). */
const shows = (scope: PermissionScope | undefined, departmentId: string | null) =>
  scope === "all" ? true : Array.isArray(scope) ? departmentId !== null && scope.includes(departmentId) : false;

test("what the screens show (getMyPermissions) matches what the database decides (has_permission)", async () => {
  const mismatches: string[] = [];
  for (const [name, who] of Object.entries(people)) {
    const mine = await t.as(who, (ctx) => getMyPermissions(ctx, companyId));
    for (const key of PERMISSION_KEYS) {
      // Scoped keys are decided per department; the others for the company as a whole
      const places = SCOPED_KEYS.has(key) ? depts : [null];
      for (const dept of places) {
        const [row] = await t.as(who, async ({ tx }) =>
          rowsOf<{ ok: boolean }>(await tx.execute(sql`select private.has_permission(${companyId}::uuid, ${key}, ${dept}::uuid) as ok`)),
        );
        if (row.ok !== shows(mine.scopes[key], dept)) mismatches.push(`${name} ${key} ${dept ? `dept ${depts.indexOf(dept)}` : ""}: database ${row.ok}, screens ${!row.ok}`);
      }
    }
  }
  assert.deepEqual(mismatches, []);
});

test("every permission key used in the code and in the SQL exists in the catalog", () => {
  const catalog = new Set<string>(PERMISSION_KEYS);
  const used = new Map<string, string>();
  const scan = (dir: string, ext: RegExp, pattern: RegExp) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) scan(path, ext, pattern);
      else if (ext.test(entry.name)) for (const m of readFileSync(path, "utf8").matchAll(pattern)) used.set(m[1], path);
    }
  };
  scan("src", /\.tsx?$/, /(?:requirePermission|hasPermission)\(ctx, [^,]+, "([a-z_.]+)"/g);
  scan("drizzle", /\.sql$/, /has_permission\([^)]*?'([a-z_]+\.[a-z_]+)'/g);
  for (const key of Object.values(ROOM_VIEW)) used.set(key, "ROOM_VIEW");
  const unknown = [...used].filter(([key]) => !catalog.has(key)).map(([key, where]) => `${key} (${where})`);
  assert.deepEqual(unknown, [], "keys missing from the catalog");
  assert.ok(used.size > 20, `found ${used.size} keys in use`);
});

test("the catalog's keys are typed: a wrong key does not compile", () => {
  // @ts-expect-error — not a permission key
  const wrong: PermissionKey = "orders.delete_everything";
  assert.ok(wrong);
});
