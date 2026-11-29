import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getSignedInCompany } from "@/modules/company/queries";
import { clients as demoClients } from "@/modules/marketing/sections-mock";
import { SalesView } from "@/modules/sales/components/sales-view";
import { orders as demoOrders, suppliers as demoSuppliers } from "@/modules/sales/mock";
import type { SalesData } from "@/modules/sales/model";
import { getSalesRoom } from "@/modules/sales/queries";

export async function generateMetadata({ params }: PageProps<"/[locale]/c/[companySlug]/sales">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "sales" });
  return { title: t("navTitle") };
}

const party = ({ id, name }: { id: string; name: { ar: string; en: string } }) => ({ id, name });
const demoData: SalesData = { orders: demoOrders, clients: demoClients.map(party), suppliers: demoSuppliers.map(party) };

/** Sales: sale orders to clients and purchase orders from suppliers. The demo keeps its changes in the browser. */
export default async function SalesPage({ params }: PageProps<"/[locale]/c/[companySlug]/sales">) {
  const { locale, companySlug } = await params;
  setRequestLocale(locale);
  const current = await getSignedInCompany(companySlug);
  if (!current) return <SalesView data={demoData} companyId={null} />;
  return <SalesView data={await getSalesRoom(current.company.id)} companyId={current.company.id} />;
}
