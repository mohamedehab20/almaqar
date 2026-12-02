/**
 * The public demo answers each action from the module's demo.ts. These tests run the real service on the
 * same input and compare: the same fields, the same values (ids and times aside), the same refusals.
 * A rule changed on the server and forgotten in the demo fails here.
 */
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { sql } from "drizzle-orm";
import { toErrorCode } from "../../src/server/errors";
import * as agents from "../../src/modules/agents/service";
import { agentsDemo } from "../../src/modules/agents/demo";
import { readyAgents } from "../../src/modules/agents/catalog";
import * as automation from "../../src/modules/automation/service";
import { automationDemo } from "../../src/modules/automation/demo";
import { workflowTemplates } from "../../src/modules/automation/workflows";
import * as sales from "../../src/modules/sales/service";
import { nextOrderNumber, salesDemo } from "../../src/modules/sales/demo";
import * as marketing from "../../src/modules/marketing/service";
import { marketingDemo } from "../../src/modules/marketing/demo";
import * as companySvc from "@/modules/company/service";
import { addClient, createTestDb, L, user } from "./setup";

let t: Awaited<ReturnType<typeof createTestDb>>;
let companyId: string;
let meId: string;
const owner = user();

/** Fields with a value (a field set to undefined and a missing field read the same on the screen). */
const defined = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/** Same field names, and the same values except `ignore` (ids, times). */
function same(server: object, demo: object, ignore: string[] = ["id"]) {
  [server, demo] = [defined(server), defined(demo)];
  const keys = (o: object) => Object.keys(o).sort();
  assert.deepEqual(keys(demo), keys(server), "the demo answers with the same fields");
  const pick = (o: object) => Object.fromEntries(Object.entries(o).filter(([k]) => !ignore.includes(k)));
  assert.deepEqual(pick(demo), pick(server));
}

async function refusal(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return toErrorCode(e);
  }
  return null;
}

before(async () => {
  t = await createTestDb();
  companyId = await t.as(owner, async ({ tx }) => {
    const res = await tx.execute(sql`select public.create_company('parity', 'PAR1', ${JSON.stringify(L("Co"))}::jsonb, ${JSON.stringify(L("Owner"))}::jsonb) as id`);
    return (res as unknown as { rows: { id: string }[] }).rows[0].id;
  });
  await t.pg.query("UPDATE companies SET plan = 'pro' WHERE id = $1", [companyId]);
  meId = (await t.as(owner, (ctx) => companySvc.getCompanyBySlug(ctx, "parity")))!.me.id;
});

test("agents: add, assign, pause, and a paused agent refuses a task", async () => {
  const template = readyAgents[0];
  const input = { companyId, kind: template.kind, name: template.name, role: template.role, description: template.description, skills: template.skills, area: template.area };
  const added = await t.as(owner, (ctx) => agents.createAgent(ctx, input));
  same(added, agentsDemo.createAgent(template));

  const queued = await t.as(owner, (ctx) => agents.queueTask(ctx, { agentId: added.id, task: "Write a post" }));
  same(queued, agentsDemo.queueTask(added), []);

  const paused = await t.as(owner, (ctx) => agents.setAgentStatus(ctx, { agentId: added.id, status: "paused" }));
  same(paused, agentsDemo.setAgentStatus(queued, "paused"), []);
  assert.equal(await refusal(t.as(owner, (ctx) => agents.queueTask(ctx, { agentId: added.id, task: "Another" }))), "invalid");
  assert.deepEqual(agentsDemo.queueTask(paused), { error: "invalid" });
});

test("automation: a run starts the way the server starts it (the starter completes step 0)", async () => {
  for (const steps of [1, 3]) {
    const template = workflowTemplates.find((tpl) => tpl.steps.length >= steps)!;
    const workflow = await t.as(owner, (ctx) =>
      automation.createWorkflow(ctx, { companyId, name: L(`Flow ${steps}`), steps: template.steps.slice(0, steps).map((s) => ({ title: s.title, assigneeId: meId })) }),
    );
    const subject = L("Buy laptops");
    const server = await t.as(owner, (ctx) => automation.startOperation(ctx, { companyId, workflowId: workflow.id, subject }));
    const demo = automationDemo.startRun(workflow, subject, meId);
    assert.deepEqual([demo.currentStep, demo.status], [server.currentStep, server.status], `${steps} step(s)`);
    assert.deepEqual(demo.history.map((h) => [h.action, h.stepIndex, h.byId]), server.history.map((h) => [h.action, h.stepIndex, h.byId]));
  }
});

test("automation: a new flow and a workflow from a template", async () => {
  const flow = { name: L("Welcome"), trigger: L("A member joins"), action: L("Send the handbook") };
  const server = await t.as(owner, (ctx) => automation.createFlow(ctx, { companyId, ...flow }));
  const demo = automationDemo.createFlow(flow);
  for (const key of ["name", "trigger", "condition", "action", "runs", "lastRun", "enabled"] as const) assert.deepEqual(demo[key], server[key], key);

  const template = workflowTemplates[0];
  const saved = await t.as(owner, (ctx) => automation.createWorkflowFromTemplate(ctx, { companyId, templateId: template.id, assigneeIds: template.steps.map(() => meId) }));
  const local = automationDemo.createWorkflowFromTemplate(template, "wf-1");
  assert.deepEqual(local.name, saved.name);
  assert.deepEqual(local.steps.map((s) => s.title), saved.steps.map((s) => s.title));
});

test("sales: order numbers, fields and status as the database gives them", async () => {
  const client = await t.as(owner, (ctx) => addClient(ctx, { companyId, name: "Buyer" }));
  const supplier = await t.as(owner, (ctx) => sales.createSupplier(ctx, { companyId, name: L("Vendor") }));
  same(supplier, salesDemo.createSupplier(L("Vendor")));

  const items = [{ name: "Chair", qty: 2, unitPrice: 300 }];
  const shown: Awaited<ReturnType<typeof sales.createOrder>>[] = [];
  for (const [type, partyId] of [["sale", client.id], ["purchase", supplier.id], ["sale", client.id]] as const) {
    const input = { type, partyId, items, deliveryDate: null, status: "draft" as const };
    const demo = salesDemo.createOrder(shown, input);
    const server = await t.as(owner, (ctx) => sales.createOrder(ctx, { companyId, ...input }));
    same(server, demo, ["id", "date"]);
    shown.push(server);
  }
  assert.deepEqual(shown.map((o) => o.number), ["SO-1001", "PO-1001", "SO-1002"]);
  assert.equal(nextOrderNumber(shown, "purchase"), "PO-1002");

  const pending = await t.as(owner, (ctx) => sales.setOrderStatus(ctx, { orderId: shown[0].id, status: "pending" }));
  same(pending, salesDemo.setOrderStatus(shown[0], "pending"), []);
});

test("marketing: a brief sent, its status, and an idea in the bank", async () => {
  const client = await t.as(owner, (ctx) => addClient(ctx, { companyId, name: "Bakery" }));
  const input = { clientId: client.id, type: "paidAds" as const, objective: L("Launch"), audience: L("Families"), details: L("Offer"), budget: 1000, deadline: "2026-12-20" };
  const brief = await t.as(owner, (ctx) => marketing.sendBrief(ctx, input));
  same(brief, marketingDemo.sendBrief(input), ["id", "companyId"]);

  const received = await t.as(owner, (ctx) => marketing.setBriefStatus(ctx, { briefId: brief.id, status: "received" }));
  same(received, marketingDemo.setBriefStatus(brief, "received"), ["companyId"]);

  const idea = await t.as(owner, (ctx) => marketing.createIdea(ctx, { companyId, title: L("Reel") }));
  const demo = marketingDemo.createIdea({ title: L("Reel") });
  assert.deepEqual(Object.keys(defined(demo)).sort().filter((k) => k in defined(idea)), Object.keys(defined(demo)).sort(), "no field the server does not have");
  assert.deepEqual([demo.stage, demo.title], [idea.stage, idea.title]);
});
