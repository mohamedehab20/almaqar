import type { Localized } from "@/lib/localized";
/** company: the company core every room depends on (members, departments, presence). */



export type PresenceStatus = "available" | "busy" | "meeting" | "restroom" | "waiting" | "away" | "offline";



export type Member = {
  id: string;
  name: Localized;
  title: Localized;
  departmentId: string;
  status: PresenceStatus;
  currentTask?: Localized;
};



export type DepartmentColor = "blue" | "violet" | "amber" | "emerald";



/** active: false = stopped (kept with its members, not offered for new ones). managerId: who runs it. */
export type Department = { id: string; name: Localized; color: DepartmentColor; active?: boolean; managerId?: string | null };
