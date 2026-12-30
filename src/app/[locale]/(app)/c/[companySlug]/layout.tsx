import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { AppShell } from "@/components/layout/app-shell";
import { redirect } from "@/i18n/navigation";
import { currentUserId, demoCompany, members } from "@/modules/company/mock";
import { homeSlug } from "@/modules/auth/session";
import { getCompanyContext } from "@/modules/company/queries";

export default async function CompanyLayout({ children, params }: LayoutProps<"/[locale]/c/[companySlug]">) {
  const { locale, companySlug } = await params;
  setRequestLocale(locale);
  const lang = locale as "ar" | "en";

  // Signed in and a member: the real company
  // One read for the company, the caller's membership and permissions, and the time zone (shared with the page)
  const current = await getCompanyContext(companySlug);
  if (current) {
    return (
      <AppShell
        companySlug={companySlug}
        userName={current.me.name[lang] || current.me.name.ar || current.me.name.en}
        signedIn
        memberId={current.me.id}
        presence={{ companyId: current.company.id, status: current.me.status }}
        access={current.access}
        timeZone={current.timeZone}
      >
        {children}
      </AppShell>
    );
  }

  // Signed in but not a member: their own company, or /join to create one. The demo is for guests only.
  if (current === null && companySlug === demoCompany.slug) {
    const slug = await homeSlug();
    redirect({ href: slug ? `/c/${slug}` : "/join", locale });
  }

  // Otherwise only the public demo is open (its screens still use mock data)
  if (companySlug !== demoCompany.slug) {
    if (current === null) notFound(); // signed in, but not a member of this company
    redirect({ href: { pathname: "/login", query: { next: `${locale === "en" ? "/en" : ""}/c/${companySlug}` } }, locale });
  }
  const user = members.find((m) => m.id === currentUserId)!;
  return (
    <AppShell companySlug={companySlug} userName={user.name[lang]}>
      {children}
    </AppShell>
  );
}
