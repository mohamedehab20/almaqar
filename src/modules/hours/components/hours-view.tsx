"use client";
import { ArrowRight, CalendarClock, Settings2, UserRound, Users, type LucideIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useActionRunner } from "@/lib/action-runner";
import { useNotice, useServerState } from "@/lib/hooks";
import { Select } from "@/components/ui/select";
import { Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

import {
  addWorkSession,
  clockIn,
  clockOut,
  deleteWorkSession,
  saveWorkSettings,
} from "../actions";
import { checkManualEntry, summarizeMonth, TIME_ZONES, toMinutes, type WorkSession } from "../calc";
import type { WorkHoursData } from "../service";
import { MyHours } from "./my-hours";
import { TeamHours } from "./team-hours";
import { WorkDaySettings } from "./work-day-settings";
import { recentMonths, Actions, Shared } from "./hours-shared";

type Tab = "mine" | "team" | "settings";

/**
 * HR → Working hours: clock in / out, the month day by day (worked, late, absent, leave), hours typed by hand,
 * the team's month for whoever follows it (hours.manage), and the company's working day.
 * `companyId` null = the public demo (changes stay in the browser).
 */
export function HoursView({
  data,
  companyId,
  hrHref,
}: {
  data: WorkHoursData;
  companyId: string | null;
  hrHref: string;
}) {
  const t = useTranslations("hours");
  const tErr = useTranslations("errors");
  const locale = useLocale() as "ar" | "en";

  const [state, setState] = useServerState(data);

  // The clock ticks every 30 s (starts from the server's time, so the first render matches)
  const [now, setNow] = useState(data.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date().toISOString()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const [tab, setTab] = useState<Tab>("mine");
  const [notice, setNotice] = useNotice();

  const errorText = (code: string) =>
    ["overlap", "invalid", "conflict", "forbidden"].includes(code)
      ? t(`errors.${code}`)
      : tErr(code);
  const live = { ...state, now };
  const summaryOf = (memberId: string) =>
    summarizeMonth(memberId, state.month, live);

  const router = useRouter();
  const { runLocal: run, pending, demo } = useActionRunner({ companyId, notify: setNotice, errorText: errorText });

  const actions: Actions = {
    clockIn() {
      run(
        () => {
          if (
            state.sessions.some((s) => s.memberId === state.meId && !s.endedAt)
          )
            return "conflict";
          const at = new Date().toISOString();
          setState((s) => ({
            ...s,
            sessions: [
              ...s.sessions,
              {
                id: `demo-${Date.now()}`,
                memberId: s.meId,
                startedAt: at,
                endedAt: null,
                source: "timer",
                note: null,
              },
            ],
          }));
          setNow(at);
          return null;
        },
        () => clockIn({ companyId: companyId! }),
        t("notices.clockedIn"),
      );
    },
    clockOut() {
      run(
        () => {
          const at = new Date().toISOString();
          setState((s) => ({
            ...s,
            sessions: s.sessions.map((x) =>
              x.memberId === s.meId && !x.endedAt ? { ...x, endedAt: at } : x,
            ),
          }));
          setNow(at);
          return null;
        },
        () => clockOut({ companyId: companyId! }),
        t("notices.clockedOut"),
      );
    },
    add(input, after) {
      run(
        () => {
          const check = checkManualEntry(input, {
            settings: state.settings,
            sessions: state.sessions,
            now: new Date().toISOString(),
          });
          if (check.problem) return check.problem;
          const session: WorkSession = {
            id: `demo-${Date.now()}`,
            memberId: input.memberId,
            startedAt: check.startedAt,
            endedAt: check.endedAt,
            source: "manual",
            note: input.note.trim() || null,
          };
          setState((s) => ({ ...s, sessions: [...s.sessions, session] }));
          return null;
        },
        () =>
          addWorkSession({
            companyId: companyId!,
            memberId: input.memberId === state.meId ? null : input.memberId,
            date: input.date,
            from: input.from,
            to: input.to,
            note: input.note.trim() || null,
          }),
        t("notices.added"),
        after,
      );
    },
    remove(session) {
      run(
        () => {
          setState((s) => ({
            ...s,
            sessions: s.sessions.filter((x) => x.id !== session.id),
          }));
          return null;
        },
        () => deleteWorkSession({ sessionId: session.id }),
        t("notices.removed"),
      );
    },
    saveSettings(settings) {
      run(
        () => {
          if (
            toMinutes(settings.dayEnd) <= toMinutes(settings.dayStart) ||
            settings.breakMinutes >=
              toMinutes(settings.dayEnd) - toMinutes(settings.dayStart)
          )
            return "invalid";
          setState((s) => ({ ...s, settings }));
          return null;
        },
        () =>
          saveWorkSettings({
            companyId: companyId!,
            ...settings,
            timeZone: settings.timeZone as (typeof TIME_ZONES)[number],
          }),
        t("notices.settingsSaved"),
      );
    },
  };

  const monthName = (m: string) =>
    new Intl.DateTimeFormat(`${locale}-u-nu-latn`, {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${m}-01T00:00:00Z`));
  const tabs: { key: Tab; icon: LucideIcon; show: boolean }[] = [
    { key: "mine", icon: UserRound, show: true },
    { key: "team", icon: Users, show: state.canManage },
    { key: "settings", icon: Settings2, show: state.canSettings },
  ];
  const shared: Shared = { state, now, pending, actions, summaryOf };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-6 p-4 sm:p-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Link
              href={hrHref}
              className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
            >
              <ArrowRight className="size-4 ltr:rotate-180" aria-hidden />
              {t("backToHr")}
            </Link>
            <h2 className="text-2xl font-extrabold sm:text-3xl">
              {t("title")}
            </h2>
            <p className="mt-1 text-on-surface-variant">{t("subtitle")}</p>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <CalendarClock className="size-4 text-primary" aria-hidden />
            {t("month")}
            <Select
              value={state.month}
              onChange={(e) =>
                router.push(`${hrHref}/work-hours?month=${e.target.value}`)
              }
              className="h-10 w-44"
              aria-label={t("month")}
            >
              {recentMonths(state.today).map((m) => (
                <option key={m} value={m}>
                  {monthName(m)}
                </option>
              ))}
            </Select>
          </label>
        </header>

        {demo && (
          <p className="rounded-lg bg-surface-container-low px-5 py-3 text-sm text-on-surface-variant">
            {t("demoNotice")}
          </p>
        )}

        <div
          role="tablist"
          aria-label={t("title")}
          className="flex flex-wrap gap-2"
        >
          {tabs
            .filter((x) => x.show)
            .map(({ key, icon: Icon }) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={cn(
                  "flex h-11 items-center gap-2 rounded-sm px-5 text-sm font-semibold ghost-border transition-colors",
                  tab === key
                    ? "bg-primary-fixed text-primary"
                    : "bg-surface-container-lowest hover:bg-surface-container-low",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {t(`tabs.${key}`)}
              </button>
            ))}
        </div>

        {tab === "mine" && <MyHours {...shared} />}
        {tab === "team" && state.canManage && <TeamHours {...shared} />}
        {tab === "settings" && state.canSettings && (
          <WorkDaySettings {...shared} />
        )}
      </div>

      {notice && (
        <p
          role="status"
          className="fixed inset-x-4 bottom-6 z-50 mx-auto max-w-md rounded-md bg-inverse-surface px-5 py-3 text-center text-sm text-inverse-on-surface shadow-ambient-lg"
        >
          {notice}
        </p>
      )}
    </div>
  );
}
