import { redirect } from "@/i18n/navigation";
import { isComingSoon } from "@/lib/rooms";

/** Closed while "agents" is in COMING_SOON_ROOMS (src/lib/rooms.ts); the proxy normally redirects first. */
export default async function RoomLayout({ children, params }: LayoutProps<"/[locale]/c/[companySlug]/agents">) {
  const { locale, companySlug } = await params;
  if (isComingSoon("agents")) redirect({ href: `/c/${companySlug}`, locale });
  return children;
}
