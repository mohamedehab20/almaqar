"use client";

/** The member's own leave: balances, a new request and their requests. Part of leave-view.tsx. */

import { CalendarPlus, Check, Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Avatar } from "@/components/shared/avatar";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { balanceOf, checkRequest, LEAVE_TYPES, workingDays, type LeaveRequest, type LeaveType } from "@/modules/leave/calc";
import type { LeaveData } from "@/modules/leave/service";
import { typeIcon, typeStyle, statusStyle, num, localToday, Shared, touchesYear } from "./leave-shared";
import { fieldClass } from "@/components/ui/input";

// ---------- My leave ----------

export function MyLeave({ state, year, nameOf, range, pending, actions }: Shared) {
  const t = useTranslations("leave");
  const [asking, setAsking] = useState(false);
  const mine = state.requests.filter((r) => r.memberId === state.meId && touchesYear(r, year)).sort((a, b) => b.startsOn.localeCompare(a.startsOn));

  return (
    <div className="flex flex-col gap-6">
      <BalanceCards memberId={state.meId} state={state} year={year} />

      <section className="flex flex-col gap-4 rounded-xl bg-surface-container-lowest p-5 shadow-ambient">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-bold">{t("mine.title")}</h3>
          {!asking && (
            <Button onClick={() => setAsking(true)}>
              <CalendarPlus className="size-4" aria-hidden />
              {t("mine.new")}
            </Button>
          )}
        </div>
        {asking && <RequestForm state={state} pending={pending} onCancel={() => setAsking(false)} onSubmit={(input) => actions.request(input, () => setAsking(false))} />}
        {mine.length === 0 ? (
          <p className="rounded-lg bg-surface-container-low px-4 py-6 text-center text-sm text-on-surface-variant">{t("mine.empty")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {mine.map((r) => (
              <RequestCard key={r.id} request={r} range={range} nameOf={nameOf}>
                {(r.status === "pending" || (r.status === "approved" && r.startsOn > state.today)) && (
                  <Button variant="secondary" size="sm" disabled={pending} onClick={() => actions.cancel(r)}>
                    <Undo2 className="size-4" aria-hidden />
                    {t("actions.cancel")}
                  </Button>
                )}
              </RequestCard>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function BalanceCards({ memberId, state, year }: { memberId: string; state: LeaveData; year: number }) {
  const t = useTranslations("leave");
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {LEAVE_TYPES.map((type) => {
        const b = balanceOf(memberId, type, year, state);
        const Icon = typeIcon[type];
        const total = b.allowance ?? 0;
        return (
          <li key={type} className="flex flex-col gap-3 rounded-xl bg-surface-container-lowest p-5 shadow-ambient">
            <div className="flex items-center gap-3">
              <span className={cn("grid size-10 place-items-center rounded-lg", typeStyle[type])}>
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="font-bold">{t(`types.${type}`)}</span>
            </div>
            {b.remaining === null ? (
              <p className="text-2xl font-extrabold">{t("balance.unlimited")}</p>
            ) : (
              <p className="text-3xl font-black">
                {num(b.remaining)} <span className="text-base font-semibold text-on-surface-variant">{t("balance.daysLeft")}</span>
              </p>
            )}
            {total > 0 && (
              <div className="flex h-2 overflow-hidden rounded-full bg-surface-container" aria-hidden>
                <span className="bg-primary" style={{ width: `${Math.min(100, (b.used / total) * 100)}%` }} />
                <span className="bg-secondary-container" style={{ width: `${Math.min(100, (b.pending / total) * 100)}%` }} />
              </div>
            )}
            <p className="text-xs text-on-surface-variant">
              {b.allowance === null
                ? t("balance.takenOnly", { used: num(b.used), pending: num(b.pending) })
                : t("balance.detail", { used: num(b.used), pending: num(b.pending), total: num(b.allowance) })}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

export function RequestForm({
  state,
  pending,
  onSubmit,
  onCancel,
}: {
  state: LeaveData;
  pending: boolean;
  onSubmit: (input: { type: LeaveType; startsOn: string; endsOn: string; reason: string }) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("leave");
  const [type, setType] = useState<LeaveType>("annual");
  // The form opens after a click (browser only), so it can start from the viewer's own date
  const [startsOn, setStartsOn] = useState(localToday);
  const [endsOn, setEndsOn] = useState(localToday);
  const [reason, setReason] = useState("");

  const days = endsOn >= startsOn ? workingDays(startsOn, endsOn, state.settings.weekendDays) : 0;
  const problem = startsOn && endsOn ? checkRequest({ memberId: state.meId, type, startsOn, endsOn }, state) : "invalid";
  const year = Number(startsOn.slice(0, 4)) || state.year;
  const left = balanceOf(state.meId, type, year, state).remaining;

  return (
    <form
      className="grid gap-4 rounded-lg bg-surface-container-low p-4 sm:grid-cols-2 lg:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ type, startsOn, endsOn, reason });
      }}
    >
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("form.type")}
        <Select value={type} onChange={(e) => setType(e.target.value as LeaveType)} className="bg-surface-container-lowest">
          {LEAVE_TYPES.map((k) => {
            const r = balanceOf(state.meId, k, year, state).remaining;
            return (
              <option key={k} value={k}>
                {t(`types.${k}`)} — {r === null ? t("balance.unlimited") : t("form.left", { days: num(r) })}
              </option>
            );
          })}
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("form.from")}
        <input
          type="date"
          required
          value={startsOn}
          onChange={(e) => {
            setStartsOn(e.target.value);
            if (endsOn < e.target.value) setEndsOn(e.target.value);
          }}
          className={cn(fieldClass, "bg-surface-container-lowest")}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("form.to")}
        <input type="date" required min={startsOn} value={endsOn} onChange={(e) => setEndsOn(e.target.value)} className={cn(fieldClass, "bg-surface-container-lowest")} />
      </label>
      <div className="flex flex-col justify-center gap-1 rounded-md bg-surface-container-lowest px-4 py-2 text-sm">
        <span className="font-bold">{t("form.workingDays", { days: num(days) })}</span>
        {left !== null && problem !== "insufficient_balance" && <span className="text-on-surface-variant">{t("form.after", { days: num(left - days) })}</span>}
      </div>
      <label className="flex flex-col gap-1 text-sm font-semibold sm:col-span-2 lg:col-span-4">
        {t("form.reason")}
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} rows={2} placeholder={t("form.reasonHint")} className="rounded-md bg-surface-container-lowest p-3 text-sm font-normal outline-none focus:ring-2 focus:ring-primary/40" />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2 lg:col-span-4">
        <p className={cn("text-sm", problem ? "text-danger" : "text-on-surface-variant")} role={problem ? "alert" : undefined}>
          {problem ? t(`errors.${problem}`) : t("form.ok")}
        </p>
        <div className="flex gap-2">
          <Button variant="tertiary" onClick={onCancel}>
            {t("actions.close")}
          </Button>
          <Button type="submit" disabled={pending || Boolean(problem)}>
            <Check className="size-4" aria-hidden />
            {t("form.submit")}
          </Button>
        </div>
      </div>
    </form>
  );
}

export function RequestCard({
  request: r,
  range,
  nameOf,
  who,
  extra,
  children,
}: {
  request: LeaveRequest;
  range: Shared["range"];
  nameOf: Shared["nameOf"];
  who?: { name: string; sub: string };
  extra?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const t = useTranslations("leave");
  const Icon = typeIcon[r.type];
  return (
    <li className="flex flex-col gap-3 rounded-lg bg-surface-container-low p-4 sm:flex-row sm:items-start">
      {who ? (
        <div className="flex min-w-48 items-center gap-3">
          <Avatar name={who.name} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-bold">{who.name}</p>
            <p className="truncate text-xs text-on-surface-variant">{who.sub}</p>
          </div>
        </div>
      ) : (
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-lg", typeStyle[r.type])}>
          <Icon className="size-5" aria-hidden />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          {who && <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold", typeStyle[r.type])}>{t(`types.${r.type}`)}</span>}
          {!who && <span className="font-bold">{t(`types.${r.type}`)}</span>}
          <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold", statusStyle[r.status])}>{t(`status.${r.status}`)}</span>
        </div>
        <p className="text-sm">
          <bdi>{range(r)}</bdi> · <span className="font-semibold">{t("days", { count: r.days })}</span>
        </p>
        {r.reason && <p className="text-sm text-on-surface-variant">{r.reason}</p>}
        {(r.status === "approved" || r.status === "rejected") && r.decidedById && (
          <p className="text-xs text-on-surface-variant">
            {t(r.status === "approved" ? "decision.approvedBy" : "decision.rejectedBy", { name: nameOf(r.decidedById) })}
            {r.decisionNote && <> — «{r.decisionNote}»</>}
          </p>
        )}
        {extra}
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </li>
  );
}
