"use client";

/** The company's working day. Part of hours-view.tsx. */

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { dailyMinutes, formatMinutes, TIME_ZONES, toMinutes } from "@/modules/hours/calc";
import { Shared } from "./hours-shared";
import { fieldOnCardClass } from "@/components/ui/input";

// ---------- The company's working day ----------

export function WorkDaySettings({ state, pending, actions }: Shared) {
  const t = useTranslations("hours");
  const [draft, setDraft] = useState(state.settings);
  const daily = dailyMinutes(draft);
  const valid =
    toMinutes(draft.dayEnd) > toMinutes(draft.dayStart) && daily > 0;

  return (
    <form
      className="flex max-w-3xl flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        actions.saveSettings(draft);
      }}
    >
      <section className="flex flex-col gap-4 rounded-xl bg-surface-container-lowest p-5 shadow-ambient">
        <h3 className="text-lg font-bold">{t("settings.title")}</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            {t("settings.start")}
            <input
              type="time"
              required
              value={draft.dayStart}
              onChange={(e) => setDraft({ ...draft, dayStart: e.target.value })}
              className={cn(fieldOnCardClass, "bg-surface-container-low")}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            {t("settings.end")}
            <input
              type="time"
              required
              value={draft.dayEnd}
              onChange={(e) => setDraft({ ...draft, dayEnd: e.target.value })}
              className={cn(fieldOnCardClass, "bg-surface-container-low")}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            {t("settings.break")}
            <input
              type="number"
              min={0}
              max={600}
              dir="ltr"
              value={draft.breakMinutes}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  breakMinutes: Math.max(0, Number(e.target.value)),
                })
              }
              className={cn(fieldOnCardClass, "bg-surface-container-low")}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            {t("settings.grace")}
            <input
              type="number"
              min={0}
              max={240}
              dir="ltr"
              value={draft.graceMinutes}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  graceMinutes: Math.max(0, Number(e.target.value)),
                })
              }
              className={cn(fieldOnCardClass, "bg-surface-container-low")}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold sm:col-span-2">
            {t("settings.timeZone")}
            <Select
              value={draft.timeZone}
              onChange={(e) => setDraft({ ...draft, timeZone: e.target.value })}
            >
              {TIME_ZONES.map((z) => (
                <option key={z} value={z}>
                  {t(`zones.${z.replace("/", "_")}`)}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <p
          className={cn(
            "rounded-md px-4 py-3 text-sm",
            valid
              ? "bg-surface-container-low"
              : "bg-danger-container/60 text-danger",
          )}
        >
          {valid
            ? t("settings.daily", {
                time: formatMinutes(daily),
                late: draft.dayStart,
                grace: draft.graceMinutes,
              })
            : t("errors.invalid")}
        </p>
        <p className="text-sm text-on-surface-variant">
          {t("settings.weekendNote")}
        </p>
      </section>
      <div>
        <Button type="submit" disabled={pending || !valid}>
          <Check className="size-4" aria-hidden />
          {t("form.save")}
        </Button>
      </div>
    </form>
  );
}
