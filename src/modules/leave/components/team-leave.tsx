"use client";

/** Requests and balances of the people the member manages. Part of leave-view.tsx. */

import { Check, Palmtree, Pencil, RotateCcw, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Avatar } from "@/components/shared/avatar";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { allowanceOf, balanceOf, daysInYear, LEAVE_TYPES, offOn, type LeaveType } from "@/modules/leave/calc";
import { RequestCard } from "./my-leave";
import { num, Shared, touchesYear } from "./leave-shared";
import { fieldClass } from "@/components/ui/input";

// ---------- Team requests (managers) ----------

export function TeamRequests({ state, year, nameOf, range, pending, actions, memberById }: Shared) {
  const t = useTranslations("leave");
  const locale = useLocale() as "ar" | "en";
  const [filter, setFilter] = useState<"pending" | "approved" | "all">("pending");
  const [department, setDepartment] = useState("all");
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const visible = state.requests
    .filter((r) => memberById.has(r.memberId) && (r.memberId !== state.meId || state.owner))
    .filter((r) => (filter === "all" ? touchesYear(r, year) : r.status === filter && (filter === "pending" || touchesYear(r, year))))
    .filter((r) => department === "all" || memberById.get(r.memberId)?.departmentId === department)
    .sort((a, b) => (filter === "pending" ? a.startsOn.localeCompare(b.startsOn) : b.startsOn.localeCompare(a.startsOn)));

  const offToday = offOn(state.requests, state.today).filter((r) => memberById.has(r.memberId));
  const deptName = (id: string) => state.departments.find((d) => d.id === id)?.name[locale] ?? "";

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-container-lowest p-4 shadow-ambient">
        <span className="flex items-center gap-2 font-bold">
          <Palmtree className="size-5 text-primary" aria-hidden />
          {t("team.offToday")}
        </span>
        {offToday.length === 0 ? (
          <span className="text-sm text-on-surface-variant">{t("team.nobodyOff")}</span>
        ) : (
          offToday.map((r) => (
            <span key={r.id} className="flex items-center gap-2 rounded-full bg-surface-container-low py-1 ps-1 pe-3 text-sm">
              <Avatar name={nameOf(r.memberId)} size="sm" />
              {nameOf(r.memberId)}
              <span className="text-xs text-on-surface-variant">
                · {t(`types.${r.type}`)} · {t("team.backOn", { date: range({ startsOn: r.endsOn, endsOn: r.endsOn }) })}
              </span>
            </span>
          ))
        )}
      </section>

      <div className="flex flex-wrap items-center gap-2">
        {(["pending", "approved", "all"] as const).map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={cn("h-9 rounded-full px-4 text-sm font-semibold transition-colors", filter === f ? "bg-primary text-on-primary" : "bg-surface-container-low hover:bg-surface-container")}
          >
            {t(`team.filters.${f}`)}
          </button>
        ))}
        {state.departments.length > 1 && (
          <Select value={department} onChange={(e) => setDepartment(e.target.value)} className="h-9 w-48 text-sm" aria-label={t("team.department")}>
            <option value="all">{t("team.allDepartments")}</option>
            {state.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name[locale]}
              </option>
            ))}
          </Select>
        )}
      </div>

      {visible.length === 0 ? (
        <p className="rounded-lg bg-surface-container-low px-4 py-8 text-center text-sm text-on-surface-variant">{t(filter === "pending" ? "team.noPending" : "team.empty")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {visible.map((r) => {
            const m = memberById.get(r.memberId)!;
            const b = balanceOf(r.memberId, r.type, Number(r.startsOn.slice(0, 4)), state, r.id);
            // Colleagues from the same department away on overlapping days
            const overlapping = state.requests.filter(
              (o) =>
                o.id !== r.id &&
                o.memberId !== r.memberId &&
                (o.status === "approved" || o.status === "pending") &&
                o.startsOn <= r.endsOn &&
                o.endsOn >= r.startsOn &&
                memberById.get(o.memberId)?.departmentId === m.departmentId,
            );
            const canDecide = r.status === "pending" && (r.memberId !== state.meId || state.owner);
            return (
              <RequestCard
                key={r.id}
                request={r}
                range={range}
                nameOf={nameOf}
                who={{ name: m.name[locale], sub: [m.title[locale], deptName(m.departmentId)].filter(Boolean).join(" · ") }}
                extra={
                  r.status === "pending" && (
                    <div className="flex flex-col gap-1 text-xs">
                      <span className={cn(b.remaining !== null && b.remaining < daysInYear(r, Number(r.startsOn.slice(0, 4)), state.settings.weekendDays) ? "text-danger" : "text-on-surface-variant")}>
                        {b.remaining === null ? t("team.noLimit") : t("team.balanceBefore", { days: num(b.remaining) })}
                      </span>
                      {overlapping.length > 0 && (
                        <span className="text-on-secondary-container">
                          {t("team.overlap", { names: [...new Set(overlapping.map((o) => nameOf(o.memberId)))].join(locale === "ar" ? "، " : ", ") })}
                        </span>
                      )}
                      {rejecting === r.id && (
                        <form
                          className="mt-2 flex flex-wrap gap-2"
                          onSubmit={(e) => {
                            e.preventDefault();
                            actions.decide(r, "rejected", note);
                            setRejecting(null);
                            setNote("");
                          }}
                        >
                          <input autoFocus value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder={t("team.rejectNote")} className={cn(fieldClass, "h-9 flex-1 bg-surface-container-lowest")} />
                          <Button type="submit" size="sm" disabled={pending} className="bg-danger bg-none text-white">
                            {t("actions.confirmReject")}
                          </Button>
                          <Button variant="tertiary" size="sm" onClick={() => setRejecting(null)}>
                            {t("actions.close")}
                          </Button>
                        </form>
                      )}
                    </div>
                  )
                }
              >
                {canDecide && rejecting !== r.id && (
                  <>
                    <Button size="sm" disabled={pending} onClick={() => actions.decide(r, "approved", "")}>
                      <Check className="size-4" aria-hidden />
                      {t("actions.approve")}
                    </Button>
                    <Button variant="secondary" size="sm" disabled={pending} onClick={() => setRejecting(r.id)} className="text-danger">
                      <X className="size-4" aria-hidden />
                      {t("actions.reject")}
                    </Button>
                  </>
                )}
              </RequestCard>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ---------- Balances (managers) ----------

export function Balances({ state, year, pending, actions }: Shared) {
  const t = useTranslations("leave");
  const locale = useLocale() as "ar" | "en";
  const [editing, setEditing] = useState<{ memberId: string; type: LeaveType; value: string } | null>(null);
  const limited: LeaveType[] = LEAVE_TYPES.filter((k) => k !== "unpaid");

  return (
    <section className="overflow-x-auto rounded-xl bg-surface-container-lowest shadow-ambient">
      <p className="px-5 pt-4 text-sm text-on-surface-variant">{t("balances.intro", { year })}</p>
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="text-start text-xs text-on-surface-variant">
            <th className="px-5 py-3 text-start font-semibold">{t("balances.employee")}</th>
            {LEAVE_TYPES.map((type) => (
              <th key={type} className="px-3 py-3 text-start font-semibold">
                {t(`types.${type}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {state.members.map((m) => (
            <tr key={m.id} className="border-t border-outline-variant/30">
              <td className="px-5 py-3">
                <div className="flex items-center gap-3">
                  <Avatar name={m.name[locale]} size="sm" />
                  <div>
                    <p className="font-bold">{m.name[locale]}</p>
                    <p className="text-xs text-on-surface-variant">{m.title[locale]}</p>
                  </div>
                </div>
              </td>
              {LEAVE_TYPES.map((type) => {
                const b = balanceOf(m.id, type, year, state);
                const own = state.overrides.some((o) => o.memberId === m.id && o.type === type && o.year === year);
                const isEditing = editing?.memberId === m.id && editing.type === type;
                if (!limited.includes(type)) {
                  return (
                    <td key={type} className="px-3 py-3 text-on-surface-variant">
                      {t("balances.taken", { days: num(b.used) })}
                    </td>
                  );
                }
                return (
                  <td key={type} className="px-3 py-3">
                    {isEditing ? (
                      <form
                        className="flex items-center gap-1"
                        onSubmit={(e) => {
                          e.preventDefault();
                          actions.setAllowance(m.id, type, editing.value === "" ? null : Math.max(0, Number(editing.value)));
                          setEditing(null);
                        }}
                      >
                        <input
                          autoFocus
                          type="number"
                          min={0}
                          max={366}
                          dir="ltr"
                          value={editing.value}
                          onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                          aria-label={t("balances.allowance")}
                          className="h-8 w-16 rounded-sm bg-surface-container-low px-2 text-sm"
                        />
                        <Button type="submit" variant="icon" size="icon" disabled={pending} aria-label={t("actions.save")} className="size-8">
                          <Check className="size-4" aria-hidden />
                        </Button>
                        <Button variant="icon" size="icon" onClick={() => setEditing(null)} aria-label={t("actions.close")} className="size-8">
                          <X className="size-4" aria-hidden />
                        </Button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-1">
                        <span className={cn("font-bold", b.remaining !== null && b.remaining <= 2 && "text-danger")}>
                          {num(b.remaining ?? 0)}
                          <span className="font-normal text-on-surface-variant"> / {num(b.allowance ?? 0)}</span>
                        </span>
                        {own && <span className="rounded-full bg-tertiary-fixed px-1.5 text-[10px] font-bold text-tertiary">{t("balances.custom")}</span>}
                        <Button
                          variant="icon"
                          size="icon"
                          className="size-7"
                          aria-label={t("balances.edit", { name: m.name[locale], type: t(`types.${type}`) })}
                          onClick={() => setEditing({ memberId: m.id, type, value: String(allowanceOf(m.id, type, year, state.settings, state.overrides) ?? "") })}
                        >
                          <Pencil className="size-3.5" aria-hidden />
                        </Button>
                        {own && (
                          <Button variant="icon" size="icon" className="size-7" disabled={pending} aria-label={t("balances.reset")} title={t("balances.reset")} onClick={() => actions.setAllowance(m.id, type, null)}>
                            <RotateCcw className="size-3.5" aria-hidden />
                          </Button>
                        )}
                      </div>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-5 pb-4 pt-2 text-xs text-on-surface-variant">{t("balances.legend")}</p>
    </section>
  );
}
