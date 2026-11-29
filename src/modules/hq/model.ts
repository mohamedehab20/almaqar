/** hq: the domain types, constants and small rules. The service, the screens and the demo data all use these. */
export type { Localized } from "@/lib/localized";
import type { Localized } from "@/lib/localized";

export type PresenceStatus = "available" | "busy" | "meeting" | "restroom" | "waiting" | "away" | "offline";

/** Statuses a person can pick for themselves (offline is set by the system) */
export const selectableStatuses: PresenceStatus[] = ["available", "busy", "meeting", "restroom", "waiting", "away"];

export type Member = {
  id: string;
  name: Localized;
  title: Localized;
  departmentId: string;
  status: PresenceStatus;
  currentTask?: Localized;
};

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

export type DepartmentColor = "blue" | "violet" | "amber" | "emerald";

/** active: false = stopped (kept with its members, not offered for new ones). managerId: who runs it. */
export type Department = { id: string; name: Localized; color: DepartmentColor; active?: boolean; managerId?: string | null };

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
