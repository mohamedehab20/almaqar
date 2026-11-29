import { eq } from "drizzle-orm";
import { companies, furniture, members, rooms, workSettings, zones, type Localized } from "@/db/schema";
import type { Ctx } from "@/server/context";
import { AppError } from "@/server/errors";
import { found, requireMember } from "@/server/membership";
import { requirePermission } from "@/server/permissions";
import { listActivity } from "@/modules/events/service";
import { localParts, readWorkSettings } from "@/modules/hours/calc";
import { defaultOffice } from "./layout";
import type { ActivityItem, FurnitureItem, Room, Zone } from "./model";
import type { Department, Member, PresenceStatus } from "@/modules/company/model";
import { toMember, listMembers, listDepartments } from "@/modules/company/service";

/** Presence: any member may set their own status and current task. */
export async function setMyStatus(ctx: Ctx, input: { companyId: string; status: PresenceStatus; currentTask?: Localized | null }) {
  const me = await requireMember(ctx, input.companyId);
  const [row] = await ctx.tx
    .update(members)
    .set({ status: input.status, ...(input.currentTask !== undefined && { currentTask: input.currentTask }) })
    .where(eq(members.id, me.id))
    .returning();
  return toMember(found(row));
}

// ---------- Floor plan ----------

export async function getFloorPlan(ctx: Ctx, companyId: string) {
  const [company] = await ctx.tx.select({ floor: companies.floor }).from(companies).where(eq(companies.id, companyId));
  const [roomRows, furnitureRows, zoneRows] = await Promise.all([
    ctx.tx.select().from(rooms).where(eq(rooms.companyId, companyId)),
    ctx.tx.select().from(furniture).where(eq(furniture.companyId, companyId)),
    ctx.tx.select().from(zones).where(eq(zones.companyId, companyId)),
  ]);
  return {
    floor: found(company).floor,
    rooms: roomRows.map((r): Room => ({ id: r.id, type: r.type, code: r.code ?? undefined, x: r.x, y: r.y, w: r.w, h: r.h })),
    furniture: furnitureRows.map(
      (f): FurnitureItem => ({ id: f.id, kind: f.kind, roomId: f.roomId, memberId: f.memberId ?? undefined, x: f.x, y: f.y, w: f.w, h: f.h }),
    ),
    zones: zoneRows.map((z): Zone => ({ id: z.id, roomId: z.roomId, departmentId: z.departmentId, x: z.x, y: z.y, w: z.w, h: z.h })),
  };
}

/** Replaces the whole floor plan in one go (the floor editor saves everything together). */
export async function saveFloorPlan(
  ctx: Ctx,
  input: {
    companyId: string;
    rooms: Omit<Room, "id">[];
    furniture: (Omit<FurnitureItem, "id" | "roomId"> & { roomIndex: number })[];
    zones: (Omit<Zone, "id" | "roomId"> & { roomIndex: number })[];
  },
) {
  await requirePermission(ctx, input.companyId, "company.settings");
  const { companyId } = input;
  await ctx.tx.delete(rooms).where(eq(rooms.companyId, companyId)); // cascades to furniture and zones
  const roomRows = input.rooms.length
    ? await ctx.tx
        .insert(rooms)
        .values(input.rooms.map((r) => ({ companyId, type: r.type, code: r.code, x: r.x, y: r.y, w: r.w, h: r.h })))
        .returning({ id: rooms.id })
    : [];
  const roomId = (i: number) => {
    const room = roomRows[i];
    if (!room) throw new AppError("invalid");
    return room.id;
  };
  if (input.furniture.length) {
    await ctx.tx.insert(furniture).values(
      input.furniture.map((f) => ({ companyId, roomId: roomId(f.roomIndex), kind: f.kind, memberId: f.memberId, x: f.x, y: f.y, w: f.w, h: f.h })),
    );
  }
  if (input.zones.length) {
    await ctx.tx
      .insert(zones)
      .values(input.zones.map((z) => ({ companyId, roomId: roomId(z.roomIndex), departmentId: z.departmentId, x: z.x, y: z.y, w: z.w, h: z.h })));
  }
  return getFloorPlan(ctx, companyId);
}

// ---------- Main hall ----------

export type MainHallData = {
  meId: string;
  members: Member[];
  departments: Department[];
  rooms: Room[];
  furniture: FurnitureItem[];
  zones: Zone[];
  floor: { widthM: number; depthM: number };
  activity: ActivityItem[];
};

/**
 * The main hall of a real company: its people (with live presence), departments, the saved floor plan or,
 * until one is drawn, a starting office with a desk per person, and the latest activity (company time).
 */
export async function getMainHall(ctx: Ctx, companyId: string): Promise<MainHallData> {
  const me = await requireMember(ctx, companyId);
  const [people, depts, plan, events, [work]] = await Promise.all([
    listMembers(ctx, companyId),
    listDepartments(ctx, companyId),
    getFloorPlan(ctx, companyId),
    listActivity(ctx, companyId, 20),
    ctx.tx.select({ timeZone: workSettings.timeZone }).from(workSettings).where(eq(workSettings.companyId, companyId)),
  ]);
  const timeZone = readWorkSettings(work).timeZone;
  const owner = people.find((p) => p.role === "owner");
  const office = plan.rooms.length ? plan : defaultOffice(depts, people.map((p) => ({ id: p.id, departmentId: p.departmentId || null })), owner?.id ?? null);
  return {
    meId: me.id,
    members: people.map((p) => ({ id: p.id, name: p.name, title: p.title, departmentId: p.departmentId, status: p.status, currentTask: p.currentTask })),
    departments: depts,
    rooms: office.rooms,
    furniture: office.furniture,
    zones: office.zones,
    floor: plan.floor ?? { widthM: 18.5, depthM: 12.2 },
    activity: events.map((e) => ({ id: e.id, time: localParts(e.time, timeZone).time, text: e.text })),
  };
}
