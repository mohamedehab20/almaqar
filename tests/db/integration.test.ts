/** Fixes from INTEGRATION_REVIEW.md: what a screen now sends or reads is what the server saves. */
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { sql } from "drizzle-orm";
import * as clients from "../../src/modules/clients/service";
import * as companySvc from "../../src/modules/company/service";
import * as events from "../../src/modules/events/service";
import { assertCanAccess } from "../../src/modules/files/access";
import * as marketing from "../../src/modules/marketing/service";
import * as permissions from "../../src/modules/permissions/service";
import * as profit from "../../src/modules/profitability/service";
import * as rec from "../../src/modules/recruitment/service";
import { toErrorCode } from "../../src/server/errors";
import { createTestDb, L, user } from "./setup";

let t: Awaited<ReturnType<typeof createTestDb>>;
const owner = user("owner@int.test");
const recruiter = user("recruiter@int.test");
const buyer = user("buyer@int.test");
let companyId = "";
let first = "";
let second = "";

const failsWith = async (expected: string, p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return assert.equal(toErrorCode(e), expected);
  }
  assert.fail(`expected ${expected}`);
};
const redeem = async (clientId: string) => {
  const code = (await t.pg.query<{ invite_code: string }>("SELECT invite_code FROM clients WHERE id = $1", [clientId])).rows[0].invite_code;
  const res = await t.as(buyer, ({ tx }) => tx.execute(sql`select public.redeem_client_invite(${code}) as id`));
  return (res as unknown as { rows: { id: string }[] }).rows[0].id;
};
const brief = (over: object = {}) => ({ clientId: first, type: "shortVideo" as const, objective: L("Launch"), audience: L("Youth"), details: L("30s"), budget: 500, ...over });

before(async () => {
  t = await createTestDb();
  companyId = await t.as(owner, async ({ tx }) => {
    const res = await tx.execute(sql`select public.create_company('int', 'INTG1', ${JSON.stringify(L("Co"))}::jsonb, ${JSON.stringify(L("Owner"))}::jsonb) as id`);
    return (res as unknown as { rows: { id: string }[] }).rows[0].id;
  });
  await t.pg.query("UPDATE companies SET plan = 'pro' WHERE id = $1", [companyId]);
  first = await t.as(owner, (ctx) => clients.createPortalClient(ctx, { companyId, name: "First", room: "sales" }));
  second = await t.as(owner, (ctx) => clients.createPortalClient(ctx, { companyId, name: "Second", room: "sales" }));
});

test("a person linked to two clients: the invite answers with its client, and each portal opens by id", async () => {
  assert.equal(await redeem(first), first);
  await t.pg.query("UPDATE client_users SET created_at = now() - interval '1 day' WHERE client_id = $1", [first]);
  assert.equal(await redeem(second), second);
  const latest = (await t.as(buyer, (ctx) => clients.getMyPortal(ctx)))!;
  assert.equal(latest.client.id, second, "the newest link opens by default");
  assert.deepEqual(latest.portals.map((p) => p.id), [second, first]);
  assert.equal((await t.as(buyer, (ctx) => clients.getMyPortal(ctx, first)))!.client.id, first);
  // Someone else's client id opens nothing of theirs
  assert.equal((await t.as(buyer, (ctx) => clients.getMyPortal(ctx, crypto.randomUUID())))!.client.id, second);
});

test("a brief's file sits in its own client's folder only", async () => {
  const path = `${companyId}/briefs/${first}/${crypto.randomUUID()}-logo.pdf`;
  assert.equal((await t.as(buyer, (ctx) => marketing.sendBrief(ctx, brief({ attachmentPath: path })))).attachment, path);
  await failsWith("invalid", t.as(buyer, (ctx) => marketing.sendBrief(ctx, brief({ attachmentPath: `${companyId}/briefs/${second}/x.pdf` }))));
  await failsWith("invalid", t.as(buyer, (ctx) => marketing.sendBrief(ctx, brief({ attachmentPath: `${companyId}/contracts/x.pdf` }))));
});

test("receiving a brief: idea and status together, once, whatever the length of the objective", async () => {
  const long = "x".repeat(900);
  const sent = await t.as(buyer, (ctx) => marketing.sendBrief(ctx, brief({ objective: L(long) })));
  await failsWith("forbidden", t.as(buyer, (ctx) => marketing.receiveBrief(ctx, { briefId: sent.id })));
  const one = await t.as(owner, (ctx) => marketing.receiveBrief(ctx, { briefId: sent.id }));
  assert.equal(one.brief.status, "received");
  assert.equal(one.idea.title.ar.length, 200);
  assert.ok(one.idea.message.ar.startsWith(long), "the full objective is kept in the idea");
  const again = await t.as(owner, (ctx) => marketing.receiveBrief(ctx, { briefId: sent.id }));
  assert.equal(again.idea.id, one.idea.id);
  assert.equal((await t.as(owner, (ctx) => marketing.listIdeas(ctx, companyId))).filter((i) => i.briefId === sent.id).length, 1);
});

test("a delivery keeps its videos, rounds and the client's words", async () => {
  const idea = await t.as(owner, (ctx) => marketing.createIdea(ctx, { companyId, title: L("Reel"), clientId: first }));
  const file = { id: "f1", name: "reel.mp4", path: `${companyId}/ideas/${crypto.randomUUID()}-reel.mp4`, size: 10, type: "video/mp4" };
  const delivery = { status: "changes" as const, sentOn: "2026-10-12", rounds: 2, feedback: L("Shorter"), files: [file] };
  await t.as(owner, (ctx) => marketing.updateIdea(ctx, { ideaId: idea.id, stage: "delivery", delivery: delivery as never }));
  const saved = (await t.as(owner, (ctx) => marketing.listIdeas(ctx, companyId))).find((i) => i.id === idea.id)!;
  assert.deepEqual(saved.videos, [file]);
  assert.deepEqual([saved.delivery!.status, saved.delivery!.rounds, saved.delivery!.feedback], ["changes", 2, L("Shorter")]);
  const foreign = { ...delivery, files: [{ ...file, path: `${crypto.randomUUID()}/ideas/x.mp4` }] };
  await failsWith("invalid", t.as(owner, (ctx) => marketing.updateIdea(ctx, { ideaId: idea.id, delivery: foreign as never })));
});

test("the client answers a delivery from their own portal; only theirs, only once, only what they saw", async () => {
  const stranger = user("stranger@int.test");
  const task = (await t.pg.query<{ id: string }>("INSERT INTO tasks (company_id, title) VALUES ($1, 'Edit') RETURNING id", [companyId])).rows[0].id;
  const idea = await t.as(owner, (ctx) => marketing.createIdea(ctx, { companyId, title: L("Winter reel"), clientId: first }));
  const path = `${companyId}/ideas/${crypto.randomUUID()}-w.mp4`;
  const file = { id: "w1", name: "w.mp4", duration: "", aspect: "", sizeMb: 1, version: "v1", path };
  const sent = { status: "awaiting" as const, sentOn: "2026-12-01", rounds: 0, files: [file] };
  const mine = async () => (await t.as(buyer, (ctx) => clients.getMyPortal(ctx, first)))!.deliveries!.find((d) => d.id === idea.id);
  const teamSees = async () => (await t.as(owner, (ctx) => marketing.listIdeas(ctx, companyId))).find((i) => i.id === idea.id)!.delivery!;
  const answer = (over: object = {}) => ({ ideaId: idea.id, approve: true, rounds: 0, fileIds: ["w1"], ...over });

  // In the bank it is not the client's business; nothing to approve before there is a file
  assert.equal(await mine(), undefined);
  await failsWith("not_found", t.as(buyer, (ctx) => marketing.answerDelivery(ctx, answer())));
  await failsWith("not_found", t.as(buyer, (ctx) => assertCanAccess(ctx, path, "read")));
  await t.as(owner, (ctx) => marketing.updateIdea(ctx, { ideaId: idea.id, stage: "delivery", taskId: task, delivery: { ...sent, files: [] } }));
  await failsWith("invalid", t.as(buyer, (ctx) => marketing.answerDelivery(ctx, answer({ fileIds: [] }))));

  await t.as(owner, (ctx) => marketing.updateIdea(ctx, { ideaId: idea.id, delivery: sent }));
  assert.deepEqual([(await mine())!.status, (await mine())!.files], ["awaiting", [file]]);
  await t.as(buyer, (ctx) => assertCanAccess(ctx, path, "read"));
  await assert.rejects(t.as(buyer, (ctx) => assertCanAccess(ctx, path, "delete")));
  await assert.rejects(t.as(buyer, (ctx) => assertCanAccess(ctx, `${companyId}/ideas/${crypto.randomUUID()}-other.mp4`, "read")));
  // Someone else: no list, no file, no answer. The client still has no direct access to the ideas table
  assert.equal((await t.sqlAs(stranger.sub, "select * from private.portal_deliveries($1)", [first])).length, 0);
  assert.equal((await t.sqlAs(buyer.sub, "select * from marketing_ideas")).length, 0);
  await assert.rejects(t.as(stranger, (ctx) => assertCanAccess(ctx, path, "read")));
  await failsWith("not_found", t.as(stranger, (ctx) => marketing.answerDelivery(ctx, answer())));

  // A file they have not seen, or a change request without words, is refused
  await failsWith("conflict", t.as(buyer, (ctx) => marketing.answerDelivery(ctx, answer({ fileIds: ["old"] }))));
  await failsWith("invalid", t.as(buyer, (ctx) => marketing.answerDelivery(ctx, answer({ approve: false, feedback: "  " }))));
  await t.as(buyer, (ctx) => marketing.answerDelivery(ctx, answer({ approve: false, feedback: "Shorter" })));
  assert.deepEqual([(await teamSees()).status, (await teamSees()).rounds, (await teamSees()).feedback, (await teamSees()).answeredBy], ["changes", 1, L("Shorter"), "client"]);
  assert.equal((await t.pg.query<{ revisions: number }>("SELECT revisions FROM tasks WHERE id = $1", [task])).rows[0].revisions, 1);
  await failsWith("conflict", t.as(buyer, (ctx) => marketing.answerDelivery(ctx, answer({ rounds: 1 }))));

  // The team's screen was opened before the answer: it does not erase it
  await failsWith("conflict", t.as(owner, (ctx) => marketing.updateIdea(ctx, { ideaId: idea.id, delivery: sent, seen: { status: "awaiting", rounds: 0 } })));
  await t.as(owner, (ctx) => marketing.updateIdea(ctx, { ideaId: idea.id, delivery: { ...sent, rounds: 1 }, seen: { status: "changes", rounds: 1 } }));
  assert.equal((await teamSees()).answeredBy, undefined);
  await t.as(buyer, (ctx) => marketing.answerDelivery(ctx, answer({ rounds: 1 })));
  assert.deepEqual([(await teamSees()).status, (await teamSees()).answeredBy], ["approved", "client"]);
  const log = await t.as(owner, (ctx) => events.listEvents(ctx, companyId, { type: ["delivery.approved", "delivery.changes_requested"] }));
  assert.equal(log.length, 2);

  // Requests turned off for this client: the deliveries go with them
  await t.as(owner, (ctx) => clients.updatePortalClient(ctx, { clientId: first, portalAccess: ["meetings"] }));
  assert.equal((await t.as(buyer, (ctx) => clients.getMyPortal(ctx, first)))!.deliveries, null);
  await assert.rejects(t.as(buyer, (ctx) => assertCanAccess(ctx, path, "read")));
  await t.as(owner, (ctx) => clients.updatePortalClient(ctx, { clientId: first, portalAccess: ["briefs", "invoices", "meetings", "files"] }));
});

test("before migration 0042 the rest of the portal still opens", async () => {
  await t.pg.exec("ALTER FUNCTION private.portal_deliveries(uuid) RENAME TO portal_deliveries_off");
  const portal = await t.as(buyer, (ctx) => clients.getMyPortal(ctx, first));
  await t.pg.exec("ALTER FUNCTION private.portal_deliveries_off(uuid) RENAME TO portal_deliveries");
  assert.deepEqual([portal!.client.id, portal!.deliveries], [first, null]);
});

test("a client's contract and package come back to the form that edits them", async () => {
  const contractPath = `${companyId}/contracts/${crypto.randomUUID()}-c.pdf`;
  await t.as(owner, (ctx) => clients.updatePortalClient(ctx, { clientId: first, contractPath, monthlyBudget: 9000, packageDeliverables: 12, packageRevisionsPerPost: 2 }));
  const row = (await t.as(owner, (ctx) => clients.getClientPortalData(ctx, companyId))).clients.find((c) => c.id === first)!;
  assert.deepEqual([row.contractPath, Number(row.monthlyBudget), row.packageDeliverables, row.packageRevisionsPerPost], [contractPath, 9000, 12, 2]);
});

test("a freelancer payment can be deleted, by someone who sees the money only", async () => {
  const payment = await t.as(owner, (ctx) => profit.createFreelancerPayment(ctx, { clientId: first, freelancer: "Editor", amount: 300, paidOn: "2026-10-05" }));
  await assert.rejects(t.as(buyer, (ctx) => profit.deleteFreelancerPayment(ctx, { paymentId: payment.id })));
  await t.as(owner, (ctx) => profit.deleteFreelancerPayment(ctx, { paymentId: payment.id }));
  assert.equal((await t.pg.query("SELECT 1 FROM freelancer_payments WHERE id = $1", [payment.id])).rows.length, 0);
});

test("hiring screen: which departments the recruiter may invite to", async () => {
  await t.as(owner, (ctx) => rec.createJob(ctx, { companyId, title: "Designer" }));
  assert.deepEqual((await t.as(owner, (ctx) => rec.getRecruitmentData(ctx, companyId))).canInviteTo, [null]);
  const role = await t.as(owner, (ctx) => permissions.createRole(ctx, { companyId, name: L("Recruiter") }));
  await t.as(owner, (ctx) => permissions.setRolePermissions(ctx, { roleId: role.id, permissions: [{ key: "recruitment.manage", departmentIds: null }] }));
  await t.as(owner, (ctx) => companySvc.inviteMember(ctx, { companyId, email: recruiter.email!, name: L("Rec"), roleId: role.id }));
  await t.as(recruiter, ({ tx }) => tx.execute(sql`select public.claim_invites()`));
  const data = await t.as(recruiter, (ctx) => rec.getRecruitmentData(ctx, companyId));
  assert.deepEqual([data.canManage, data.canInviteTo], [true, []]);
});
