import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { DocumentsView } from "@/modules/documents/components/documents-view";

export async function generateMetadata({ params }: PageProps<"/[locale]/c/[companySlug]/hr/documents">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "documents" });
  return { title: t("title") };
}

/** HR → «إدارة المستندات» (HR’s layout guards it with hr.view): the PDF-OS editor (public/tools/pdf-os). It runs in the browser; nothing is sent to the server. */
export default async function DocumentsPage({ params }: PageProps<"/[locale]/c/[companySlug]/hr/documents">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <DocumentsView />;
}
