import { optional, type Ctx } from "@/server/context";
import { hasPermission, type MyPermissions } from "@/server/permissions";
import { getProfitabilityReport, getProfitabilitySettings } from "@/modules/profitability/service";
import { listClients } from "@/modules/clients/service";
import type { Client, MarketingData } from "./model";
import * as svc from "./service";

/** The company's clients as the marketing room shows them: with the ideas waiting on each. */
export async function listMarketingClients(ctx: Ctx, companyId: string): Promise<Client[]> {
  const list = await listClients(ctx, companyId);
  const active = await svc.countDeliveryIdeas(ctx, companyId);
  // Contract files open with clients.view only (files/access.ts): without it the room shows none
  const contracts = await hasPermission(ctx, companyId, "clients.view");
  return list.map(({ id, name, industry, manager, monthlyBudget, status, contractPath }) => ({
    id,
    name,
    industry,
    manager,
    monthlyBudget,
    status,
    activeCampaigns: active[id] ?? 0,
    contractPath: contracts ? (contractPath ?? undefined) : undefined,
  }));
}

/**
 * The whole marketing room in one transaction. A list the member may not read shows empty rather than
 * failing the room. Client profitability: for whoever has profitability.view; its settings for the owner only.
 */
export async function getMarketingRoom(ctx: Ctx, companyId: string, permissions: MyPermissions) {
  const data: MarketingData = {
    ideas: await optional(ctx, [], (c) => svc.listIdeas(c, companyId)),
    briefs: await optional(ctx, [], (c) => svc.listBriefs(c, { companyId })),
    clients: await optional(ctx, [], (c) => listMarketingClients(c, companyId)),
    accounts: await optional(ctx, [], (c) => svc.listSocialAccounts(c, { companyId })),
    campaigns: await optional(ctx, [], (c) => svc.listCampaigns(c, { companyId })),
    budgets: await optional(ctx, [], (c) => svc.getClientBudgets(c, companyId)),
    channels: await optional(ctx, [], (c) => svc.getChannelStats(c, companyId)),
  };
  const canSeeProfit = Boolean(permissions.scopes["profitability.view"]);
  const profitability = canSeeProfit ? await getProfitabilityReport(ctx, companyId) : null;
  const profitSettings = canSeeProfit && permissions.owner ? await getProfitabilitySettings(ctx, companyId) : null;
  return { data, profitability, profitSettings };
}
