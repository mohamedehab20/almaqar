import { optional, type Ctx } from "@/server/context";
import type { MyPermissions } from "@/server/permissions";
import { getProfitabilityReport, getProfitabilitySettings } from "@/modules/profitability/service";
import type { MarketingData } from "./model";
import * as svc from "./service";

/**
 * The whole marketing room in one transaction. A list the member may not read shows empty rather than
 * failing the room. Client profitability: for whoever has profitability.view; its settings for the owner only.
 */
export async function getMarketingRoom(ctx: Ctx, companyId: string, permissions: MyPermissions) {
  const data: MarketingData = {
    ideas: await optional(ctx, [], (c) => svc.listIdeas(c, companyId)),
    briefs: await optional(ctx, [], (c) => svc.listBriefs(c, { companyId })),
    clients: await optional(ctx, [], (c) => svc.listClients(c, companyId)),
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
