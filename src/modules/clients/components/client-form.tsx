"use client";

/** Adding or editing a portal client, and booking a meeting with them. Part of client-portal-view.tsx. */

import { Check } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { SWITCHABLE_ROOMS } from "@/lib/rooms";
import { defaultAccess, FEATURES_BY_KIND, PORTAL_FEATURES, type PortalFeature } from "@/modules/clients/access";
import type { ClientPortalData, PortalClient } from "@/modules/clients/service";
import { featureIcon, OwnerValue, ownerOf, kindOf, Draft } from "./client-portal-shared";
import { EMAIL_PATTERN, fieldClass } from "@/components/ui/input";
import { useTimeZone } from "@/lib/time-zone";
import { storedFileName } from "@/modules/files/open";
import { MAX_FILE_BYTES } from "@/modules/files/upload";
import { localParts, zonedToUtc } from "@/modules/hours/calc";

export function ClientForm({
  client,
  state,
  pending,
  ownerLabel,
  onSubmit,
  onClose,
}: {
  client: PortalClient | null;
  state: ClientPortalData;
  pending: boolean;
  ownerLabel: (v: OwnerValue) => string;
  onSubmit: (d: Draft) => void;
  onClose: () => void;
}) {
  const t = useTranslations("clientsPortal");
  const locale = useLocale() as "ar" | "en";
  const [d, setD] = useState<Draft>({
    name: client?.name ?? "",
    owner: client ? ownerOf(client) : "room:marketing",
    industry: client?.industry ?? "",
    status: client?.status ?? "onboarding",
    managerId: client?.managerId ?? "",
    contactName: client?.contactName ?? "",
    contactPhone: client?.contactPhone ?? "",
    contactEmail: client?.contactEmail ?? "",
    notes: client?.notes ?? "",
    portalAccess: client?.portalAccess ?? defaultAccess("client"),
    runId: client?.runId ?? "",
    candidateId: client?.candidateId ?? "",
    monthlyBudget: client?.monthlyBudget ? String(client.monthlyBudget) : "",
    packageDeliverables: client?.packageDeliverables?.toString() ?? "",
    packageRevisionsPerPost: client?.packageRevisionsPerPost?.toString() ?? "",
    contract: undefined,
  });
  const [badFile, setBadFile] = useState(false);
  const contractName = d.contract ? d.contract.name : d.contract === undefined && client?.contractPath ? storedFileName(client.contractPath) : null;
  const kind = kindOf(d.owner);
  const offered = FEATURES_BY_KIND[kind];
  const set = (k: keyof Draft) => (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value });
  // A new client starts from the default of its kind; editing keeps what was chosen
  const setOwner = (e: { target: { value: string } }) => {
    const owner = e.target.value;
    const next = kindOf(owner);
    if (next === kind) return setD({ ...d, owner });
    // Another kind: a new person starts from its defaults; an existing one keeps only the parts that still fit
    const access = client ? d.portalAccess.filter((f) => FEATURES_BY_KIND[next].includes(f)) : defaultAccess(next);
    setD({ ...d, owner, portalAccess: access });
  };
  const toggleFeature = (f: PortalFeature) =>
    setD({ ...d, portalAccess: d.portalAccess.includes(f) ? d.portalAccess.filter((x) => x !== f) : PORTAL_FEATURES.filter((x) => x === f || d.portalAccess.includes(x)) });
  const visitor = kind !== "client";

  return (
    <form
      className="grid gap-4 rounded-xl bg-surface-container-lowest p-5 shadow-ambient sm:grid-cols-2 lg:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (d.name.trim() && !(kind === "operation" && !d.runId) && !(kind === "candidate" && !d.candidateId)) onSubmit(d);
      }}
    >
      <h3 className="text-lg font-bold sm:col-span-2 lg:col-span-4">{t(client ? "form.editTitle" : "form.newTitle")}</h3>
      <label className="flex flex-col gap-1 text-sm font-semibold sm:col-span-2">
        {t(visitor ? "form.visitorName" : "form.name")}
        <input autoFocus required maxLength={120} value={d.name} onChange={set("name")} className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold sm:col-span-2">
        {t("form.owner")}
        <Select value={d.owner} onChange={setOwner} className="h-10 bg-surface-container-low">
          <optgroup label={t("form.rooms")}>
            {SWITCHABLE_ROOMS.filter((key) => key !== "clients").map((key) => (
              <option key={key} value={`room:${key}`}>
                {ownerLabel(`room:${key}`)}
              </option>
            ))}
          </optgroup>
          {state.departments.length > 0 && (
            <optgroup label={t("form.departments")}>
              {state.departments
                .filter((dep) => dep.active !== false || d.owner === `dept:${dep.id}`)
                .map((dep) => (
                  <option key={dep.id} value={`dept:${dep.id}`}>
                    {dep.name[locale]}
                  </option>
                ))}
            </optgroup>
          )}
          <optgroup label={t("form.other")}>
            <option value="visitor">{t("owner.visitor")}</option>
            <option value="operation">{t("owner.operation")}</option>
            <option value="candidate">{t("owner.candidate")}</option>
          </optgroup>
        </Select>
        <span className="text-xs font-normal text-on-surface-variant">{t(kind === "client" ? "form.ownerHint" : `form.${kind}Hint`)}</span>
      </label>
      {kind === "operation" && (
        <label className="flex flex-col gap-1 text-sm font-semibold sm:col-span-2">
          {t("form.run")}
          <Select required value={d.runId} onChange={set("runId")} className="h-10 bg-surface-container-low">
            <option value="">—</option>
            {state.runs.map((r) => (
              <option key={r.id} value={r.id}>
                {r.code} · {r.subject[locale]}
              </option>
            ))}
          </Select>
          {state.runs.length === 0 && <span className="text-xs font-normal text-on-surface-variant">{t("form.noRuns")}</span>}
        </label>
      )}
      {kind === "candidate" && (
        <label className="flex flex-col gap-1 text-sm font-semibold sm:col-span-2">
          {t("form.candidate")}
          <Select required value={d.candidateId} onChange={set("candidateId")} className="h-10 bg-surface-container-low">
            <option value="">—</option>
            {state.candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.job}
              </option>
            ))}
          </Select>
          {state.candidates.length === 0 && <span className="text-xs font-normal text-on-surface-variant">{t("form.noCandidates")}</span>}
        </label>
      )}
      {kind === "client" && (
        <>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            {t("form.industry")}
            <input maxLength={80} value={d.industry} onChange={set("industry")} className={fieldClass} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            {t("form.status")}
            <Select value={d.status} onChange={set("status")} className="h-10 bg-surface-container-low">
              {(["onboarding", "active", "paused"] as const).map((s) => (
                <option key={s} value={s}>
                  {t(`status.${s}`)}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            {t("form.monthlyBudget")}
            <input type="number" min={0} max={1e10} step="any" inputMode="decimal" dir="ltr" value={d.monthlyBudget} onChange={set("monthlyBudget")} className={fieldClass} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            {t("form.packageDeliverables")}
            <input type="number" min={0} max={10000} step={1} inputMode="numeric" dir="ltr" value={d.packageDeliverables} onChange={set("packageDeliverables")} className={fieldClass} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            {t("form.packageRevisions")}
            <input type="number" min={0} max={100} step={1} inputMode="numeric" dir="ltr" value={d.packageRevisionsPerPost} onChange={set("packageRevisionsPerPost")} className={fieldClass} />
          </label>
        </>
      )}
      {offered.includes("files") && (
        <div className="flex flex-col gap-1 text-sm font-semibold sm:col-span-2">
          {t("form.contract")}
          <div className="flex flex-wrap items-center gap-2 font-normal">
            {contractName && <bdi className="max-w-60 truncate rounded-md bg-surface-container-low px-3 py-2">{contractName}</bdi>}
            <label className="flex h-10 cursor-pointer items-center rounded-md px-3 font-semibold text-primary ghost-border hover:bg-surface-container-low">
              {t(contractName ? "form.contractReplace" : "form.contractPick")}
              <input
                type="file"
                accept=".pdf,.doc,.docx,image/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  const bad = file.size === 0 || file.size > MAX_FILE_BYTES;
                  setBadFile(bad);
                  if (!bad) setD({ ...d, contract: file });
                }}
              />
            </label>
            {contractName && (
              <button type="button" onClick={() => setD({ ...d, contract: client?.contractPath ? null : undefined })} className="text-xs font-semibold text-danger hover:underline">
                {t("form.contractRemove")}
              </button>
            )}
          </div>
          <span className={cn("text-xs font-normal", badFile ? "text-danger" : "text-on-surface-variant")}>{t(badFile ? "form.badFile" : "form.contractHint")}</span>
        </div>
      )}
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t(visitor ? "form.host" : "form.manager")}
        <Select value={d.managerId} onChange={set("managerId")} className="h-10 bg-surface-container-low">
          <option value="">—</option>
          {state.members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name[locale]}
            </option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("form.contactName")}
        <input maxLength={120} value={d.contactName} onChange={set("contactName")} className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("form.phone")}
        <input type="tel" dir="ltr" maxLength={40} value={d.contactPhone} onChange={set("contactPhone")} className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("form.email")}
        <input type="email" pattern={EMAIL_PATTERN} title={t("form.emailHint")} dir="ltr" maxLength={200} value={d.contactEmail} onChange={set("contactEmail")} className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold sm:col-span-2 lg:col-span-4">
        {t(visitor ? "form.visitPurpose" : "form.notes")}
        <textarea rows={2} maxLength={2000} value={d.notes} onChange={set("notes")} className="rounded-md bg-surface-container-low p-3 text-sm font-normal outline-none focus:ring-2 focus:ring-primary/40" />
      </label>
      <fieldset className="flex flex-col gap-2 text-sm font-semibold sm:col-span-2 lg:col-span-4">
        <legend className="mb-1">{t("access.title")}</legend>
        <div className="flex flex-wrap gap-2">
          {PORTAL_FEATURES.filter((f) => offered.includes(f)).map((f) => {
            const on = d.portalAccess.includes(f);
            const Icon = featureIcon[f];
            return (
              <button
                key={f}
                type="button"
                role="switch"
                aria-checked={on}
                onClick={() => toggleFeature(f)}
                className={cn("flex h-10 items-center gap-2 rounded-md px-3 text-sm transition-colors", on ? "bg-primary-fixed font-bold text-primary ring-2 ring-primary/30" : "bg-surface-container-low text-on-surface-variant")}
              >
                <Icon className="size-4" aria-hidden />
                {t(`access.features.${f}`)}
              </button>
            );
          })}
        </div>
        <span className="text-xs font-normal text-on-surface-variant">{t("access.hint")}</span>
      </fieldset>
      <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
        <Button type="submit" disabled={pending || !d.name.trim()}>
          <Check className="size-4" aria-hidden />
          {t("form.save")}
        </Button>
        <Button variant="tertiary" onClick={onClose}>
          {t("form.close")}
        </Button>
      </div>
    </form>
  );
}

export function MeetingForm({
  client,
  pending,
  managerName,
  onSubmit,
  onClose,
}: {
  client: PortalClient;
  pending: boolean;
  managerName?: string;
  onSubmit: (at: string, minutes: number, place: string, title: string) => void;
  onClose: () => void;
}) {
  const t = useTranslations("clientsPortal");
  const timeZone = useTimeZone();
  // Tomorrow on the company's calendar
  const [date, setDate] = useState(() => localParts(Date.now() + 86_400_000, timeZone).date);
  const [time, setTime] = useState("11:00");
  const [minutes, setMinutes] = useState(60);
  const [place, setPlace] = useState("");
  const [title, setTitle] = useState("");
  return (
    <form
      className="grid gap-3 rounded-lg bg-tertiary-fixed/40 p-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        // The time typed is the company's time, whatever the device's clock is set to
        onSubmit(zonedToUtc(date, time, timeZone), minutes, place.trim(), title.trim());
      }}
    >
      <label className="flex flex-col gap-1 text-xs font-semibold sm:col-span-2">
        {t("meeting.title")}
        <input maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={client.name} className={cn(fieldClass, "bg-surface-container-lowest")} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold">
        {t("meeting.date")}
        <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={cn(fieldClass, "bg-surface-container-lowest")} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold">
        {t("meeting.time")}
        <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} className={cn(fieldClass, "bg-surface-container-lowest")} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold">
        {t("meeting.duration")}
        <Select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className="h-10 bg-surface-container-lowest">
          {[30, 45, 60, 90, 120].map((m) => (
            <option key={m} value={m}>
              {t("meeting.minutes", { count: m })}
            </option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold">
        {t("meeting.place")}
        <input maxLength={300} value={place} onChange={(e) => setPlace(e.target.value)} placeholder={t("meeting.placeHint")} className={cn(fieldClass, "bg-surface-container-lowest")} />
      </label>
      <p className="text-xs text-on-surface-variant sm:col-span-2">{managerName ? t("meeting.withManager", { name: managerName }) : t("meeting.inSchedule")}</p>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm" disabled={pending}>
          <Check className="size-4" aria-hidden />
          {t("meeting.save")}
        </Button>
        <Button size="sm" variant="tertiary" onClick={onClose}>
          {t("form.close")}
        </Button>
      </div>
    </form>
  );
}
