import { DoorClosed, ShieldX } from "lucide-react";
import { useTranslations } from "next-intl";
import { getLocale } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { isComingSoon, type GuardedRoom } from "@/lib/rooms";
import { getRoomAccess } from "../queries";

/** Shown instead of a room (or page) the member has no permission for, or that the company turned off. */
export function NoAccess({ companySlug, closed = false }: { companySlug: string; closed?: boolean }) {
  const t = useTranslations(closed ? "permissions.roomClosed" : "permissions.noAccess");
  const Icon = closed ? DoorClosed : ShieldX;
  return (
    <div className="grid min-h-0 flex-1 place-items-center overflow-y-auto p-6">
      <div className="flex max-w-md flex-col items-center gap-4 rounded-xl bg-surface-container-lowest p-8 text-center shadow-ambient">
        <span className="grid size-16 place-items-center rounded-full bg-danger/10 text-danger">
          <Icon className="size-8" aria-hidden />
        </span>
        <h2 className="text-2xl font-black">{t("title")}</h2>
        <p className="text-on-surface-variant">{t("body")}</p>
        <Link href={`/c/${companySlug}`} className="font-semibold text-primary hover:underline">
          {t("back")}
        </Link>
      </div>
    </div>
  );
}

/**
 * Wraps a room's pages: a signed-in member without the room's `.view` permission gets NoAccess.
 * A room marked `soon` (src/lib/rooms.ts) goes back to the main hall for everyone; the proxy usually redirects first.
 * The public demo stays open otherwise. The server still checks every action on its own.
 */
export async function RoomGuard({ companySlug, room, children }: { companySlug: string; room: GuardedRoom; children: React.ReactNode }) {
  if (isComingSoon(room)) redirect({ href: `/c/${companySlug}`, locale: await getLocale() });
  const access = await getRoomAccess(companySlug);
  if (access?.closed.includes(room)) return <NoAccess companySlug={companySlug} closed />;
  if (access && !access.rooms.includes(room)) return <NoAccess companySlug={companySlug} />;
  return children;
}
