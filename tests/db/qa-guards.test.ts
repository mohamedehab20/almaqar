/**
 * Guards added after the QA review: nothing deletes money, no approval run is left with nobody to act on it, closed
 * rooms and partial denies hold on the server, files follow their room, and one person's leave is checked in turn.
 */
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { sql } from "drizzle-orm";
import * as automation from "../../src/modules/automation/service";
import * as clients from "../../src/modules/clients/service";
import * as companySvc from "../../src/modules/company/service";
import * as profit from "../../src/modules/profitability/service";
import * as approvals from "../../src/modules/approvals/service";
import * as leave from "../../src/modules/leave/service";
import * as permissions from "../../src/modules/permissions/service";
import { assertCanAccess } from "../../src/modules/files/access";
import { hasPermission } from "../../src/server/permissions";
import { toErrorCode } from "../../src/server/errors";
import { createTestDb, L, user } from "./setup";

let t: Awaited<ReturnType<typeof createTestDb>>;
const owner = user("owner@qa.test");
const other = user("owner@other.test");
let companyId = "";
let ownerId = "";
let staffId = "";
let strangerId = "";

const failsWith = async (expected: string, p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return assert.equal(toErrorCode(e), expected);
  }
  assert.fail(`expected ${expected}`);
};

const newCompany = (who: typeof owner, slug: string, code: string) =>
  t.as(who, async ({ tx }) => {
    const res = await tx.execute(sql`select public.create_company(${slug}, ${code}, ${JSON.stringify(L("Co"))}::jsonb, ${JSON.stringify(L("Owner"))}::jsonb) as id`);
    return (res as unknown as { rows: { id: string }[] }).rows[0].id;
  });

before(async () => {
  t = await createTestDb();
  companyId = await newCompany(owner, "qa", "QAQA1");
  await t.pg.query("UPDATE companies SET plan = 'pro' WHERE id = $1", [companyId]);
  ownerId = (await t.as(owner, (ctx) => companySvc.listMembers(ctx, companyId)))[0].id;
  const staff = await t.as(owner, (ctx) => companySvc.inviteMember(ctx, { companyId, email: "staff@qa.test", name: L("Staff") }));
  staffId = staff.id;
  const otherCompany = await newCompany(other, "other", "OTHR1");
  strangerId = (await t.as(other, (ctx) => companySvc.listMembers(ctx, otherCompany)))[0].id;
});

test("a client with invoices cannot be deleted (its money would vanish from past months); without them it can", async () => {
  const paying = await t.as(owner, (ctx) => clients.createPortalClient(ctx, { companyId, name: "Paying" }));
  await t.as(owner, (ctx) => profit.createInvoice(ctx, { clientId: paying, period: "2026-10", amount: 900, issuedOn: "2026-10-01", dueOn: "2026-10-15" }));
  await failsWith("conflict", t.as(owner, (ctx) => clients.deletePortalClient(ctx, { clientId: paying })));
  const invoices = await t.pg.query("SELECT 1 FROM invoices WHERE client_id = $1", [paying]);
  assert.equal(invoices.rows.length, 1, "the invoice is still there");

  const fresh = await t.as(owner, (ctx) => clients.createPortalClient(ctx, { companyId, name: "Fresh" }));
  await t.as(owner, (ctx) => clients.deletePortalClient(ctx, { clientId: fresh }));
});

test("a room turned off is closed to its actions, not only hidden; HR and the company stay", async () => {
  await t.pg.query("INSERT INTO company_rooms (company_id, room, enabled) VALUES ($1, 'marketing', false)", [companyId]);
  assert.equal(await t.as(owner, (ctx) => hasPermission(ctx, companyId, "ideas.manage")), false);
  assert.equal(await t.as(owner, (ctx) => hasPermission(ctx, companyId, "company.settings")), true);
  assert.equal(await t.as(owner, (ctx) => hasPermission(ctx, companyId, "leaves.manage")), true);
  await t.pg.query("UPDATE company_rooms SET enabled = true WHERE company_id = $1 AND room = 'marketing'", [companyId]);
  assert.equal(await t.as(owner, (ctx) => hasPermission(ctx, companyId, "ideas.manage")), true);
});

test("a deny for one department stops company-wide actions; the other departments still work", async () => {
  const lead = user("lead@qa.test");
  const sales = await t.as(owner, (ctx) => companySvc.createDepartment(ctx, { companyId, name: L("Sales") }));
  const design = await t.as(owner, (ctx) => companySvc.createDepartment(ctx, { companyId, name: L("Design") }));
  const member = await t.as(owner, (ctx) => companySvc.inviteMember(ctx, { companyId, email: "lead@qa.test", name: L("Lead"), departmentId: sales.id }));
  await t.as(lead, ({ tx }) => tx.execute(sql`select public.claim_invites()`));
  const role = await t.as(owner, (ctx) => permissions.createRole(ctx, { companyId, name: L("HR lead") }));
  await t.as(owner, (ctx) => permissions.setRolePermissions(ctx, { roleId: role.id, permissions: [{ key: "leaves.manage", departmentIds: null }] }));
  await t.as(owner, (ctx) => permissions.assignRole(ctx, { memberId: member.id, roleId: role.id }));
  const settings = { companyId, allowances: { annual: 21, casual: 6, sick: 15, unpaid: null }, weekendDays: [5, 6] };
  await t.as(lead, (ctx) => leave.saveLeaveSettings(ctx, settings));

  await t.as(owner, (ctx) => permissions.setMemberOverrides(ctx, { memberId: member.id, overrides: [{ key: "leaves.manage", effect: "deny", departmentIds: [design.id] }] }));
  await failsWith("forbidden", t.as(lead, (ctx) => leave.saveLeaveSettings(ctx, settings)));
  assert.equal(await t.as(lead, (ctx) => hasPermission(ctx, companyId, "leaves.manage", sales.id)), true, "Sales is still theirs");
  assert.equal(await t.as(lead, (ctx) => hasPermission(ctx, companyId, "leaves.manage", design.id)), false);
});

test("files: a member opens a folder only with its room's permission; approval files only the two people", async () => {
  const viewer = user("viewer@qa.test");
  const member = await t.as(owner, (ctx) => companySvc.inviteMember(ctx, { companyId, email: "viewer@qa.test", name: L("Viewer") }));
  await t.as(viewer, ({ tx }) => tx.execute(sql`select public.claim_invites()`));
  const contract = `${companyId}/contracts/1-contract.pdf`;
  await t.as(owner, (ctx) => assertCanAccess(ctx, contract, "read"));
  await t.as(viewer, (ctx) => assertCanAccess(ctx, contract, "read"));
  await t.as(owner, (ctx) => permissions.setMemberOverrides(ctx, { memberId: member.id, overrides: [{ key: "clients.view", effect: "deny", departmentIds: null }] }));
  await failsWith("not_found", t.as(viewer, (ctx) => assertCanAccess(ctx, contract, "read")));
  await failsWith("forbidden", t.as(viewer, (ctx) => assertCanAccess(ctx, contract, "delete")));
  await failsWith("not_found", t.as(viewer, (ctx) => assertCanAccess(ctx, `${companyId}/contracts/../notes/x`, "read")));
  await failsWith("not_found", t.as(other, (ctx) => assertCanAccess(ctx, contract, "read")));

  // An approval file: the requester and the approver, not a third member
  const file = { path: `${companyId}/approvals/2-quote.pdf`, name: "quote.pdf", size: 10, type: "application/pdf" };
  await t.as(viewer, (ctx) => assertCanAccess(ctx, file.path, "upload"));
  await t.as(viewer, (ctx) => approvals.requestApproval(ctx, { companyId, approverId: ownerId, kind: "action", title: "Chairs", attachments: [file] }));
  await t.as(viewer, (ctx) => assertCanAccess(ctx, file.path, "read"));
  await t.as(owner, (ctx) => assertCanAccess(ctx, file.path, "read"));
  const third = user("third@qa.test");
  await t.as(owner, (ctx) => companySvc.inviteMember(ctx, { companyId, email: "third@qa.test", name: L("Third") }));
  await t.as(third, ({ tx }) => tx.execute(sql`select public.claim_invites()`));
  await failsWith("not_found", t.as(third, (ctx) => assertCanAccess(ctx, file.path, "read")));
});

test("leave requests of one person are checked one at a time (no two overlapping requests at once)", async () => {
  const days = { companyId, type: "annual" as const, startsOn: "2027-03-01", endsOn: "2027-03-03" };
  const results = await Promise.allSettled([t.as(owner, (ctx) => leave.requestLeave(ctx, days)), t.as(owner, (ctx) => leave.requestLeave(ctx, days))]);
  assert.deepEqual(results.map((r) => r.status).sort(), ["fulfilled", "rejected"]);
});

test("a workflow step goes to a member of the company only", async () => {
  await failsWith("invalid", t.as(owner, (ctx) => automation.createWorkflow(ctx, { companyId, name: L("Bad"), steps: [{ title: L("s"), assigneeId: strangerId }] })));
});

test("while a run waits on a workflow: its steps keep their order and people, and it is not deleted", async () => {
  const wf = await t.as(owner, (ctx) =>
    automation.createWorkflow(ctx, {
      companyId,
      name: L("Three steps"),
      steps: [
        { title: L("Ask"), assigneeId: ownerId },
        { title: L("Check"), assigneeId: ownerId },
        { title: L("Approve"), assigneeId: staffId },
      ],
    }),
  );
  const run = await t.as(owner, (ctx) => automation.startOperation(ctx, { companyId, subject: L("Laptop"), workflowId: wf.id }));
  const shorter = wf.steps.slice(0, 1).map((s) => ({ id: s.id, title: s.title, assigneeId: s.assigneeId }));
  await failsWith("conflict", t.as(owner, (ctx) => automation.updateWorkflow(ctx, { workflowId: wf.id, steps: shorter })));
  await failsWith("conflict", t.as(owner, (ctx) => automation.deleteWorkflow(ctx, { workflowId: wf.id })));
  // Retitling a step is fine
  const retitled = wf.steps.map((s, i) => ({ id: s.id, title: i === 0 ? L("Request") : s.title, assigneeId: s.assigneeId }));
  await t.as(owner, (ctx) => automation.updateWorkflow(ctx, { workflowId: wf.id, steps: retitled }));
  // Someone with a step stays until it goes to someone else
  await failsWith("conflict", t.as(owner, (ctx) => companySvc.removeMember(ctx, { companyId, memberId: staffId })));
  // Once the run is over, the workflow may change again
  await t.as(owner, (ctx) => automation.actOnRun(ctx, { runId: run.id, action: "reject" }));
  await t.as(owner, (ctx) => automation.actOnRun(ctx, { runId: run.id, action: "reject" }));
  await t.as(owner, (ctx) => automation.updateWorkflow(ctx, { workflowId: wf.id, steps: shorter }));
  await t.as(owner, (ctx) => companySvc.removeMember(ctx, { companyId, memberId: staffId }));
});
