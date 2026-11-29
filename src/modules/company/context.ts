/** The caller's company context: built from the company core plus what each room contributes (permissions, closed rooms, time zone). */

import type { Ctx } from "@/server/context";
import { getMyPermissions } from "@/server/permissions";
import { ROOM_VIEW } from "@/modules/permissions/catalog";
import { disabledRooms } from "@/modules/departments/service";
import { getCompanyTimeZone } from "@/modules/hours/service";
import { getCompanyBySlug } from "./service";

/**
 * Everything the company shell and the rooms need to know about the caller at /c/<slug>, in one read:
 * the company, their membership, their permissions, the rooms they may open and the company's time zone.
 * null: signed in, but not a member of that company.
 */
export async function getCompanyContext(ctx: Ctx, slug: string) {
  const current = await getCompanyBySlug(ctx, slug);
  if (!current) return null;
  const companyId = current.company.id;
  const [permissions, closed, timeZone] = await Promise.all([
    getMyPermissions(ctx, companyId),
    disabledRooms(ctx, companyId),
    getCompanyTimeZone(ctx, companyId),
  ]);
  const rooms = Object.entries(ROOM_VIEW)
    .filter(([room, key]) => permissions.scopes[key] && !closed.includes(room))
    .map(([room]) => room);
  return { ...current, permissions, access: { owner: permissions.owner, closed, rooms }, timeZone };
}

export type CompanyContext = NonNullable<Awaited<ReturnType<typeof getCompanyContext>>>;
