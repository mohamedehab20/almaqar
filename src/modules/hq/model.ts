/** hq: the domain types, constants and small rules. The service, the screens and the demo data all use these. */
export type { Localized } from "@/lib/localized";
import type { Localized } from "@/lib/localized";
import { PresenceStatus } from "@/modules/company/model";

/** Statuses a person can pick for themselves (offline is set by the system) */
export const selectableStatuses: PresenceStatus[] = ["available", "busy", "meeting", "restroom", "waiting", "away"];

/** Floor-plan units: the whole floor is 1000 × 650 (≈ 18.50m × 12.20m). */
export type Room = {
  id: string;
  type: "meeting" | "ceo" | "open";
  code?: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type FurnitureItem = {
  id: string;
  kind: "desk" | "meetingTable";
  roomId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** "Business object" binding: a desk belongs to a member */
  memberId?: string;
};

/** A department's area inside a room (e.g. sections of the open workspace) */
export type Zone = {
  id: string;
  roomId: string;
  departmentId: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type ActivityItem = { id: string; time: string; text: Localized };
