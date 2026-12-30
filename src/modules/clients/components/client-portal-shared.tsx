/** Styles, types and small helpers shared by the client portal screen's parts. */

import { CalendarClock, FileText, Receipt, Send, UserSearch, Workflow, type LucideIcon } from "lucide-react";
import { type ClientKind, type PortalFeature } from "@/modules/clients/access";
import type { ClientInput, ClientStatus, PortalClient } from "@/modules/clients/service";

export const featureIcon: Record<PortalFeature, LucideIcon> = { briefs: Send, invoices: Receipt, meetings: CalendarClock, files: FileText, operation: Workflow, application: UserSearch };

/** One value for who the person is: "room:<key>", "dept:<id>", "visitor", "operation", "candidate" or "" (a client not placed yet) */
export type OwnerValue = string;

export const SPECIAL_KINDS = ["visitor", "operation", "candidate"] as const;

export const ownerOf = (c: Pick<PortalClient, "kind" | "room" | "departmentId">): OwnerValue =>
  c.kind !== "client" ? c.kind : c.room ? `room:${c.room}` : c.departmentId ? `dept:${c.departmentId}` : "";

export const kindOf = (v: OwnerValue): ClientKind => ((SPECIAL_KINDS as readonly string[]).includes(v) ? (v as ClientKind) : "client");

export const ownerInput = (v: OwnerValue): Pick<ClientInput, "kind" | "room" | "departmentId"> =>
  v.startsWith("room:")
    ? { kind: "client", room: v.slice(5), departmentId: null }
    : v.startsWith("dept:")
      ? { kind: "client", room: null, departmentId: v.slice(5) }
      : { kind: kindOf(v), room: null, departmentId: null };

export const statusStyle: Record<ClientStatus, string> = {
  active: "bg-success-container text-success",
  onboarding: "bg-primary-fixed text-primary",
  paused: "bg-surface-container text-muted",
};

export const ownerStyle = (v: OwnerValue) =>
  v === "visitor" || v === "operation" || v === "candidate"
    ? "bg-tertiary-fixed text-tertiary"
    : v.startsWith("room:")
      ? "bg-primary-fixed text-primary"
      : v.startsWith("dept:")
        ? "bg-secondary-container text-on-secondary-container"
        : "bg-surface-container text-muted";

export type Draft = {
  name: string;
  owner: OwnerValue;
  industry: string;
  status: ClientStatus;
  managerId: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  notes: string;
  portalAccess: PortalFeature[];
  runId: string;
  candidateId: string;
  /** Numbers as typed; "" = not set */
  monthlyBudget: string;
  packageDeliverables: string;
  packageRevisionsPerPost: string;
  /** A new contract file; null removes the saved one; undefined leaves it as it is */
  contract: File | null | undefined;
};
