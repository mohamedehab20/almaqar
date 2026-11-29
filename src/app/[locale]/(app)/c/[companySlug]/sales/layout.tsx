import { redirect } from "@/i18n/navigation";
import { isComingSoon } from "@/lib/rooms";

/** Closed while "sales" is in COMING_SOON_ROOMS (src/lib/rooms.ts); the proxy normally redirects first. */
export default async function RoomLayout({ children, params }: LayoutProps<"/[locale]/c/[companySlug]/sales">) {
  const { locale, companySlug } = await params;
  if (isComingSoon("sales")) redirect({ href: `/c/${companySlug}`, locale });
  return children;
}
