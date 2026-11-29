import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AgentsView } from "@/modules/agents/components/agents-view";
import { agents as demoAgents } from "@/modules/agents/mock";
import { listAgents } from "@/modules/agents/queries";
import { getSignedInCompany } from "@/modules/company/queries";

export async function generateMetadata({ params }: PageProps<"/[locale]/c/[companySlug]/agents">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "agents" });
  return { title: t("navTitle") };
}

/** «الجراب»: the company's AI agents. The demo keeps its changes in the browser. */
export default async function AgentsPage({ params }: PageProps<"/[locale]/c/[companySlug]/agents">) {
  const { locale, companySlug } = await params;
  setRequestLocale(locale);
  const current = await getSignedInCompany(companySlug);
  if (!current) return <AgentsView data={demoAgents} companyId={null} />;
  return <AgentsView data={await listAgents(current.company.id)} companyId={current.company.id} />;
}
