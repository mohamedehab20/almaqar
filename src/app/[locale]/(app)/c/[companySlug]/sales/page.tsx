import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getSignedInCompany } from "@/modules/hq/queries";
import { listClients } from "@/modules/marketing/queries";
import { clients as demoClients } from "@/modules/marketing/sections-mock";
import { SalesView, type SalesData } from "@/modules/sales/components/sales-view";
import { orders as demoOrders, suppliers as demoSuppliers } from "@/modules/sales/mock";
import { listOrders, listSuppliers } from "@/modules/sales/queries";

export async function generateMetadata({ params }: PageProps<"/[locale]/c/[companySlug]/sales">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "sales" });
  return { title: t("navTitle") };
}

/** Sales: sale orders to clients and purchase orders from suppliers. The demo keeps its changes in the browser. */
export default async function SalesPage({ params }: PageProps<"/[locale]/c/[companySlug]/sales">) {
  const { locale, companySlug } = await params;
  setRequestLocale(locale);
  const current = await getSignedInCompany(companySlug);
  const party = ({ id, name }: { id: string; name: { ar: string; en: string } }) => ({ id, name });
  if (!current) {
    const demo: SalesData = { orders: demoOrders, clients: demoClients.map(party), suppliers: demoSuppliers.map(party) };
    return <SalesView data={demo} companyId={null} />;
  }
  const companyId = current.company.id;
  const [orders, suppliers, clients] = await Promise.all([
    listOrders(companyId),
    listSuppliers(companyId),
    // Members without access to the client list still see their orders, with the client's name left blank
    listClients(companyId).catch(() => []),
  ]);
  return <SalesView data={{ orders, clients: clients.map(party), suppliers: suppliers.map(party) }} companyId={companyId} />;
}
