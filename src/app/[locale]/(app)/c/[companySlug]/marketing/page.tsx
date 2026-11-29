import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getCompanyContext } from "@/modules/company/queries";
import { briefs as demoBriefs } from "@/modules/marketing/briefs-mock";
import { MarketingView } from "@/modules/marketing/components/marketing-view";
import { ideas as demoIdeas } from "@/modules/marketing/mock";
import type { MarketingData } from "@/modules/marketing/model";
import { getMarketingRoom } from "@/modules/marketing/queries";
import { accounts, budgets, campaigns, channels, clients } from "@/modules/marketing/sections-mock";
import { computeProfitability } from "@/modules/profitability/calc";
import { DEMO_SETTINGS, demoProfitInputs } from "@/modules/profitability/demo";

export async function generateMetadata({ params }: PageProps<"/[locale]/c/[companySlug]/marketing">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "marketing" });
  return { title: t("navTitle") };
}

const demoData: MarketingData = { ideas: demoIdeas, briefs: demoBriefs, clients, accounts, campaigns, budgets, channels };

/** The marketing room. Who sees client profitability is decided by the room loader (marketing/room.ts). */
export default async function MarketingPage({ params }: PageProps<"/[locale]/c/[companySlug]/marketing">) {
  const { locale, companySlug } = await params;
  setRequestLocale(locale);
  const current = await getCompanyContext(companySlug);
  if (!current) {
    return <MarketingView data={demoData} profitability={computeProfitability(demoProfitInputs())} profitSettings={DEMO_SETTINGS} companyId={null} />;
  }
  const room = await getMarketingRoom(current.company.id, current.permissions);
  return <MarketingView data={room.data} profitability={room.profitability} profitSettings={room.profitSettings} companyId={current.company.id} />;
}
