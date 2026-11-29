import "server-only";
import { cache } from "react";
import { withUser } from "@/server/session";
import { getCompanyContext } from "@/modules/company/queries";
import * as svc from "./service";

export const getPermissionsOverview = cache((companyId: string) => withUser((ctx) => svc.getPermissionsOverview(ctx, companyId)));

/**
 * Rooms the signed-in member may open at /c/<slug> (keys of ROOM_VIEW), rooms the company turned off in
 * «إدارة الأقسام» (`closed`, hidden for everyone), and whether they are the owner.
 * null: not a signed-in member (the public demo), where every room stays open.
 */
export const getRoomAccess = cache(async (slug: string) => (await getCompanyContext(slug))?.access ?? null);
