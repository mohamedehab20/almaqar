"use server";

import { z } from "zod";
import { action } from "@/server/action";
import { withUser } from "@/server/session";
import { companyInput, id, optionalLocalized } from "@/server/validation";
import * as svc from "./service";

const presence = z.enum(["available", "busy", "meeting", "restroom", "waiting", "away", "offline"]);
const rect = { x: z.number(), y: z.number(), w: z.number().positive(), h: z.number().positive() };

export const setMyStatus = action(
  companyInput.extend({ status: presence, currentTask: optionalLocalized(140).nullable().optional() }),
  (input) => withUser((ctx) => svc.setMyStatus(ctx, input)),
);

export const saveFloorPlan = action(
  companyInput.extend({
    rooms: z.array(z.object({ type: z.enum(["meeting", "ceo", "open"]), code: z.string().max(20).optional(), ...rect })).max(100),
    furniture: z
      .array(z.object({ roomIndex: z.number().int().min(0), kind: z.enum(["desk", "meetingTable"]), memberId: id.optional(), ...rect }))
      .max(500),
    zones: z.array(z.object({ roomIndex: z.number().int().min(0), departmentId: id, ...rect })).max(100),
  }),
  (input) => withUser((ctx) => svc.saveFloorPlan(ctx, input)),
);
