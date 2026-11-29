/**
 * One transaction per page (development-almaqar/05-decisions.md): the company context the shell and the
 * rooms share, the room loaders, and `optional()` keeping a transaction usable after a failed read.
 */
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { sql } from "drizzle-orm";
import { optional } from "../../src/server/context";
import { getCompanyContext } from "@/modules/company/context";
import { getEmployeesRoom } from "../../src/modules/hr/service";
import { getMarketingRoom } from "../../src/modules/marketing/room";
import { getSalesRoom } from "../../src/modules/sales/service";
import { createTestDb, L, user } from "./setup";
import * as companySvc from "@/modules/company/service";

let t: Awaited<ReturnType<typeof createTestDb>>;
let companyId: string;
const owner = user("owner@rooms.test");
const staff = user("staff@rooms.test");
const outsider = user("outsider@rooms.test");

before(async () => {
  t = await createTestDb();
  companyId = await t.as(owner, async ({ tx }) => {
    const res = await tx.execute(sql`select public.create_company(${"rooms"}, ${"ROOM1"}, ${JSON.stringify(L("Co"))}::jsonb, ${JSON.stringify(L("Owner"))}::jsonb) as id`);
    return (res as unknown as { rows: { id: string }[] }).rows[0].id;
  });
  await t.as(owner, (ctx) => companySvc.inviteMember(ctx, { companyId, email: staff.email!, name: L("Staff") }));
  await t.as(staff, ({ tx }) => tx.execute(sql`select public.claim_invites()`));
});

test("optional(): a failed read returns the fallback and the transaction keeps working", async () => {
  const after = await t.as(owner, async (ctx) => {
    const failed = await optional(ctx, "fallback", async (c) => {
      await c.tx.execute(sql`select * from table_that_does_not_exist`);
      return "unreachable";
    });
    assert.equal(failed, "fallback");
    // Without the savepoint, Postgres would refuse this: "current transaction is aborted"
    return ctx.tx.execute(sql`select 1 as one`);
  });
  assert.ok(after, "the next query in the same transaction still ran");
});

test("company context: company, me, permissions, room access and time zone in one read", async () => {
  const mine = await t.as(owner, (ctx) => getCompanyContext(ctx, "rooms"));
  assert.ok(mine);
  assert.equal(mine.company.id, companyId);
  assert.equal(mine.me.role, "owner");
  assert.equal(mine.permissions.owner, true);
  assert.equal(mine.access.owner, true);
  assert.ok(mine.access.rooms.length > 0, "the owner may open rooms");
  assert.equal(typeof mine.timeZone, "string");

  const theirs = await t.as(staff, (ctx) => getCompanyContext(ctx, "rooms"));
  assert.ok(theirs);
  assert.equal(theirs.permissions.owner, false);
  assert.ok(theirs.access.rooms.length < mine.access.rooms.length, "an employee sees fewer rooms than the owner");
});

test("company context: null for an outsider (RLS hides the company: the layout shows 404) and for an unknown slug", async () => {
  assert.equal(await t.as(outsider, (ctx) => getCompanyContext(ctx, "rooms")), null);
  assert.equal(await t.as(owner, (ctx) => getCompanyContext(ctx, "no-such-company")), null);
});

test("room loaders run in one transaction and return the room's shape", async () => {
  const ownerContext = (await t.as(owner, (ctx) => getCompanyContext(ctx, "rooms")))!;
  const marketing = await t.as(owner, (ctx) => getMarketingRoom(ctx, companyId, ownerContext.permissions));
  assert.deepEqual(Object.keys(marketing.data).sort(), ["accounts", "briefs", "budgets", "campaigns", "channels", "clients", "ideas"]);
  assert.ok(marketing.profitability, "the owner sees client profitability");
  assert.ok(marketing.profitSettings, "and its settings");

  const staffContext = (await t.as(staff, (ctx) => getCompanyContext(ctx, "rooms")))!;
  const asStaff = await t.as(staff, (ctx) => getMarketingRoom(ctx, companyId, staffContext.permissions));
  assert.equal(asStaff.profitability, null, "an employee without profitability.view does not");
  assert.equal(asStaff.profitSettings, null);

  const sales = await t.as(owner, (ctx) => getSalesRoom(ctx, companyId));
  assert.deepEqual(sales, { orders: [], suppliers: [], clients: [] });

  const employees = await t.as(owner, (ctx) => getEmployeesRoom(ctx, companyId));
  assert.equal(employees.employees.length, 2);
  assert.ok(employees.roles.length > 0);
});
