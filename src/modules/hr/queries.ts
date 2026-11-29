import "server-only";
import { cache } from "react";
import { withUser } from "@/server/session";
import * as svc from "./service";

export const getEmployeesRoom = cache((companyId: string) => withUser((ctx) => svc.getEmployeesRoom(ctx, companyId)));
