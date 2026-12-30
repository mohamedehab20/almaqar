"use client";
import { ArrowRight, CalendarDays, Settings2, UserRound, Users, Wallet, type LucideIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useActionRunner } from "@/lib/action-runner";
import { useDateFormat, useNotice, useServerState } from "@/lib/hooks";
import { Select } from "@/components/ui/select";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

import { cancelLeave, decideLeave, requestLeave, saveLeaveSettings, setLeaveAllowance } from "../actions";
import { checkRequest, workingDays, type Allowances, type LeaveRequest, type LeaveType } from "../calc";
import type { LeaveData } from "../service";
import { MyLeave } from "./my-leave";
import { TeamRequests, Balances } from "./team-leave";
import { PolicySettings } from "./leave-settings";
import { Notice } from "@/components/ui/notice";

type Tab = "mine" | "team" | "balances" | "settings";

/**
 * HR → Leave: the employee's balances and requests, the team's requests to approve, per-employee balances
 * and the company policy. `companyId` null = the public demo (changes stay in the browser).
 */
export function LeaveView({ data, companyId, hrHref }: { data: LeaveData; companyId: string | null; hrHref: string }) {
  const t = useTranslations("leave");
  const tErr = useTranslations("errors");
  const locale = useLocale() as "ar" | "en";

  // Local copy: the demo changes it directly; a real company gets fresh data from the server after each save
  const [state, setState] = useServerState(data);

  const [tab, setTab] = useState<Tab>("mine");
  const [year, setYear] = useState(data.year);
  const [notice, setNotice] = useNotice();

  const memberById = useMemo(() => new Map(state.members.map((m) => [m.id, m])), [state.members]);
  const nameOf = (id: string | null) => (id ? (state.names[id]?.[locale] ?? "—") : "—");
  const errorText = (code: string) => (["overlap", "insufficient_balance", "invalid", "forbidden"].includes(code) ? t(`errors.${code}`) : tErr(code));

  /** Runs a change: locally in the demo, through the server otherwise. */
  const { runLocal: run, pending, demo } = useActionRunner({ companyId, notify: setNotice, errorText: errorText });

  const actions = {
    request(input: { type: LeaveType; startsOn: string; endsOn: string; reason: string }, after: () => void) {
      run(
        () => {
          const problem = checkRequest({ memberId: state.meId, ...input }, state);
          if (problem) return problem;
          const request: LeaveRequest = {
            id: `demo-${Date.now()}`,
            memberId: state.meId,
            ...input,
            reason: input.reason.trim() || null,
            days: workingDays(input.startsOn, input.endsOn, state.settings.weekendDays),
            status: "pending",
            decidedById: null,
            decidedAt: null,
            decisionNote: null,
            createdAt: new Date().toISOString(),
          };
          setState((s) => ({ ...s, requests: [...s.requests, request] }));
          return null;
        },
        () => requestLeave({ companyId: companyId!, ...input, reason: input.reason.trim() || null }),
        t("notices.requested"),
        after,
      );
    },
    cancel(request: LeaveRequest) {
      run(
        () => {
          setState((s) => ({ ...s, requests: s.requests.map((r) => (r.id === request.id ? { ...r, status: "cancelled" } : r)) }));
          return null;
        },
        () => cancelLeave({ requestId: request.id }),
        t("notices.cancelled"),
        undefined,
        { invalid: t("errors.notCancellable") },
      );
    },
    decide(request: LeaveRequest, decision: "approved" | "rejected", note: string) {
      run(
        () => {
          if (request.status !== "pending") return "conflict";
          if (decision === "approved") {
            const problem = checkRequest(request, state, request.id);
            if (problem) return problem;
          }
          const decided = { status: decision, decidedById: state.meId, decidedAt: new Date().toISOString(), decisionNote: note.trim() || null };
          setState((s) => ({ ...s, requests: s.requests.map((r) => (r.id === request.id ? { ...r, ...decided } : r)) }));
          return null;
        },
        () => decideLeave({ requestId: request.id, decision, note: note.trim() || null }),
        t(decision === "approved" ? "notices.approved" : "notices.rejected"),
        undefined,
        { conflict: t("errors.alreadyDecided") },
      );
    },
    setAllowance(memberId: string, type: LeaveType, allowance: number | null) {
      run(
        () => {
          setState((s) => ({
            ...s,
            overrides: [
              ...s.overrides.filter((o) => !(o.memberId === memberId && o.type === type && o.year === year)),
              ...(allowance === null ? [] : [{ memberId, type, year, allowance }]),
            ],
          }));
          return null;
        },
        () => setLeaveAllowance({ memberId, year, type, allowance }),
        t("notices.balanceSaved"),
      );
    },
    saveSettings(allowances: Allowances, weekendDays: number[]) {
      run(
        () => {
          if (weekendDays.length > 3) return "invalid";
          setState((s) => ({ ...s, settings: { allowances, weekendDays } }));
          return null;
        },
        () => saveLeaveSettings({ companyId: companyId!, allowances, weekendDays }),
        t("notices.settingsSaved"),
      );
    },
  };

  const fmt = useDateFormat({ weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const range = (r: Pick<LeaveRequest, "startsOn" | "endsOn">) => {
    const from = fmt.format(new Date(`${r.startsOn}T00:00:00Z`));
    return r.startsOn === r.endsOn ? from : `${from} ${locale === "ar" ? "←" : "→"} ${fmt.format(new Date(`${r.endsOn}T00:00:00Z`))}`;
  };

  const waiting = state.requests.filter((r) => r.status === "pending" && r.memberId !== state.meId).length;
  const tabs: { key: Tab; icon: LucideIcon; show: boolean; badge?: number }[] = [
    { key: "mine", icon: UserRound, show: true },
    { key: "team", icon: Users, show: state.canManage, badge: waiting },
    { key: "balances", icon: Wallet, show: state.canManage },
    { key: "settings", icon: Settings2, show: state.canSettings },
  ];

  const shared = { state, year, nameOf, range, pending, actions, memberById };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-6 p-4 sm:p-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Link href={hrHref} className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
              <ArrowRight className="size-4 ltr:rotate-180" aria-hidden />
              {t("backToHr")}
            </Link>
            <h2 className="text-2xl font-extrabold sm:text-3xl">{t("title")}</h2>
            <p className="mt-1 text-on-surface-variant">{t("subtitle")}</p>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <CalendarDays className="size-4 text-primary" aria-hidden />
            {t("year")}
            <Select value={year} onChange={(e) => setYear(Number(e.target.value))} className="h-10 w-28" aria-label={t("year")}>
              {[data.year - 1, data.year, data.year + 1].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </Select>
          </label>
        </header>

        {demo && <p className="rounded-lg bg-surface-container-low px-5 py-3 text-sm text-on-surface-variant">{t("demoNotice")}</p>}

        <div role="tablist" aria-label={t("title")} className="flex flex-wrap gap-2">
          {tabs
            .filter((x) => x.show)
            .map(({ key, icon: Icon, badge }) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={cn(
                  "flex h-11 items-center gap-2 rounded-sm px-5 text-sm font-semibold ghost-border transition-colors",
                  tab === key ? "bg-primary-fixed text-primary" : "bg-surface-container-lowest hover:bg-surface-container-low",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {t(`tabs.${key}`)}
                {Boolean(badge) && <span className="grid min-w-5 place-items-center rounded-full bg-danger px-1.5 text-xs font-bold text-white">{badge}</span>}
              </button>
            ))}
        </div>

        {tab === "mine" && <MyLeave {...shared} />}
        {tab === "team" && state.canManage && <TeamRequests {...shared} />}
        {tab === "balances" && state.canManage && <Balances {...shared} />}
        {tab === "settings" && state.canSettings && <PolicySettings {...shared} />}
      </div>

      <Notice message={notice} />
    </div>
  );
}
