import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { MarketingView, type MarketingData } from "@/modules/marketing/components/marketing-view";
import { briefs as demoBriefs } from "@/modules/marketing/briefs-mock";
import { ideas as demoIdeas } from "@/modules/marketing/mock";
import { listBriefs, listCampaigns, listClients, listIdeas, listSocialAccounts, getClientBudgets, getChannelStats } from "@/modules/marketing/queries";
import { accounts, budgets, campaigns, channels, clients } from "@/modules/marketing/sections-mock";
import { getSignedInCompany } from "@/modules/hq/queries";
import { getMyPermissions } from "@/modules/permissions/queries";
import { computeProfitability, type ProfitReport, type ProfitSettings } from "@/modules/profitability/calc";
import { DEMO_SETTINGS, demoProfitInputs } from "@/modules/profitability/demo";
import { getProfitabilityReport, getProfitabilitySettings } from "@/modules/profitability/queries";

export async function generateMetadata({ params }: PageProps<"/[locale]/c/[companySlug]/marketing">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "marketing" });
  return { title: t("navTitle") };
}

export default async function MarketingPage({ params }: PageProps<"/[locale]/c/[companySlug]/marketing">) {
  const { locale, companySlug } = await params;
  setRequestLocale(locale);

  // Client profitability is computed here, on the server: the real company for the owner and whoever has
  // profitability.view (Admin by default); the sample clients in the public demo; nothing for the rest.
  // «إعدادات الربحية» (the costs behind it) are the owner's only.
  let profitability: ProfitReport | null = null;
  let profitSettings: ProfitSettings | null = null;
  const current = await getSignedInCompany(companySlug);
  const data = current ? await companyData(current.company.id) : demoData;
  if (!current) {
    profitability = computeProfitability(demoProfitInputs());
    profitSettings = DEMO_SETTINGS;
  } else if ((await getMyPermissions(current.company.id)).scopes["profitability.view"]) {
    const owner = current.me.role === "owner";
    [profitability, profitSettings] = await Promise.all([getProfitabilityReport(current.company.id), owner ? getProfitabilitySettings(current.company.id) : null]);
  }
  return <MarketingView data={data} profitability={profitability} profitSettings={profitSettings} companyId={current?.company.id ?? null} />;
}

const demoData: MarketingData = { ideas: demoIdeas, briefs: demoBriefs, clients, accounts, campaigns, budgets, channels };

/** The company's marketing data. A list the member may not read shows empty rather than failing the room. */
async function companyData(companyId: string): Promise<MarketingData> {
  const orEmpty = <T,>(load: Promise<T[]>) => load.catch((): T[] => []);
  const [ideas, briefs, clientList, accountList, campaignList, budgetList, channelList] = await Promise.all([
    orEmpty(listIdeas(companyId)),
    orEmpty(listBriefs(companyId)),
    orEmpty(listClients(companyId)),
    orEmpty(listSocialAccounts(companyId)),
    orEmpty(listCampaigns(companyId)),
    orEmpty(getClientBudgets(companyId)),
    orEmpty(getChannelStats(companyId)),
  ]);
  return { ideas, briefs, clients: clientList, accounts: accountList, campaigns: campaignList, budgets: budgetList, channels: channelList };
}
