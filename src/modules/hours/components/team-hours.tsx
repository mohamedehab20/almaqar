"use client";

/** The hours of the people the member follows. Part of hours-view.tsx. */

import { ChevronDown } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Fragment, useState } from "react";
import { Avatar } from "@/components/shared/avatar";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { formatMinutes, localParts, sessionMinutes } from "@/modules/hours/calc";
import { DayTable } from "./my-hours";
import { signed, Shared } from "./hours-shared";

// ---------- Team (hours.manage) ----------

export function TeamHours({ state, now, pending, actions, summaryOf }: Shared) {
  const t = useTranslations("hours");
  const locale = useLocale() as "ar" | "en";
  const [open, setOpen] = useState<string | null>(null);
  const [department, setDepartment] = useState("all");
  const deptName = (id: string) =>
    state.departments.find((d) => d.id === id)?.name[locale] ?? "";

  const people = state.members
    .filter((m) => department === "all" || m.departmentId === department)
    .map((m) => ({ ...m, summary: summaryOf(m.id) }));
  const workingNow = state.sessions.filter(
    (s) => !s.endedAt && state.members.some((m) => m.id === s.memberId),
  );

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-container-lowest p-4 shadow-ambient">
        <span className="flex items-center gap-2 font-bold">
          <span className="size-2.5 rounded-full bg-success" aria-hidden />
          {t("team.workingNow", { count: workingNow.length })}
        </span>
        {workingNow.map((s) => {
          const m = state.members.find((x) => x.id === s.memberId)!;
          return (
            <span
              key={s.id}
              className="flex items-center gap-2 rounded-full bg-surface-container-low py-1 ps-1 pe-3 text-sm"
            >
              <Avatar name={m.name[locale]} size="sm" />
              {m.name[locale]}
              <span className="text-xs text-on-surface-variant">
                ·{" "}
                {t("team.since", {
                  time: localParts(s.startedAt, state.settings.timeZone).time,
                })}{" "}
                ({formatMinutes(sessionMinutes(s, now))})
              </span>
            </span>
          );
        })}
      </section>

      {state.departments.length > 1 && (
        <div className="w-56">
          <Select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="h-10"
            aria-label={t("team.department")}
          >
            <option value="all">{t("team.allDepartments")}</option>
            {state.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name[locale]}
              </option>
            ))}
          </Select>
        </div>
      )}

      <section className="overflow-x-auto rounded-xl bg-surface-container-lowest shadow-ambient">
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="text-xs text-on-surface-variant">
              {(
                [
                  "employee",
                  "present",
                  "late",
                  "absent",
                  "leave",
                  "worked",
                  "expected",
                  "balance",
                ] as const
              ).map((k) => (
                <th
                  key={k}
                  className={cn(
                    "py-3 text-start font-semibold",
                    k === "employee" ? "px-5" : "px-3",
                  )}
                >
                  {t(`team.columns.${k}`)}
                </th>
              ))}
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {people.map((m) => {
              const s = m.summary;
              const expanded = open === m.id;
              return (
                <Fragment key={m.id}>
                  <tr
                    className="cursor-pointer border-t border-outline-variant/30 hover:bg-surface-container-low/60"
                    onClick={() => setOpen(expanded ? null : m.id)}
                  >
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={m.name[locale]} size="sm" />
                        <div>
                          <p className="flex items-center gap-2 font-bold">
                            {m.name[locale]}
                            {s.working && (
                              <span
                                className="size-2 rounded-full bg-success"
                                title={t("team.inNow")}
                              />
                            )}
                          </p>
                          <p className="text-xs text-on-surface-variant">
                            {[m.title[locale], deptName(m.departmentId)]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      {s.presentDays} / {s.expectedDays}
                    </td>
                    <td
                      className={cn(
                        "px-3 py-3",
                        s.lateDays > 2 &&
                          "font-bold text-on-secondary-container",
                      )}
                    >
                      {s.lateDays}
                    </td>
                    <td
                      className={cn(
                        "px-3 py-3",
                        s.absentDays > 0 && "font-bold text-danger",
                      )}
                    >
                      {s.absentDays}
                    </td>
                    <td className="px-3 py-3">{s.leaveDays}</td>
                    <td
                      dir="ltr"
                      className="px-3 py-3 text-start font-mono rtl:text-end"
                    >
                      {formatMinutes(s.workedMinutes)}
                    </td>
                    <td
                      dir="ltr"
                      className="px-3 py-3 text-start font-mono rtl:text-end"
                    >
                      {formatMinutes(s.expectedMinutes)}
                    </td>
                    <td
                      dir="ltr"
                      className={cn(
                        "px-3 py-3 text-start font-mono font-bold rtl:text-end",
                        s.balanceMinutes >= 0 ? "text-success" : "text-danger",
                      )}
                    >
                      {signed(s.balanceMinutes)}
                    </td>
                    <td className="px-2">
                      <ChevronDown
                        className={cn(
                          "size-4 text-on-surface-variant transition-transform",
                          expanded && "rotate-180",
                        )}
                        aria-label={t(expanded ? "team.hide" : "team.show")}
                      />
                    </td>
                  </tr>
                  {expanded && (
                    <tr className="bg-surface-container-low/40">
                      <td colSpan={9} className="px-5 py-4">
                        <DayTable
                          rows={s.days}
                          state={state}
                          memberId={m.id}
                          canDelete={() => true}
                          pending={pending}
                          actions={actions}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        <p className="px-5 pb-4 pt-2 text-xs text-on-surface-variant">
          {t("team.legend")}
        </p>
      </section>
    </div>
  );
}
