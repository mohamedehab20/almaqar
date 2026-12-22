"use client";

/** The member's own month: summary cards, the day-by-day table and adding hours by hand. Part of hours-view.tsx. */

import { AlarmClock, Check, Clock, Hourglass, Play, Plus, Square, Trash2, TrendingDown, TrendingUp, UserX, type LucideIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatMinutes, localParts, sessionMinutes, toMinutes, type DayRow, type MonthSummary, type WorkSession } from "@/modules/hours/calc";
import type { WorkHoursData } from "@/modules/hours/service";
import { statusStyle, signed, Actions, Shared } from "./hours-shared";
import { fieldOnCardClass } from "@/components/ui/input";

// ---------- My hours ----------

export function MyHours({ state, now, pending, actions, summaryOf }: Shared) {
  const t = useTranslations("hours");
  const summary = summaryOf(state.meId);
  const open = state.sessions.find(
    (s) => s.memberId === state.meId && !s.endedAt,
  );
  const since = open
    ? localParts(open.startedAt, state.settings.timeZone).time
    : null;
  const isCurrentMonth = state.today.startsWith(state.month);

  return (
    <div className="flex flex-col gap-6">
      <section
        className={cn(
          "flex flex-wrap items-center justify-between gap-4 rounded-xl p-5 shadow-ambient",
          open ? "bg-success-container/60" : "bg-surface-container-lowest",
        )}
      >
        <div className="flex items-center gap-4">
          <span
            className={cn(
              "grid size-14 place-items-center rounded-full",
              open
                ? "bg-success text-white"
                : "bg-surface-container text-on-surface-variant",
            )}
          >
            <AlarmClock className="size-7" aria-hidden />
          </span>
          <div>
            <p className="text-lg font-extrabold">
              {open
                ? t("clock.working", { since: since! })
                : t("clock.notWorking")}
            </p>
            <p className="text-sm text-on-surface-variant">
              {open
                ? t("clock.running", {
                    time: formatMinutes(sessionMinutes(open, now)),
                  })
                : t("clock.todaySoFar", {
                    time: formatMinutes(summary.todayMinutes),
                  })}
              {" · "}
              {t("clock.schedule", {
                start: state.settings.dayStart,
                end: state.settings.dayEnd,
              })}
            </p>
          </div>
        </div>
        {open ? (
          <Button
            size="lg"
            disabled={pending}
            onClick={actions.clockOut}
            className="bg-danger bg-none text-white"
          >
            <Square className="size-4" aria-hidden />
            {t("clock.stop")}
          </Button>
        ) : (
          <Button size="lg" disabled={pending} onClick={actions.clockIn}>
            <Play className="size-4" aria-hidden />
            {t("clock.start")}
          </Button>
        )}
      </section>

      <SummaryCards summary={summary} showToday={isCurrentMonth} />

      <section className="flex flex-col gap-4 rounded-xl bg-surface-container-lowest p-5 shadow-ambient">
        <h3 className="text-lg font-bold">{t("days.title")}</h3>
        <DayTable
          rows={summary.days}
          state={state}
          memberId={state.meId}
          canDelete={(s) => s.source === "manual" || state.canManage}
          pending={pending}
          actions={actions}
        />
      </section>
    </div>
  );
}

export function SummaryCards({
  summary: s,
  showToday,
}: {
  summary: MonthSummary;
  showToday: boolean;
}) {
  const t = useTranslations("hours");
  const cards: {
    key: string;
    icon: LucideIcon;
    value: string;
    sub?: string;
    tone?: string;
  }[] = [
    {
      key: "worked",
      icon: Clock,
      value: formatMinutes(s.workedMinutes),
      sub: showToday
        ? t("summary.plusToday", { time: formatMinutes(s.todayMinutes) })
        : undefined,
    },
    {
      key: "expected",
      icon: Hourglass,
      value: formatMinutes(s.expectedMinutes),
      sub: t("summary.expectedDays", { days: s.expectedDays }),
    },
    {
      key: "balance",
      icon: s.balanceMinutes >= 0 ? TrendingUp : TrendingDown,
      value: signed(s.balanceMinutes),
      sub: t(s.balanceMinutes >= 0 ? "summary.extra" : "summary.short"),
      tone: s.balanceMinutes >= 0 ? "text-success" : "text-danger",
    },
    {
      key: "late",
      icon: AlarmClock,
      value: String(s.lateDays),
      sub: t("summary.ofDays", { days: s.presentDays }),
      tone: s.lateDays ? "text-on-secondary-container" : undefined,
    },
    {
      key: "absent",
      icon: UserX,
      value: String(s.absentDays),
      sub: t("summary.leaveDays", { days: s.leaveDays }),
      tone: s.absentDays ? "text-danger" : undefined,
    },
  ];
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {cards.map(({ key, icon: Icon, value, sub, tone }) => (
        <li
          key={key}
          className="flex flex-col gap-2 rounded-xl bg-surface-container-lowest p-5 shadow-ambient"
        >
          <span className="flex items-center gap-2 text-sm font-semibold text-on-surface-variant">
            <Icon className="size-4 text-primary" aria-hidden />
            {t(`summary.${key}`)}
          </span>
          <span
            dir="ltr"
            className={cn("text-start text-3xl font-black rtl:text-end", tone)}
          >
            {value}
          </span>
          {sub && (
            <span className="text-xs text-on-surface-variant">{sub}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The month day by day, with sessions, and a form to add hours by hand for `memberId`. */
export function DayTable({
  rows,
  state,
  memberId,
  canDelete,
  pending,
  actions,
}: {
  rows: DayRow[];
  state: WorkHoursData;
  memberId: string;
  canDelete: (s: WorkSession) => boolean;
  pending: boolean;
  actions: Actions;
}) {
  const t = useTranslations("hours");
  const locale = useLocale() as "ar" | "en";
  const [adding, setAdding] = useState(false);
  const fmt = useMemo(
    () =>
      new Intl.DateTimeFormat(`${locale}-u-nu-latn`, {
        weekday: "short",
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      }),
    [locale],
  );
  const visible = rows.filter((r) => r.status !== "future").reverse();

  return (
    <div className="flex flex-col gap-3">
      {adding ? (
        <AddForm
          state={state}
          memberId={memberId}
          pending={pending}
          onClose={() => setAdding(false)}
          onSubmit={(input) => actions.add(input, () => setAdding(false))}
        />
      ) : (
        <div>
          <Button variant="secondary" size="sm" onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden />
            {t("days.add")}
          </Button>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="text-xs text-on-surface-variant">
              <th className="px-3 py-2 text-start font-semibold">
                {t("days.date")}
              </th>
              <th className="px-3 py-2 text-start font-semibold">
                {t("days.status")}
              </th>
              <th className="px-3 py-2 text-start font-semibold">
                {t("days.in")}
              </th>
              <th className="px-3 py-2 text-start font-semibold">
                {t("days.out")}
              </th>
              <th className="px-3 py-2 text-start font-semibold">
                {t("days.hours")}
              </th>
              <th className="px-3 py-2 text-start font-semibold">
                {t("days.details")}
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <tr
                key={r.date}
                className={cn(
                  "border-t border-outline-variant/30",
                  r.status === "weekend" && !r.minutes && "text-muted",
                )}
              >
                <td className="whitespace-nowrap px-3 py-2.5 font-semibold">
                  {fmt.format(new Date(`${r.date}T00:00:00Z`))}
                </td>
                <td className="px-3 py-2.5">
                  <span
                    className={cn(
                      "whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold",
                      statusStyle[r.status],
                    )}
                  >
                    {t(`status.${r.status}`)}
                  </span>
                </td>
                <td
                  dir="ltr"
                  className="px-3 py-2.5 text-start font-mono rtl:text-end"
                >
                  {r.firstIn ?? "—"}
                </td>
                <td
                  dir="ltr"
                  className="px-3 py-2.5 text-start font-mono rtl:text-end"
                >
                  {r.open ? (
                    <span className="font-sans text-success">
                      {t("days.stillIn")}
                    </span>
                  ) : (
                    (r.lastOut ?? "—")
                  )}
                </td>
                <td
                  dir="ltr"
                  className="px-3 py-2.5 text-start font-mono font-bold rtl:text-end"
                >
                  {r.minutes ? formatMinutes(r.minutes) : "—"}
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex flex-col gap-1">
                    {r.sessions
                      .filter(
                        (s) =>
                          s.source === "manual" ||
                          s.note ||
                          r.sessions.length > 1,
                      )
                      .map((s) => (
                        <span
                          key={s.id}
                          className="flex flex-wrap items-center gap-1.5 text-xs text-on-surface-variant"
                        >
                          <span dir="ltr" className="font-mono">
                            {
                              localParts(s.startedAt, state.settings.timeZone)
                                .time
                            }
                            –
                            {s.endedAt
                              ? localParts(s.endedAt, state.settings.timeZone)
                                  .time
                              : "…"}
                          </span>
                          {s.source === "manual" && (
                            <span className="rounded-full bg-tertiary-fixed px-1.5 text-[10px] font-bold text-tertiary">
                              {t("days.manual")}
                            </span>
                          )}
                          {s.note && <span>«{s.note}»</span>}
                          {canDelete(s) && s.endedAt && (
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => actions.remove(s)}
                              aria-label={t("days.remove")}
                              title={t("days.remove")}
                              className="rounded-full p-1 text-danger hover:bg-danger-container/60"
                            >
                              <Trash2 className="size-3.5" aria-hidden />
                            </button>
                          )}
                        </span>
                      ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AddForm({
  state,
  memberId,
  pending,
  onSubmit,
  onClose,
}: {
  state: WorkHoursData;
  memberId: string;
  pending: boolean;
  onSubmit: (input: {
    memberId: string;
    date: string;
    from: string;
    to: string;
    note: string;
  }) => void;
  onClose: () => void;
}) {
  const t = useTranslations("hours");
  const [date, setDate] = useState(state.today);
  const [from, setFrom] = useState(state.settings.dayStart);
  const [to, setTo] = useState(state.settings.dayEnd);
  const [note, setNote] = useState("");
  const minutes = toMinutes(to) - toMinutes(from);

  return (
    <form
      className="grid gap-3 rounded-lg bg-surface-container-low p-4 sm:grid-cols-2 lg:grid-cols-5"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ memberId, date, from, to, note });
      }}
    >
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("form.date")}
        <input
          type="date"
          required
          max={state.today}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className={fieldOnCardClass}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("form.from")}
        <input
          type="time"
          required
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          className={fieldOnCardClass}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("form.to")}
        <input
          type="time"
          required
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className={fieldOnCardClass}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold sm:col-span-2">
        {t("form.note")}
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          placeholder={t("form.noteHint")}
          className={fieldOnCardClass}
        />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2 lg:col-span-5">
        <p
          className={cn(
            "text-sm",
            minutes > 0 ? "text-on-surface-variant" : "text-danger",
          )}
        >
          {minutes > 0
            ? t("form.total", { time: formatMinutes(minutes) })
            : t("errors.invalid")}
          {" · "}
          {t("form.manualHint")}
        </p>
        <div className="flex gap-2">
          <Button variant="tertiary" onClick={onClose}>
            {t("form.close")}
          </Button>
          <Button type="submit" disabled={pending || minutes <= 0}>
            <Check className="size-4" aria-hidden />
            {t("form.save")}
          </Button>
        </div>
      </div>
    </form>
  );
}
