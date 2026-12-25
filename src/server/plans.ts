import { and, count, eq, gte, ne, notExists, sql } from "drizzle-orm";
import { companies, members, orders, workflowRuns, workflows, workSettings } from "@/db/schema";
import { localParts, readWorkSettings, zonedToUtc } from "@/modules/hours/calc";
import type { Ctx } from "./context";
import { AppError } from "./errors";
import { found } from "./membership";

/** Plan limits (see pricing-plans.tsx). null = unlimited. */
export const PLAN_LIMITS = {
  free: { members: 5, operationsPerMonth: 20, workflows: 1 },
  pro: { members: null, operationsPerMonth: null, workflows: null },
} as const;

export type PlanId = keyof typeof PLAN_LIMITS;
type Limited = "members" | "operationsPerMonth" | "workflows";

function limitsFor(plan: string) {
  return PLAN_LIMITS[(plan in PLAN_LIMITS ? plan : "free") as PlanId];
}

/** First instant of the month `at` falls in, on the clock of `timeZone`. */
export function monthStart(at: Date, timeZone: string) {
  return new Date(zonedToUtc(`${localParts(at, timeZone).date.slice(0, 7)}-01`, "00:00", timeZone));
}

async function usage(ctx: Ctx, companyId: string, kind: Limited) {
  const one = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0;
  if (kind === "members") {
    // "Up to 5 employees": the owner is not one of them
    return one(ctx.tx.select({ n: count() }).from(members).where(and(eq(members.companyId, companyId), ne(members.role, "owner"))));
  }
  if (kind === "workflows") {
    return one(ctx.tx.select({ n: count() }).from(workflows).where(eq(workflows.companyId, companyId)));
  }
  // An "operation" is a workflow run or an order, counted from the start of the company's month
  const [settings] = await ctx.tx.select().from(workSettings).where(eq(workSettings.companyId, companyId));
  const since = monthStart(new Date(), readWorkSettings(settings).timeZone);
  // An order's approval run is part of that order: the order already counts once
  const runs = await one(
    ctx.tx
      .select({ n: count() })
      .from(workflowRuns)
      .where(
        and(
          eq(workflowRuns.companyId, companyId),
          gte(workflowRuns.createdAt, since),
          notExists(ctx.tx.select({ one: sql`1` }).from(orders).where(eq(orders.runId, workflowRuns.id))),
        ),
      ),
  );
  const ords = await one(ctx.tx.select({ n: count() }).from(orders).where(and(eq(orders.companyId, companyId), gte(orders.createdAt, since))));
  return runs + ords;
}

/** Throws `plan_limit` if adding one more `kind` would go over the company's plan. */
export async function assertWithinPlan(ctx: Ctx, companyId: string, kind: Limited) {
  const [company] = await ctx.tx.select({ plan: companies.plan }).from(companies).where(eq(companies.id, companyId));
  const limit = limitsFor(found(company).plan)[kind];
  if (limit !== null && (await usage(ctx, companyId, kind)) >= limit) throw new AppError("plan_limit");
}
