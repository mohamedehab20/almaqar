"use client";

/** Adding and editing the marketing room's social accounts and campaigns. Part of sections.tsx. */

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { platforms, type Campaign, type CampaignStage, type ChannelMetrics, type Client, type Platform, type SocialAccount } from "../model";

const label = "flex flex-col gap-1 text-xs font-semibold";
const form = "grid gap-3 rounded-lg bg-surface-container-lowest p-5 shadow-ambient ghost-border sm:grid-cols-2 lg:grid-cols-4";

export type AccountDraft = Pick<SocialAccount, "clientId" | "platform" | "handle" | "followers" | "status">;

export function AccountForm({ account, clients, busy, onSave, onClose }: { account: SocialAccount | null; clients: Client[]; busy: boolean; onSave: (draft: AccountDraft) => void; onClose: () => void }) {
  const t = useTranslations("marketing.accounts");
  const locale = useLocale() as "ar" | "en";
  const [d, setD] = useState<AccountDraft>(account ?? { clientId: clients[0]?.id ?? "", platform: "Instagram", handle: "", followers: 0, status: "connected" });
  return (
    <form
      className={form}
      onSubmit={(e) => {
        e.preventDefault();
        if (d.clientId && d.handle.trim()) onSave({ ...d, handle: d.handle.trim() });
      }}
    >
      {/* The client and platform of a saved account do not change */}
      {!account && (
        <>
          <label className={label}>
            {t("client")}
            <Select required value={d.clientId} onChange={(e) => setD({ ...d, clientId: e.target.value })} className="h-10">
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name[locale]}
                </option>
              ))}
            </Select>
          </label>
          <label className={label}>
            {t("platform")}
            <Select value={d.platform} onChange={(e) => setD({ ...d, platform: e.target.value as Platform })} className="h-10">
              {platforms.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </Select>
          </label>
        </>
      )}
      <label className={label}>
        {t("handle")}
        <input autoFocus required maxLength={120} dir="ltr" value={d.handle} onChange={(e) => setD({ ...d, handle: e.target.value })} placeholder="@" className={fieldClass} />
      </label>
      <label className={label}>
        {t("followers")}
        <input type="number" min={0} max={1e12} step={1} inputMode="numeric" dir="ltr" value={d.followers || ""} onChange={(e) => setD({ ...d, followers: Number(e.target.value) })} className={fieldClass} />
      </label>
      <label className={label}>
        {t("statusLabel")}
        <Select value={d.status} onChange={(e) => setD({ ...d, status: e.target.value as SocialAccount["status"] })} className="h-10">
          {(["connected", "attention", "disconnected"] as const).map((s) => (
            <option key={s} value={s}>
              {t(`status.${s}`)}
            </option>
          ))}
        </Select>
      </label>
      <FormButtons busy={busy} save={t("save")} cancel={t("cancel")} onClose={onClose} />
    </form>
  );
}

function FormButtons({ busy, save, cancel, onClose }: { busy: boolean; save: string; cancel: string; onClose: () => void }) {
  return (
    <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
      <Button type="submit" size="sm" disabled={busy}>
        {save}
      </Button>
      <Button size="sm" variant="tertiary" onClick={onClose}>
        {cancel}
      </Button>
    </div>
  );
}

export type CampaignDraft = Omit<Campaign, "id" | "name"> & { name: string; metrics: Partial<Record<Platform, ChannelMetrics>> };

const NO_METRICS: ChannelMetrics = { reach: 0, results: 0, conversions: 0, spend: 0 };

export function CampaignForm({ campaign, clients, busy, onSave, onClose }: { campaign: Campaign | null; clients: Client[]; busy: boolean; onSave: (draft: CampaignDraft) => void; onClose: () => void }) {
  const t = useTranslations("marketing.campaigns");
  const locale = useLocale() as "ar" | "en";
  const [d, setD] = useState<CampaignDraft>(
    campaign
      ? { ...campaign, name: campaign.name[locale], metrics: campaign.metrics ?? {} }
      : { name: "", clientId: clients[0]?.id ?? "", channels: [], stage: "planning", progress: 0, start: "", end: "", spent: 0, metrics: {} },
  );
  const [problem, setProblem] = useState<"pickChannel" | "badDates" | null>(null);

  return (
    <form
      className={form}
      onSubmit={(e) => {
        e.preventDefault();
        if (!d.channels.length) return setProblem("pickChannel");
        if (d.start && d.end && d.end < d.start) return setProblem("badDates");
        setProblem(null);
        if (d.clientId && d.name.trim()) onSave({ ...d, name: d.name.trim() });
      }}
    >
      <label className={cn(label, "sm:col-span-2")}>
        {t("name")}
        <input autoFocus required maxLength={120} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} className={fieldClass} />
      </label>
      {!campaign && (
        <label className={label}>
          {t("client")}
          <Select required value={d.clientId} onChange={(e) => setD({ ...d, clientId: e.target.value })} className="h-10">
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name[locale]}
              </option>
            ))}
          </Select>
        </label>
      )}
      <label className={label}>
        {t("stageLabel")}
        <Select value={d.stage} onChange={(e) => setD({ ...d, stage: e.target.value as CampaignStage })} className="h-10">
          {(["planning", "running", "review", "done"] as const).map((s) => (
            <option key={s} value={s}>
              {t(`stage.${s}`)}
            </option>
          ))}
        </Select>
      </label>
      <label className={label}>
        {t("start")}
        <input type="date" value={d.start} onChange={(e) => setD({ ...d, start: e.target.value })} className={fieldClass} />
      </label>
      <label className={label}>
        {t("end")}
        <input type="date" min={d.start || undefined} value={d.end} onChange={(e) => setD({ ...d, end: e.target.value })} className={fieldClass} />
      </label>
      <fieldset className="flex flex-col gap-1.5 text-xs font-semibold sm:col-span-2 lg:col-span-4">
        <legend className="mb-1.5">{t("channels")}</legend>
        <div className="flex flex-wrap gap-2">
          {platforms.map((p) => {
            const on = d.channels.includes(p);
            return (
              <label key={p} className={cn("cursor-pointer rounded-full px-3 py-1.5 has-focus-visible:ring-2 has-focus-visible:ring-primary/40", on ? "bg-tertiary-fixed font-bold text-tertiary" : "bg-surface-container-low text-on-surface-variant")}>
                <input type="checkbox" className="sr-only" checked={on} onChange={() => setD({ ...d, channels: on ? d.channels.filter((x) => x !== p) : [...d.channels, p] })} />
                <span dir="ltr">{p}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      {campaign && (
        <>
          <label className={label}>
            {t("progress")}
            <input type="number" min={0} max={100} step={1} dir="ltr" disabled={d.stage === "done"} value={d.stage === "done" ? 100 : Math.round(d.progress * 100)} onChange={(e) => setD({ ...d, progress: Math.min(100, Math.max(0, Number(e.target.value))) / 100 })} className={fieldClass} />
          </label>
          <label className={label}>
            {t("spent")}
            <input type="number" min={0} max={1e10} step="any" dir="ltr" value={d.spent || ""} onChange={(e) => setD({ ...d, spent: Number(e.target.value) })} className={fieldClass} />
          </label>
          {d.channels.length > 0 && (
            <fieldset className="flex flex-col gap-2 text-xs font-semibold sm:col-span-2 lg:col-span-4">
              <legend className="mb-1.5">{t("metricsTitle")}</legend>
              {d.channels.map((p) => (
                <div key={p} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-5">
                  <span dir="ltr" className="col-span-2 self-center text-tertiary sm:col-span-1">
                    {p}
                  </span>
                  {(["reach", "results", "conversions", "spend"] as const).map((key) => (
                    <label key={key} className={label}>
                      {t(`metrics.${key}`)}
                      <input
                        type="number"
                        min={0}
                        max={key === "spend" ? 1e10 : 1e12}
                        step={key === "spend" ? "any" : 1}
                        dir="ltr"
                        value={d.metrics[p]?.[key] || ""}
                        onChange={(e) => setD({ ...d, metrics: { ...d.metrics, [p]: { ...(d.metrics[p] ?? NO_METRICS), [key]: Number(e.target.value) } } })}
                        className={fieldClass}
                      />
                    </label>
                  ))}
                </div>
              ))}
            </fieldset>
          )}
        </>
      )}
      {problem && <p className="text-sm text-danger sm:col-span-2 lg:col-span-4">{t(problem)}</p>}
      <FormButtons busy={busy} save={t("save")} cancel={t("cancel")} onClose={onClose} />
    </form>
  );
}
