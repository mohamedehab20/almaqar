import { and, asc, desc, eq, sql } from "drizzle-orm";
import {
  briefs,
  campaigns,
  clients,
  marketingIdeas,
  members,
  socialAccounts,
  tasks,
  type ChannelMetrics,
  type IdeaDelivery,
  type IdeaRatings,
  type IdeaVersion,
  type Localized,
} from "@/db/schema";
import { rowsOf, type Ctx } from "@/server/context";
import { AppError } from "@/server/errors";
import { found, requireMember } from "@/server/membership";
import { requirePermission } from "@/server/permissions";
import { emitEvent } from "@/modules/events/service";
import { localParts, monthDays } from "@/modules/hours/calc";
import { getCompanyTimeZone } from "@/modules/hours/service";
import type { Brief, BriefStatus, CampaignType, ClientDelivery, DeliveryAnswer } from "./model";
import type { Campaign, ChannelStat, Platform, SocialAccount } from "./model";
import { roundTo } from "@/lib/utils";

const EMPTY: Localized = { ar: "", en: "" };

/** Company of a row (company-side updates and deletes check the permission against it). */
async function companyOfRow(ctx: Ctx, table: typeof marketingIdeas | typeof socialAccounts | typeof campaigns, id: string) {
  const [row] = await ctx.tx.select({ companyId: table.companyId }).from(table).where(eq(table.id, id));
  return found(row).companyId;
}

/** Ideas waiting on the client (delivery stage), per client: the marketing room shows them as active campaigns. */
export async function countDeliveryIdeas(ctx: Ctx, companyId: string) {
  const rows = await ctx.tx
    .select({ clientId: marketingIdeas.clientId })
    .from(marketingIdeas)
    .where(and(eq(marketingIdeas.companyId, companyId), eq(marketingIdeas.stage, "delivery")));
  const count: Record<string, number> = {};
  for (const { clientId } of rows) if (clientId) count[clientId] = (count[clientId] ?? 0) + 1;
  return count;
}

// ---------- Briefs ----------

type BriefRow = typeof briefs.$inferSelect;

export function toBrief(r: BriefRow): Brief & { companyId: string } {
  return {
    id: r.id,
    companyId: r.companyId,
    clientId: r.clientId,
    type: r.type as CampaignType,
    objective: r.objective,
    audience: r.audience,
    details: r.details,
    budget: r.budget,
    deadline: r.deadline ?? "",
    receivedOn: r.receivedOn,
    attachment: r.attachmentPath ?? undefined,
    status: r.status,
    clientReply: r.clientReply ?? undefined,
  };
}

/** Company side: every brief of the company. Portal side: pass clientId (RLS limits it to the visitor's client). */
export async function listBriefs(ctx: Ctx, filter: { companyId: string } | { clientId: string }) {
  const where = "companyId" in filter ? eq(briefs.companyId, filter.companyId) : eq(briefs.clientId, filter.clientId);
  const rows = await ctx.tx.select().from(briefs).where(where).orderBy(desc(briefs.createdAt));
  return rows.map(toBrief);
}

/** Sent by a client portal user. The database logs a brief.received event for the company. */
export async function sendBrief(
  ctx: Ctx,
  input: {
    clientId: string;
    type: CampaignType;
    objective: Localized;
    audience: Localized;
    details: Localized;
    budget: number;
    deadline?: string | null;
    attachmentPath?: string | null;
  },
) {
  const [client] = await ctx.tx.select({ companyId: clients.companyId }).from(clients).where(eq(clients.id, input.clientId));
  const { companyId } = found(client);
  // The file must sit in this client's own folder: the path decides who may open it
  if (input.attachmentPath && !input.attachmentPath.startsWith(`${companyId}/briefs/${input.clientId}/`)) throw new AppError("invalid");
  const [row] = await ctx.tx
    .insert(briefs)
    .values({ ...input, companyId })
    .returning();
  return toBrief(row);
}

/**
 * Event per status the team sets. Not "brief.received": that one is logged by the database when the
 * client sends the brief, and the two must stay distinguishable in the activity log.
 */
const BRIEF_STATUS_EVENT: Record<BriefStatus, `brief.${string}`> = {
  received: "brief.acknowledged",
  clarification: "brief.clarification_requested",
  new: "brief.reopened",
};

/** Company side: mark a brief received, or ask the client for clarification. */
export async function setBriefStatus(ctx: Ctx, input: { briefId: string; status: BriefStatus }) {
  const [current] = await ctx.tx.select().from(briefs).where(eq(briefs.id, input.briefId));
  await requirePermission(ctx, found(current).companyId, "briefs.manage");
  const [row] = await ctx.tx.update(briefs).set({ status: input.status }).where(eq(briefs.id, input.briefId)).returning();
  await emitEvent(ctx, row.companyId, { type: BRIEF_STATUS_EVENT[input.status], payload: { briefId: row.id, clientId: row.clientId } });
  return toBrief(row);
}

const TITLE_MAX = 200;

/** The idea a brief turns into. A long objective is cut in the title and kept whole in the message. */
export function ideaFromBrief(brief: Pick<Brief, "objective" | "details">): { title: Localized; message: Localized } {
  const part = (lang: "ar" | "en") => {
    const [objective, details] = [brief.objective[lang], brief.details[lang]];
    const long = objective.length > TITLE_MAX;
    return { title: long ? `${objective.slice(0, TITLE_MAX - 1)}…` : objective, message: long ? `${objective}\n\n${details}` : details };
  };
  const [ar, en] = [part("ar"), part("en")];
  return { title: { ar: ar.title, en: en.title }, message: { ar: ar.message, en: en.message } };
}

/**
 * Company side: the team takes the brief. Its idea lands in the bank and the brief becomes "received" in one
 * transaction, so neither happens without the other. A second click finds the idea already there and adds none.
 */
export async function receiveBrief(ctx: Ctx, input: { briefId: string; format?: Localized }) {
  const [current] = await ctx.tx.select({ companyId: briefs.companyId }).from(briefs).where(eq(briefs.id, input.briefId));
  await requirePermission(ctx, found(current).companyId, "briefs.manage");
  const [locked] = await ctx.tx.select().from(briefs).where(eq(briefs.id, input.briefId)).for("update");
  const brief = found(locked);
  const [existing] = await ctx.tx
    .select({ idea: marketingIdeas, client: clients.name, owner: members.name })
    .from(marketingIdeas)
    .leftJoin(clients, eq(clients.id, marketingIdeas.clientId))
    .leftJoin(members, eq(members.id, marketingIdeas.ownerId))
    .where(eq(marketingIdeas.briefId, brief.id))
    .limit(1);
  const idea = existing
    ? toIdea(existing.idea, existing.client, existing.owner)
    : await createIdea(ctx, { companyId: brief.companyId, briefId: brief.id, format: input.format, ...ideaFromBrief(brief) });
  return { idea, brief: brief.status === "received" ? toBrief(brief) : await setBriefStatus(ctx, { briefId: brief.id, status: "received" }) };
}

/** Portal side: the client answers a clarification request; the brief goes back to "new" for the team. */
export async function replyToBrief(ctx: Ctx, input: { briefId: string; reply: string }) {
  const [current] = await ctx.tx.select().from(briefs).where(eq(briefs.id, input.briefId));
  if (found(current).status !== "clarification") throw new AppError("invalid");
  const [row] = await ctx.tx
    .update(briefs)
    .set({ clientReply: input.reply, status: "new" })
    .where(eq(briefs.id, input.briefId))
    .returning();
  return toBrief(found(row));
}

// ---------- Ideas (idea bank → test lab → delivery) ----------

type IdeaRow = typeof marketingIdeas.$inferSelect;

function toIdea(r: IdeaRow, client: Localized | null, owner: Localized | null) {
  const { files, ...delivery } = r.delivery ?? {};
  return {
    id: r.id,
    stage: r.stage,
    title: r.title,
    client: client ?? EMPTY,
    clientId: r.clientId ?? undefined,
    briefId: r.briefId,
    format: r.format ?? EMPTY,
    owner: owner ?? EMPTY,
    ownerId: r.ownerId,
    hook: r.hook ?? EMPTY,
    message: r.message ?? EMPTY,
    versions: r.versions.length ? r.versions : undefined,
    ratings: r.ratings ?? undefined,
    delivery: r.delivery ? (delivery as Omit<IdeaDelivery, "files">) : undefined,
    videos: files?.length ? files : undefined,
  };
}

export async function listIdeas(ctx: Ctx, companyId: string) {
  const rows = await ctx.tx
    .select({ idea: marketingIdeas, client: clients.name, owner: members.name })
    .from(marketingIdeas)
    .leftJoin(clients, eq(clients.id, marketingIdeas.clientId))
    .leftJoin(members, eq(members.id, marketingIdeas.ownerId))
    .where(eq(marketingIdeas.companyId, companyId))
    .orderBy(desc(marketingIdeas.createdAt));
  return rows.map(({ idea, client, owner }) => toIdea(idea, client, owner));
}

/** New idea in the bank; from a brief it is linked to that brief's client. */
export async function createIdea(
  ctx: Ctx,
  input: { companyId: string; title: Localized; clientId?: string | null; briefId?: string | null; format?: Localized; hook?: Localized; message?: Localized },
) {
  const me = await requireMember(ctx, input.companyId);
  await requirePermission(ctx, input.companyId, "ideas.manage");
  let clientId = input.clientId ?? null;
  if (input.briefId) {
    const [brief] = await ctx.tx.select({ clientId: briefs.clientId }).from(briefs).where(eq(briefs.id, input.briefId));
    clientId = found(brief).clientId;
  }
  const [row] = await ctx.tx
    .insert(marketingIdeas)
    .values({ ...input, clientId, ownerId: me.id })
    .returning();
  return toIdea(row, null, me.name);
}

export async function updateIdea(
  ctx: Ctx,
  input: {
    ideaId: string;
    stage?: IdeaRow["stage"];
    title?: Localized;
    format?: Localized;
    hook?: Localized;
    message?: Localized;
    versions?: IdeaVersion[];
    ratings?: IdeaRatings | null;
    delivery?: IdeaDelivery | null;
    /** What the screen showed before this change: refused (conflict) if the client has answered since */
    seen?: { status: IdeaDelivery["status"]; rounds: number };
    /** Production task of this content (its revisions count toward the client's profitability) */
    taskId?: string | null;
  },
) {
  const { ideaId, seen, ...patch } = input;
  await requirePermission(ctx, await companyOfRow(ctx, marketingIdeas, ideaId), "ideas.manage");
  // Locked: the client may be answering from their portal at the same moment
  const [current] = await ctx.tx.select().from(marketingIdeas).where(eq(marketingIdeas.id, ideaId)).for("update");
  const before = found(current);
  if (seen && before.delivery && (before.delivery.status !== seen.status || (before.delivery.rounds ?? 0) !== seen.rounds)) throw new AppError("conflict");
  // Who answered is never taken from the team's screen: it stays while the client's answer stands
  if (patch.delivery) {
    const keeps = before.delivery?.answeredBy === "client" && before.delivery.status === patch.delivery.status;
    patch.delivery = { ...patch.delivery, answeredBy: keeps ? "client" : undefined };
  }
  // A delivery file is one of this company's own marketing files
  if (input.delivery?.files?.some((f) => f.path && !f.path.startsWith(`${before.companyId}/ideas/`))) throw new AppError("invalid");
  if (input.taskId) {
    const [task] = await ctx.tx.select({ companyId: tasks.companyId }).from(tasks).where(eq(tasks.id, input.taskId));
    if (found(task).companyId !== before.companyId) throw new AppError("not_found");
  }
  const [updated] = await ctx.tx.update(marketingIdeas).set(patch).where(eq(marketingIdeas.id, ideaId)).returning();
  const row = found(updated);
  // The client's answer: each new change request from the client is one revision on the production task
  const taskId = row.taskId;
  if (taskId && input.delivery?.status === "changes" && before.delivery?.status !== "changes") {
    await ctx.tx.update(tasks).set({ revisions: sql`${tasks.revisions} + 1` }).where(eq(tasks.id, taskId));
  }
  return toIdea(row, null, null);
}

// ---------- The client's own portal ----------

/** What was sent to this client for approval, newest first (the portal reader; needs «briefs»). */
export async function listClientDeliveries(ctx: Ctx, clientId: string): Promise<ClientDelivery[]> {
  const rows = rowsOf<{ id: string; title: Localized; format: Localized | null; delivery: IdeaDelivery }>(
    await ctx.tx.execute(sql`select id, title, format, delivery from private.portal_deliveries(${clientId}::uuid)`),
  );
  return rows.map(({ id, title, format, delivery }) => ({
    id,
    title,
    format: format ?? EMPTY,
    status: delivery.status,
    sentOn: delivery.sentOn,
    rounds: delivery.rounds ?? 0,
    feedback: delivery.feedback,
    files: delivery.files ?? [],
  }));
}

/**
 * The client approves a delivery or asks for changes, from their portal. The database checks that it is theirs,
 * still waiting, and the same files and round they were looking at (conflict otherwise), and logs the event.
 */
export async function answerDelivery(ctx: Ctx, input: DeliveryAnswer) {
  const files = sql`array(select jsonb_array_elements_text(${JSON.stringify(input.fileIds)}::jsonb))`;
  const [row] = rowsOf<{ answer: "ok" | "not_found" | "invalid" | "conflict" }>(
    await ctx.tx.execute(sql`select private.answer_delivery(${input.ideaId}::uuid, ${input.approve}::boolean, ${input.feedback ?? null}::text, ${input.rounds}::integer, ${files}) as answer`),
  );
  if (row.answer !== "ok") throw new AppError(row.answer);
}

export async function deleteIdea(ctx: Ctx, input: { ideaId: string }) {
  await requirePermission(ctx, await companyOfRow(ctx, marketingIdeas, input.ideaId), "ideas.manage");
  const deleted = await ctx.tx.delete(marketingIdeas).where(eq(marketingIdeas.id, input.ideaId)).returning({ id: marketingIdeas.id });
  found(deleted[0]);
}

// ---------- Sections: social accounts ----------

type AccountRow = typeof socialAccounts.$inferSelect;

function toAccount(r: AccountRow): SocialAccount {
  return {
    id: r.id,
    platform: r.platform,
    handle: r.handle,
    clientId: r.clientId,
    followers: r.followers,
    status: r.status,
    lastPost: r.lastPost ?? EMPTY,
  };
}

/** Company side: every account. Portal side: pass clientId (RLS limits it to the visitor's client). */
export async function listSocialAccounts(ctx: Ctx, filter: { companyId: string } | { clientId: string }) {
  const where = "companyId" in filter ? eq(socialAccounts.companyId, filter.companyId) : eq(socialAccounts.clientId, filter.clientId);
  const rows = await ctx.tx.select().from(socialAccounts).where(where).orderBy(asc(socialAccounts.createdAt));
  return rows.map(toAccount);
}

export async function createSocialAccount(
  ctx: Ctx,
  input: { clientId: string; platform: Platform; handle: string; followers?: number; status?: SocialAccount["status"]; lastPost?: Localized },
) {
  const [client] = await ctx.tx.select({ companyId: clients.companyId }).from(clients).where(eq(clients.id, input.clientId));
  const companyId = found(client).companyId;
  await requirePermission(ctx, companyId, "campaigns.manage");
  const [row] = await ctx.tx.insert(socialAccounts).values({ ...input, companyId }).returning();
  return toAccount(row);
}

export async function updateSocialAccount(
  ctx: Ctx,
  input: { accountId: string; handle?: string; followers?: number; status?: SocialAccount["status"]; lastPost?: Localized },
) {
  const { accountId, ...patch } = input;
  await requirePermission(ctx, await companyOfRow(ctx, socialAccounts, accountId), "campaigns.manage");
  const [row] = await ctx.tx.update(socialAccounts).set(patch).where(eq(socialAccounts.id, accountId)).returning();
  return toAccount(found(row));
}

export async function deleteSocialAccount(ctx: Ctx, input: { accountId: string }) {
  await requirePermission(ctx, await companyOfRow(ctx, socialAccounts, input.accountId), "campaigns.manage");
  const deleted = await ctx.tx.delete(socialAccounts).where(eq(socialAccounts.id, input.accountId)).returning({ id: socialAccounts.id });
  found(deleted[0]);
}

// ---------- Sections: campaigns ----------

type CampaignRow = typeof campaigns.$inferSelect;

function toCampaign(r: CampaignRow): Campaign & { briefId: string | null; metrics: CampaignRow["metrics"] } {
  return {
    id: r.id,
    name: r.name,
    clientId: r.clientId,
    channels: r.channels,
    stage: r.stage,
    progress: r.progress,
    start: r.startDate ?? "",
    end: r.endDate ?? "",
    spent: r.spent,
    briefId: r.briefId,
    metrics: r.metrics,
  };
}

/** Company side: every campaign. Portal side: pass clientId (the client follows its campaigns, read-only). */
export async function listCampaigns(ctx: Ctx, filter: { companyId: string } | { clientId: string }) {
  const where = "companyId" in filter ? eq(campaigns.companyId, filter.companyId) : eq(campaigns.clientId, filter.clientId);
  const rows = await ctx.tx.select().from(campaigns).where(where).orderBy(desc(campaigns.createdAt));
  return rows.map(toCampaign);
}

/** New campaign for a client; from a brief it takes that brief's client. */
export async function createCampaign(
  ctx: Ctx,
  input: {
    clientId?: string;
    briefId?: string | null;
    name: Localized;
    channels: Platform[];
    stage?: Campaign["stage"];
    start?: string | null;
    end?: string | null;
  },
) {
  let clientId = input.clientId;
  if (input.briefId) {
    const [brief] = await ctx.tx.select({ clientId: briefs.clientId }).from(briefs).where(eq(briefs.id, input.briefId));
    clientId = found(brief).clientId;
  }
  if (!clientId) throw new AppError("invalid");
  if (input.start && input.end && input.end < input.start) throw new AppError("invalid");
  const [client] = await ctx.tx.select({ companyId: clients.companyId }).from(clients).where(eq(clients.id, clientId));
  const companyId = found(client).companyId;
  await requirePermission(ctx, companyId, "campaigns.manage");
  const [row] = await ctx.tx
    .insert(campaigns)
    .values({
      companyId,
      clientId,
      briefId: input.briefId ?? null,
      name: input.name,
      channels: input.channels,
      stage: input.stage ?? "planning",
      startDate: input.start ?? null,
      endDate: input.end ?? null,
    })
    .returning();
  await emitEvent(ctx, companyId, { type: "campaign.created", payload: { campaignId: row.id, clientId } });
  return toCampaign(row);
}

export async function updateCampaign(
  ctx: Ctx,
  input: {
    campaignId: string;
    name?: Localized;
    channels?: Platform[];
    stage?: Campaign["stage"];
    progress?: number;
    start?: string | null;
    end?: string | null;
    spent?: number;
    metrics?: Partial<Record<Platform, ChannelMetrics>>;
  },
) {
  const [current] = await ctx.tx.select().from(campaigns).where(eq(campaigns.id, input.campaignId));
  const before = found(current);
  await requirePermission(ctx, before.companyId, "campaigns.manage");
  const start = input.start !== undefined ? input.start : before.startDate;
  const end = input.end !== undefined ? input.end : before.endDate;
  if (start && end && end < start) throw new AppError("invalid");
  const [row] = await ctx.tx
    .update(campaigns)
    .set({
      name: input.name,
      channels: input.channels,
      stage: input.stage,
      // Finishing a campaign completes its progress
      progress: input.stage === "done" ? 1 : input.progress,
      startDate: input.start,
      endDate: input.end,
      spent: input.spent,
      metrics: input.metrics,
    })
    .where(eq(campaigns.id, input.campaignId))
    .returning();
  const after = found(row);
  if (input.stage && input.stage !== before.stage) {
    await emitEvent(ctx, after.companyId, { type: `campaign.${input.stage}`, payload: { campaignId: after.id, clientId: after.clientId } });
  }
  return toCampaign(after);
}

export async function deleteCampaign(ctx: Ctx, input: { campaignId: string }) {
  await requirePermission(ctx, await companyOfRow(ctx, campaigns, input.campaignId), "campaigns.manage");
  const deleted = await ctx.tx.delete(campaigns).where(eq(campaigns.id, input.campaignId)).returning({ id: campaigns.id });
  found(deleted[0]);
}

// ---------- Sections: budgets and channel stats (computed) ----------

const overlapsMonth = (c: CampaignRow, from: string, to: string) => (!c.startDate || c.startDate <= to) && (!c.endDate || c.endDate >= from);

const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;

/**
 * The part of a campaign's spend that falls in one month. `spent` is one figure for the whole campaign, so it
 * is spread evenly over its days; a campaign without both dates counts whole (its span is unknown).
 */
export function spentIn(c: Pick<CampaignRow, "startDate" | "endDate" | "spent">, from: string, to: string) {
  if (!c.startDate || !c.endDate || c.endDate < c.startDate) return c.spent;
  const start = c.startDate > from ? c.startDate : from;
  const end = c.endDate < to ? c.endDate : to;
  if (start > end) return 0;
  const total = dayNumber(c.endDate) - dayNumber(c.startDate) + 1;
  return (c.spent * (dayNumber(end) - dayNumber(start) + 1)) / total;
}

/**
 * This month's budget per client (the month on the company's calendar): allocated = the client's monthly budget, spent = what its campaigns
 * that run during this month have spent. Shape of `budgets` in sections-mock.ts.
 */
export async function getClientBudgets(ctx: Ctx, companyId: string, at = new Date()) {
  const days = monthDays(localParts(at, await getCompanyTimeZone(ctx, companyId)).date.slice(0, 7));
  const [from, to] = [days[0], days[days.length - 1]];
  const [clientRows, campaignRows] = await Promise.all([
    ctx.tx.select({ id: clients.id, allocated: clients.monthlyBudget }).from(clients).where(and(eq(clients.companyId, companyId), eq(clients.kind, "client"))).orderBy(asc(clients.createdAt)),
    ctx.tx.select().from(campaigns).where(eq(campaigns.companyId, companyId)),
  ]);
  return clientRows.map((c) => ({
    clientId: c.id,
    allocated: c.allocated,
    spent: Math.round(campaignRows.filter((k) => k.clientId === c.id && overlapsMonth(k, from, to)).reduce((sum, k) => sum + spentIn(k, from, to), 0)),
  }));
}

/**
 * Per platform: how many campaigns use it, and totals from the campaigns' per-channel metrics.
 * conversion is a percentage (conversions / results); spendShare is 0–1 of all channel spend.
 */
export async function getChannelStats(ctx: Ctx, companyId: string): Promise<ChannelStat[]> {
  const rows = await ctx.tx.select().from(campaigns).where(eq(campaigns.companyId, companyId));
  const totals = new Map<Platform, ChannelMetrics & { campaigns: number }>();
  for (const k of rows) {
    for (const platform of k.channels) {
      const t = totals.get(platform) ?? { campaigns: 0, reach: 0, results: 0, conversions: 0, spend: 0 };
      const m = k.metrics[platform];
      t.campaigns += 1;
      if (m) {
        t.reach += m.reach;
        t.results += m.results;
        t.conversions += m.conversions;
        t.spend += m.spend;
      }
      totals.set(platform, t);
    }
  }
  const allSpend = [...totals.values()].reduce((sum, t) => sum + t.spend, 0);
  const round = (n: number, digits = 1) => roundTo(n, digits);
  return [...totals.entries()]
    .map(([platform, t]) => ({
      platform,
      campaigns: t.campaigns,
      reach: t.reach,
      costPerResult: t.results ? round(t.spend / t.results) : 0,
      conversion: t.results ? round((t.conversions / t.results) * 100) : 0,
      spendShare: allSpend ? round(t.spend / allSpend, 3) : 0,
    }))
    .sort((a, b) => b.spendShare - a.spendShare || b.campaigns - a.campaigns);
}

