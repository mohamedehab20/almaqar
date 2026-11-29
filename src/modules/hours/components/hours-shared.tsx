/** Styles, types and small helpers shared by the hours screen's parts. */

import { formatMinutes, type DayStatus, type MonthSummary, type WorkSession, type WorkSettings } from "@/modules/hours/calc";
import type { WorkHoursData } from "@/modules/hours/service";

export const statusStyle: Record<DayStatus, string> = {
  worked: "bg-success-container text-success",
  late: "bg-secondary-container text-on-secondary-container",
  absent: "bg-danger-container text-danger",
  leave: "bg-primary-fixed text-primary",
  weekend: "bg-surface-container text-muted",
  today: "bg-tertiary-fixed text-tertiary",
  future: "bg-surface-container-low text-muted",
};

export const inputClass =
  "h-10 w-full rounded-md bg-surface-container-lowest px-3 text-sm outline-none focus:ring-2 focus:ring-primary/40";

/** Last six months, newest first ("YYYY-MM"). */
export function recentMonths(today: string) {
  const [y, m] = today.split("-").map(Number);
  return Array.from({ length: 6 }, (_, i) =>
    new Date(Date.UTC(y, m - 1 - i, 1)).toISOString().slice(0, 7),
  );
}

/** Hours with a sign, wrapped so "+3:20" keeps its sign on the right side in Arabic text. */
export const signed = (minutes: number) =>
  `⁦${minutes > 0 ? "+" : ""}${formatMinutes(minutes)}⁩`;

export type Actions = {
  clockIn: () => void;
  clockOut: () => void;
  add: (
    input: {
      memberId: string;
      date: string;
      from: string;
      to: string;
      note: string;
    },
    after: () => void,
  ) => void;
  remove: (session: WorkSession) => void;
  saveSettings: (settings: WorkSettings) => void;
};

export type Shared = {
  state: WorkHoursData;
  now: string;
  pending: boolean;
  actions: Actions;
  summaryOf: (memberId: string) => MonthSummary;
};
