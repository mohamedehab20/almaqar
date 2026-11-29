/** Styles, types and small helpers shared by the leave screen's parts. */

import { HeartPulse, Palmtree, Timer, Wallet, type LucideIcon } from "lucide-react";
import { type Allowances, type LeaveRequest, type LeaveStatus, type LeaveType } from "@/modules/leave/calc";
import type { LeaveData } from "@/modules/leave/service";

export const typeIcon: Record<LeaveType, LucideIcon> = { annual: Palmtree, casual: Timer, sick: HeartPulse, unpaid: Wallet };

export const typeStyle: Record<LeaveType, string> = {
  annual: "bg-primary-fixed text-primary",
  casual: "bg-secondary-container text-on-secondary-container",
  sick: "bg-danger-container text-danger",
  unpaid: "bg-surface-container text-on-surface-variant",
};

export const statusStyle: Record<LeaveStatus, string> = {
  pending: "bg-secondary-container text-on-secondary-container",
  approved: "bg-success-container text-success",
  rejected: "bg-danger-container text-danger",
  cancelled: "bg-surface-container text-muted",
};

export const inputClass = "h-11 w-full rounded-md bg-surface-container-low px-3 text-sm outline-none focus:ring-2 focus:ring-primary/40";

export const num = (n: number) => n.toLocaleString("en-US");

export const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export type Shared = {
  state: LeaveData;
  year: number;
  nameOf: (id: string | null) => string;
  range: (r: Pick<LeaveRequest, "startsOn" | "endsOn">) => string;
  pending: boolean;
  actions: {
    request: (input: { type: LeaveType; startsOn: string; endsOn: string; reason: string }, after: () => void) => void;
    cancel: (request: LeaveRequest) => void;
    decide: (request: LeaveRequest, decision: "approved" | "rejected", note: string) => void;
    setAllowance: (memberId: string, type: LeaveType, allowance: number | null) => void;
    saveSettings: (allowances: Allowances, weekendDays: number[]) => void;
  };
  memberById: Map<string, LeaveData["members"][number]>;
};

export const touchesYear = (r: LeaveRequest, year: number) => r.startsOn <= `${year}-12-31` && r.endsOn >= `${year}-01-01`;
