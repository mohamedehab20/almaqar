"use client";

/** The company's leave policy. Part of leave-view.tsx. */

import { Check } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { LEAVE_TYPES } from "@/modules/leave/calc";
import { Shared } from "./leave-shared";
import { fieldClass } from "@/components/ui/input";

// ---------- Company policy ----------

export function PolicySettings({ state, pending, actions }: Shared) {
  const t = useTranslations("leave");
  const locale = useLocale() as "ar" | "en";
  const [allowances, setAllowances] = useState(state.settings.allowances);
  const [weekend, setWeekend] = useState(state.settings.weekendDays);
  // Sunday … Saturday, labelled in the page language
  const dayName = (d: number) => new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 0, 4 + d)));

  return (
    <form
      className="flex max-w-3xl flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        actions.saveSettings(allowances, weekend);
      }}
    >
      <section className="flex flex-col gap-4 rounded-xl bg-surface-container-lowest p-5 shadow-ambient">
        <h3 className="text-lg font-bold">{t("settings.allowancesTitle")}</h3>
        <p className="text-sm text-on-surface-variant">{t("settings.allowancesHint")}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {LEAVE_TYPES.map((type) => (
            <label key={type} className="flex flex-col gap-1 text-sm font-semibold">
              {t(`types.${type}`)}
              <span className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={366}
                  dir="ltr"
                  value={allowances[type] ?? ""}
                  placeholder={t("settings.noLimit")}
                  onChange={(e) => setAllowances({ ...allowances, [type]: e.target.value === "" ? null : Math.max(0, Number(e.target.value)) })}
                  className={fieldClass}
                />
                <span className="shrink-0 text-on-surface-variant">{t("settings.perYear")}</span>
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-xl bg-surface-container-lowest p-5 shadow-ambient">
        <h3 className="text-lg font-bold">{t("settings.weekendTitle")}</h3>
        <p className="text-sm text-on-surface-variant">{t("settings.weekendHint")}</p>
        <div className="flex flex-wrap gap-2">
          {[6, 0, 1, 2, 3, 4, 5].map((d) => {
            const on = weekend.includes(d);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                onClick={() => setWeekend(on ? weekend.filter((x) => x !== d) : [...weekend, d].sort())}
                className={cn("h-10 rounded-full px-4 text-sm font-semibold transition-colors", on ? "bg-primary text-on-primary" : "bg-surface-container-low hover:bg-surface-container")}
              >
                {dayName(d)}
              </button>
            );
          })}
        </div>
        {weekend.length > 3 && <p className="text-sm text-danger">{t("settings.tooMany")}</p>}
      </section>

      <div>
        <Button type="submit" disabled={pending || weekend.length > 3}>
          <Check className="size-4" aria-hidden />
          {t("actions.save")}
        </Button>
      </div>
    </form>
  );
}
