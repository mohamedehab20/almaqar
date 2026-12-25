// Logic fixes from the conditions review: pure rules, no database.
import assert from "node:assert/strict";
import { test } from "node:test";
import { monthRange as analyticsRange, expectedMinutes } from "../src/modules/analytics/calc";
import { computeProfitability, type ProfitInputs } from "../src/modules/profitability/calc";
import { spentIn } from "../src/modules/marketing/service";
import { COMPANY_PATH, safeNext } from "../src/lib/guest";
import { createClient } from "@supabase/supabase-js";
import { whoCanAct, workflows, type WorkflowRun } from "../src/modules/automation/workflows";
import { readStoredJson } from "../src/modules/office-designer/stored-json";
import { monthStart } from "../src/server/plans";

test("analytics: today is not over, so expected hours and due work stop at yesterday", () => {
  assert.equal(analyticsRange("2026-12", "2026-12-01").until, null, "the 1st: no day has ended");
  assert.equal(analyticsRange("2026-12", "2026-12-24").until, "2026-12-23");
  assert.equal(analyticsRange("2026-11", "2026-12-24").until, "2026-11-30", "a past month: all of it");
  assert.equal(analyticsRange("2027-01", "2026-12-24").until, null, "a future month");
  const base = { month: "2026-12", dailyMinutes: 420, weekendDays: [5, 6], leaves: [] };
  assert.equal(expectedMinutes("a", { ...base, today: "2026-12-01" }), 0, "no shortfall on the morning of the 1st");
  assert.equal(expectedMinutes("a", { ...base, today: "2026-12-02" }), 420, "Tue 1 Dec only");
});

test("campaign spend is spread over its days: each month gets its own part", () => {
  const campaign = { startDate: "2026-10-01", endDate: "2026-12-31", spent: 9200 };
  const oct = spentIn(campaign, "2026-10-01", "2026-10-31");
  const nov = spentIn(campaign, "2026-11-01", "2026-11-30");
  const dec = spentIn(campaign, "2026-12-01", "2026-12-31");
  assert.equal(Math.round(oct + nov + dec), 9200, "the months add up to the campaign");
  assert.equal(Math.round(nov), 3000, "30 of 92 days");
  assert.equal(spentIn(campaign, "2027-01-01", "2027-01-31"), 0);
  assert.equal(spentIn({ startDate: null, endDate: null, spent: 500 }, "2026-12-01", "2026-12-31"), 500, "no dates: counted whole");
});

test("profitability: a client red three months in a row is chronic from the first month shown", () => {
  const months = ["2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];
  const input: ProfitInputs = {
    today: "2026-12-24",
    months,
    leadMonths: 2,
    settings: { standardMinutes: { post: 600 }, revisionMinutes: 30, monthlySalaries: 10000, monthlyRent: 0, monthlyTools: 0, monthlyHours: 100 },
    clients: [{ id: "c", name: { ar: "ع", en: "C" }, sector: { ar: "", en: "" }, packageDeliverables: null, packageRevisionsPerPost: null }],
    // Every month: 1,000 in, 10 hours at 100/hour = 1,000 cost → margin 0 → red
    tasks: months.map((m) => ({ clientId: "c", taskType: "post", trackedMinutes: null, revisions: 0, completedOn: `${m}-10` })),
    meetings: [],
    invoices: months.map((m, i) => ({ clientId: "c", period: m, amount: 1000, dueOn: `${m}-20`, paidOn: `${m}-15`, id: String(i) })),
    freelancers: [],
  };
  const report = computeProfitability(input);
  assert.deepEqual(report.months, ["2026-10", "2026-11", "2026-12"], "the history months are left out");
  assert.deepEqual(Object.keys(report.clients[0].months), report.months);
  assert.deepEqual(Object.keys(report.sectors), report.months);
  assert.equal(report.clients[0].months["2026-10"].recommendation?.chronic, true, "red in Aug, Sep and Oct");
});

test("company links ask to sign in in any letter case, and stay on this site", () => {
  assert.ok(COMPANY_PATH.test("/c/Acme/HR"));
  assert.ok(COMPANY_PATH.test("/en/c/acme/hr/leave"));
  assert.equal(safeNext("/c/Acme"), "/c/Acme");
  assert.equal(safeNext("https://evil.example/c/acme"), null);
  assert.equal(safeNext("//evil.example/c/acme"), null);
});

test("office design: only a missing file reads as nothing saved; any other failure throws", async () => {
  // The real Storage client, with the server's answer replaced
  const read = (answer: () => Response) => {
    const fetcher = (async () => answer()) as unknown as typeof fetch;
    return readStoredJson<unknown>(createClient("http://storage.test", "key", { global: { fetch: fetcher } }).storage.from("attachments"), "co/office/layout.json");
  };
  const json = (status: number, body: unknown) => () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  assert.deepEqual(await read(json(200, { a: 1 })), { a: 1 });
  assert.equal(await read(json(400, { statusCode: "404", error: "not_found", message: "Object not found" })), null);
  assert.equal(await read(json(404, { code: "NoSuchKey", message: "Object not found" })), null);
  await assert.rejects(read(json(400, { statusCode: "404", error: "Bucket not found", message: "Bucket not found" })));
  await assert.rejects(read(json(500, { message: "Internal error" })));
  await assert.rejects(read(json(403, { statusCode: "403", message: "Unauthorized" })));
  await assert.rejects(read(() => { throw new TypeError("fetch failed"); }), "network down");
  await assert.rejects(read(() => new Response("{ cut off", { status: 200 })), "unreadable file");
});

test("a run sent back for changes waits for its requester, and the step's person may act too", () => {
  const workflow = workflows[0];
  const run: Pick<WorkflowRun, "currentStep" | "status" | "history"> = { currentStep: 0, status: "changes_requested", history: [{ action: "started", stepIndex: 0, byId: "someone", at: "" }] };
  assert.deepEqual(whoCanAct(run, workflow), ["someone", workflow.steps[0].assigneeId]);
  assert.deepEqual(whoCanAct({ ...run, currentStep: 1, status: "in_progress" }, workflow), [workflow.steps[1].assigneeId]);
});

test("the plan's month starts at midnight on the company's clock", () => {
  assert.equal(monthStart(new Date("2026-10-31T22:30:00Z"), "Africa/Cairo").toISOString(), "2026-10-31T22:00:00.000Z");
  assert.equal(monthStart(new Date("2026-10-31T21:30:00Z"), "Africa/Cairo").toISOString(), "2026-09-30T21:00:00.000Z", "still October (summer time)");
});
