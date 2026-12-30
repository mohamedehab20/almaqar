"use client";

/** The small pieces of a client's row (filters, meetings, access, invoices, code). Part of client-portal-view.tsx. */

import { CalendarClock, Copy, KeyRound, RefreshCw, Users, Wallet } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { type PortalFeature } from "@/modules/clients/access";
import type { ClientInvoice, ClientMeeting, PortalClient } from "@/modules/clients/service";
import { useToday } from "@/lib/time-zone";
import { featureIcon } from "./client-portal-shared";
import { fieldClass } from "@/components/ui/input";

export function FilterChip({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={cn("h-9 rounded-full px-4 text-sm font-semibold transition-colors", active ? "bg-primary text-on-primary" : "bg-surface-container-low hover:bg-surface-container")}>
      {label}
    </button>
  );
}

export function MeetingLine({ meeting, fmt }: { meeting: ClientMeeting; fmt: Intl.DateTimeFormat }) {
  const t = useTranslations("clientsPortal");
  return (
    <p className="flex items-start gap-2 rounded-lg bg-tertiary-fixed/40 px-3 py-2 text-sm">
      <CalendarClock className="mt-0.5 size-4 shrink-0 text-tertiary" aria-hidden />
      <span>
        <span className="font-semibold">{t("nextMeeting", { date: fmt.format(new Date(meeting.startsAt)) })}</span>
        <span className="block text-xs text-on-surface-variant">{[meeting.title, meeting.location].filter(Boolean).join(" · ")}</span>
      </span>
    </p>
  );
}

/** What this client sees in their portal, as small chips. */
export function AccessChips({ access }: { access: PortalFeature[] }) {
  const t = useTranslations("clientsPortal.access");
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <span className="text-on-surface-variant">{t("label")}</span>
      {access.length === 0 ? (
        <span className="rounded-full bg-surface-container px-2 py-0.5 text-muted">{t("nothing")}</span>
      ) : (
        access.map((f) => {
          const Icon = featureIcon[f];
          return (
            <span key={f} className="flex items-center gap-1 rounded-full bg-primary-fixed/60 px-2 py-0.5 font-semibold text-primary">
              <Icon className="size-3" aria-hidden />
              {t(`features.${f}`)}
            </span>
          );
        })
      )}
    </div>
  );
}

/** The client's invoices: amount, due date, paid or not; add one, or mark one as paid (recorded by hand). */
export function InvoicesBox({ invoices, pending, onAdd, onPaid }: { invoices: ClientInvoice[]; pending: boolean; onAdd: (amount: number, dueOn: string) => Promise<boolean>; onPaid: (i: ClientInvoice) => void }) {
  const t = useTranslations("clientsPortal.invoices");
  const [adding, setAdding] = useState(false);
  const [amount, setAmount] = useState("");
  const [dueOn, setDueOn] = useState("");
  const now = useToday();
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-surface-container-low p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-semibold">
          <Wallet className="size-4 text-primary" aria-hidden />
          {t("title")}
        </span>
        {!adding && (
          <button type="button" onClick={() => setAdding(true)} className="text-xs font-bold text-primary hover:underline">
            {t("add")}
          </button>
        )}
      </div>
      {invoices.length === 0 && !adding && <p className="text-xs text-on-surface-variant">{t("empty")}</p>}
      <ul className="flex flex-col gap-1.5">
        {invoices.map((i) => {
          const late = !i.paidOn && i.dueOn < now;
          return (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface-container-lowest px-2.5 py-1.5">
              <span>
                <bdi dir="ltr" className="font-bold">{i.amount.toLocaleString("en-US")}</bdi> {t("currency")}
                <span className="ms-2 text-xs text-on-surface-variant">{t.rich("due", { date: i.dueOn, d: (c) => <bdi dir="ltr">{c}</bdi> })}</span>
              </span>
              {i.paidOn ? (
                <span className="rounded-full bg-success-container px-2 py-0.5 text-xs font-bold text-success">{t("paid")}</span>
              ) : (
                <span className="flex items-center gap-2">
                  <span className={cn("rounded-full px-2 py-0.5 text-xs font-bold", late ? "bg-danger-container text-danger" : "bg-tertiary-fixed text-tertiary")}>{t(late ? "late" : "unpaid")}</span>
                  <button type="button" disabled={pending} onClick={() => onPaid(i)} className="text-xs font-bold text-primary hover:underline">
                    {t("markPaid")}
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {adding && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const value = Number(amount);
            if (!(value > 0) || !dueOn) return;
            if (!(await onAdd(value, dueOn))) return;
            setAmount("");
            setDueOn("");
            setAdding(false);
          }}
        >
          <label className="flex flex-col gap-1 text-xs font-semibold">
            {t("amount")}
            <input type="number" min={0.01} max={1_000_000_000} step="any" required dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} className={cn(fieldClass, "w-32")} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold">
            {t("dueOn")}
            <input type="date" required min={now} value={dueOn} onChange={(e) => setDueOn(e.target.value)} className={cn(fieldClass, "w-40")} />
          </label>
          <Button type="submit" size="sm" disabled={pending} className="h-10">
            {t("save")}
          </Button>
          <Button size="sm" variant="tertiary" className="h-10" onClick={() => setAdding(false)}>
            {t("close")}
          </Button>
        </form>
      )}
    </div>
  );
}

export function PortalCode({ client, pending, onRenew, onCopied }: { client: PortalClient; pending: boolean; onRenew: () => void; onCopied: () => void }) {
  const t = useTranslations("clientsPortal");
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <KeyRound className="size-4 text-on-surface-variant" aria-hidden />
      <span className="text-on-surface-variant">{t("code")}</span>
      <code dir="ltr" className="rounded bg-surface-container-low px-2 py-0.5 font-mono font-bold tracking-widest">
        {client.inviteCode}
      </code>
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(client.inviteCode!);
          onCopied();
        }}
        aria-label={t("copy")}
        title={t("copy")}
        className="rounded-full p-1 hover:bg-surface-container-low"
      >
        <Copy className="size-3.5" aria-hidden />
      </button>
      <button type="button" disabled={pending} onClick={onRenew} aria-label={t("renew")} title={t("renew")} className="rounded-full p-1 hover:bg-surface-container-low">
        <RefreshCw className="size-3.5" aria-hidden />
      </button>
      <span className="flex items-center gap-1 text-xs text-on-surface-variant">
        <Users className="size-3.5" aria-hidden />
        {t("portalUsers", { count: client.portalUsers })}
      </span>
    </div>
  );
}
