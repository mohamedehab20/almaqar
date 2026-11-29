import "server-only";
import { cache } from "react";
import { withUser } from "@/server/session";
import * as svc from "./service";

/** The sales room in one transaction. */
export const getSalesRoom = cache((companyId: string) => withUser((ctx) => svc.getSalesRoom(ctx, companyId)));
