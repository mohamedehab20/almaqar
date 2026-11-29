import "server-only";
import { cache } from "react";
import type { MyPermissions } from "@/server/permissions";
import { withUser } from "@/server/session";
import { getMarketingRoom as getMarketingRoomSvc } from "./room";

/** The marketing room in one transaction (see room.ts). */
export const getMarketingRoom = cache((companyId: string, permissions: MyPermissions) => withUser((ctx) => getMarketingRoomSvc(ctx, companyId, permissions)));
