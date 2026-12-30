/**
 * Guards added after the QA review: nothing deletes money, no approval run is left with nobody to act on it, closed
 * rooms and partial denies hold on the server, files follow their room, one person's leave is checked in turn,
 * orders keep to their statuses and count once toward the plan, and operations figures see every open run.
 */
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { sql } from "drizzle-orm";
import * as agents from "../../src/modules/agents/service";
import * as automation from "../../src/modules/automation/service";
import * as clients from "../../src/modules/clients/service";
import * as companySvc from "../../src/modules/company/service";
import * as profit from "../../src/modules/profitability/service";
import * as approvals from "../../src/modules/approvals/service";
import * as leave from "../../src/modules/leave/service";
import * as operations from "../../src/modules/operations/service";
import * as sales from "../../src/modules/sales/service";
import * as marketing from "../../src/modules/marketing/service";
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

test("while a run waits on a workflow: its steps stay (a step may go to someone else), and it is not deleted", async () => {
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
  // Someone with a step stays until it goes to someone else, which works while the run is open
  await failsWith("conflict", t.as(owner, (ctx) => companySvc.removeMember(ctx, { companyId, memberId: staffId })));
  const reassigned = retitled.map((s) => ({ ...s, assigneeId: ownerId }));
  await t.as(owner, (ctx) => automation.updateWorkflow(ctx, { workflowId: wf.id, steps: reassigned }));
  await t.as(owner, (ctx) => companySvc.removeMember(ctx, { companyId, memberId: staffId }));
  // The new person finishes the run (the starter already completed step 0)
  await t.as(owner, (ctx) => automation.actOnRun(ctx, { runId: run.id, action: "approve" }));
  const over = await t.as(owner, (ctx) => automation.actOnRun(ctx, { runId: run.id, action: "approve" }));
  assert.equal(over.status, "completed");
  // Once the run is over, the steps may change too
  await t.as(owner, (ctx) => automation.updateWorkflow(ctx, { workflowId: wf.id, steps: shorter.map((s) => ({ ...s, assigneeId: ownerId })) }));
});

test("an order's approval run does not count toward the free plan a second time", async () => {
  const boss = user("boss@free-orders.test");
  const freeId = await newCompany(boss, "free-orders", "FREE1");
  const bossId = (await t.as(boss, (ctx) => companySvc.listMembers(ctx, freeId)))[0].id;
  const wf = await t.as(boss, (ctx) => automation.createWorkflow(ctx, { companyId: freeId, name: L("Approval"), steps: [{ title: L("Boss"), assigneeId: bossId }] }));
  const supplier = await t.as(boss, (ctx) => sales.createSupplier(ctx, { companyId: freeId, name: L("Supplier") }));
  const order = () =>
    t.as(boss, (ctx) => sales.createOrder(ctx, { companyId: freeId, type: "purchase", partyId: supplier.id, items: [{ name: "Pen", qty: 1, unitPrice: 5 }], workflowId: wf.id }));
  // 20 operations a month on the free plan: 20 orders, each with its own approval run
  for (let i = 0; i < 20; i++) assert.ok((await order()).runId);
  await failsWith("plan_limit", order());
});

test("an order moves only along its statuses; a run never overrides an order changed by hand", async () => {
  const wf = await t.as(owner, (ctx) =>
    automation.createWorkflow(ctx, { companyId, name: L("Two steps"), steps: [{ title: L("Ask"), assigneeId: ownerId }, { title: L("Approve"), assigneeId: ownerId }] }),
  );
  const supplier = await t.as(owner, (ctx) => sales.createSupplier(ctx, { companyId, name: L("Supplier") }));
  const create = () =>
    t.as(owner, (ctx) => sales.createOrder(ctx, { companyId, type: "purchase", partyId: supplier.id, items: [{ name: "Desk", qty: 1, unitPrice: 100 }], workflowId: wf.id }));
  const statusOf = async (id: string) => (await t.as(owner, (ctx) => sales.listOrders(ctx, companyId))).find((o) => o.id === id)?.status;

  // Pending, its run still waiting: it cannot skip the approval
  const waiting = await create();
  await failsWith("invalid", t.as(owner, (ctx) => sales.setOrderStatus(ctx, { orderId: waiting.id, status: "fulfilled" })));
  await failsWith("invalid", t.as(owner, (ctx) => sales.setOrderStatus(ctx, { orderId: waiting.id, status: "draft" })));
  // Cancelled by hand, then the run completes: the order stays cancelled, and cannot come back
  await t.as(owner, (ctx) => sales.setOrderStatus(ctx, { orderId: waiting.id, status: "cancelled" }));
  await t.as(owner, (ctx) => automation.actOnRun(ctx, { runId: waiting.runId!, action: "approve" }));
  assert.equal(await statusOf(waiting.id), "cancelled");
  await failsWith("invalid", t.as(owner, (ctx) => sales.setOrderStatus(ctx, { orderId: waiting.id, status: "pending" })));

  // The normal way: approved by its run, then fulfilled, which is final
  const normal = await create();
  await t.as(owner, (ctx) => automation.actOnRun(ctx, { runId: normal.runId!, action: "approve" }));
  await t.as(owner, (ctx) => sales.setOrderStatus(ctx, { orderId: normal.id, status: "fulfilled" }));
  assert.equal(await statusOf(normal.id), "fulfilled");
  await failsWith("invalid", t.as(owner, (ctx) => sales.setOrderStatus(ctx, { orderId: normal.id, status: "cancelled" })));
});

test("operations figures count every open run, also one older than the 30-day window", async () => {
  const wf = await t.as(owner, (ctx) =>
    automation.createWorkflow(ctx, { companyId, name: L("Slow"), steps: [{ title: L("Ask"), assigneeId: ownerId }, { title: L("Approve"), assigneeId: ownerId }] }),
  );
  const before = await t.as(owner, (ctx) => operations.getOperationsStats(ctx, companyId));
  const run = await t.as(owner, (ctx) => automation.startOperation(ctx, { companyId, workflowId: wf.id, subject: L("Stuck") }));
  await t.pg.query("UPDATE workflow_runs SET created_at = now() - interval '40 days' WHERE id = $1", [run.id]);
  const stats = await t.as(owner, (ctx) => operations.getOperationsStats(ctx, companyId));
  assert.equal(stats.pendingApprovals, before.pendingApprovals + 1, "the old run still waits");
  assert.equal(stats.activeOperations, before.activeOperations + 1);
  assert.equal(stats.total, before.total, "but it is not one of this period's operations");
  assert.ok(stats.oldestPendingHours! >= 40 * 24, "the oldest pending is 40 days old");
});

test("saving a done task again keeps the day it was completed", async () => {
  const task = await t.as(owner, (ctx) => operations.createTask(ctx, { companyId, title: "Ship it" }));
  await t.as(owner, (ctx) => operations.updateTask(ctx, { taskId: task.id, status: "done" }));
  await t.pg.query("UPDATE tasks SET completed_at = '2026-01-15T10:00:00Z' WHERE id = $1", [task.id]);
  await t.as(owner, (ctx) => operations.updateTask(ctx, { taskId: task.id, status: "done", title: "Ship it now" }));
  const [row] = (await t.pg.query<{ completed_at: string | null }>("SELECT completed_at FROM tasks WHERE id = $1", [task.id])).rows;
  assert.equal(new Date(row.completed_at!).toISOString(), "2026-01-15T10:00:00.000Z");
  await t.as(owner, (ctx) => operations.updateTask(ctx, { taskId: task.id, status: "todo" }));
  assert.equal((await t.pg.query<{ completed_at: string | null }>("SELECT completed_at FROM tasks WHERE id = $1", [task.id])).rows[0].completed_at, null, "reopening clears it");
});

test("an agent paused while it works stays paused when its task is done", async () => {
  const agent = await t.as(owner, (ctx) => agents.createAgent(ctx, { companyId, kind: "general", name: L("Helper") }));
  await t.as(owner, (ctx) => agents.queueTask(ctx, { agentId: agent.id, task: "One" }));
  await t.as(owner, (ctx) => agents.setAgentStatus(ctx, { agentId: agent.id, status: "paused" }));
  const done = await t.as(owner, (ctx) => agents.completeTask(ctx, { agentId: agent.id }));
  assert.deepEqual([done.queue, done.tasksDone, done.status], [0, 1, "paused"]);
});

test("an order approved at once by a one-step workflow logs order.approved, after its own event", async () => {
  const wf = await t.as(owner, (ctx) => automation.createWorkflow(ctx, { companyId, name: L("One step"), steps: [{ title: L("Boss"), assigneeId: ownerId }] }));
  const supplier = await t.as(owner, (ctx) => sales.createSupplier(ctx, { companyId, name: L("Supplier") }));
  const create = (status: "draft" | "pending") =>
    t.as(owner, (ctx) => sales.createOrder(ctx, { companyId, type: "purchase", partyId: supplier.id, items: [{ name: "Lamp", qty: 1, unitPrice: 10 }], workflowId: wf.id, status }));
  const logged = async (orderId: string) => {
    const { rows } = await t.pg.query<{ type: string }>("SELECT type FROM events WHERE type LIKE 'order.%' AND payload->>'orderId' = $1 ORDER BY type", [orderId]);
    return rows.map((r) => r.type);
  };
  const direct = await create("pending");
  assert.equal(direct.status, "approved");
  assert.deepEqual(await logged(direct.id), ["order.approved", "order.created"]);
  const draft = await create("draft");
  assert.equal((await t.as(owner, (ctx) => sales.setOrderStatus(ctx, { orderId: draft.id, status: "pending" }))).status, "approved");
  assert.deepEqual(await logged(draft.id), ["order.approved", "order.created", "order.pending"]);
});

test("a department-limited permission with no department is refused, not saved as every department", async () => {
  const role = await t.as(owner, (ctx) => permissions.createRole(ctx, { companyId, name: L("Scoped") }));
  await failsWith("invalid", t.as(owner, (ctx) => permissions.setRolePermissions(ctx, { roleId: role.id, permissions: [{ key: "members.edit", departmentIds: [] }] })));
});

test("client budgets use the month on the company's calendar", async () => {
  const clientId = await t.as(owner, (ctx) => clients.createPortalClient(ctx, { companyId, name: "Night client", room: "sales" }));
  await t.pg.query(
    "INSERT INTO campaigns (company_id, client_id, name, start_date, end_date, spent) VALUES ($1, $2, $3, '2026-11-01', '2026-11-30', 300)",
    [companyId, clientId, JSON.stringify(L("November"))],
  );
  const spentAt = async (at: string) =>
    (await t.as(owner, (ctx) => marketing.getClientBudgets(ctx, companyId, new Date(at)))).find((b) => b.clientId === clientId)?.spent;
  // Cairo is UTC+2 then: 22:30 UTC on 31 October is already 1 November
  assert.equal(await spentAt("2026-10-31T22:30:00Z"), 300);
  assert.equal(await spentAt("2026-11-30T22:30:00Z"), 0);
});
