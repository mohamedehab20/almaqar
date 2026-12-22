"use client";

/** Job openings and referrals. Part of recruitment-view.tsx. */

import { Check, Pencil, Plus, Trash2, UserPlus, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { EMPLOYMENT_TYPES, JOB_STATUSES, STAGES, stageCounts, WORK_MODES, type Job, type JobStatus } from "@/modules/recruitment/pipeline";
import type { JobInput, RecruitmentData } from "@/modules/recruitment/service";
import { CandidateForm } from "./candidates";
import { stageStyle, statusStyle, num, Shared } from "./recruitment-shared";
import { fieldClass, areaClass } from "@/components/ui/input";

// ---------- Jobs ----------

export function Jobs({ state, pending, actions, memberName, deptName, onShowCandidates }: Shared & { onShowCandidates: (jobId: string) => void }) {
  const t = useTranslations("recruitment");
  const [editing, setEditing] = useState<Job | "new" | null>(null);
  const [referring, setReferring] = useState<string | null>(null);
  const jobs = state.canManage ? state.jobs : state.jobs.filter((j) => j.status === "open");
  const salary = (j: Job) =>
    j.salaryMin != null || j.salaryMax != null ? t("jobs.salary", { range: [j.salaryMin, j.salaryMax].filter((v) => v != null).map((v) => num(v!)).join(" – ") }) : null;

  return (
    <div className="flex flex-col gap-5">
      {state.canManage && editing === null && (
        <div>
          <Button onClick={() => setEditing("new")}>
            <Plus className="size-4" aria-hidden />
            {t("jobs.add")}
          </Button>
        </div>
      )}
      {editing !== null && <JobForm state={state} job={editing === "new" ? null : editing} pending={pending} onClose={() => setEditing(null)} onSubmit={(job, input) => actions.saveJob(job, input, () => setEditing(null))} />}
      {referring && <CandidateForm state={state} pending={pending} referral defaultJob={referring} onClose={() => setReferring(null)} onSubmit={(input) => actions.add(input, () => setReferring(null))} />}

      {jobs.length === 0 ? (
        <p className="rounded-lg bg-surface-container-low px-4 py-8 text-center text-sm text-on-surface-variant">{t(state.canManage ? "jobs.empty" : "jobs.noneOpen")}</p>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {jobs.map((j) => {
            const counts = stageCounts(state.candidates, j.id);
            const hired = counts.hired;
            return (
              <li key={j.id} className={cn("flex flex-col gap-3 rounded-xl bg-surface-container-lowest p-5 shadow-ambient", j.status === "closed" && "opacity-75")}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold">{j.title}</h3>
                    <p className="text-sm text-on-surface-variant">
                      {[deptName(j.departmentId), t(`types.${j.employmentType}`), t(`modes.${j.workMode}`)].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold", statusStyle[j.status])}>{t(`jobStatus.${j.status}`)}</span>
                </div>
                <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <span>{t("jobs.openings", { hired, total: j.openings })}</span>
                  {salary(j) && <span className="text-on-surface-variant">{salary(j)}</span>}
                  {j.hiringManagerId && <span className="text-on-surface-variant">{t("jobs.manager", { name: memberName(j.hiringManagerId) ?? "—" })}</span>}
                </p>
                {j.description && <p className="text-sm text-on-surface-variant">{j.description}</p>}
                {j.requirements && <p className="text-sm text-on-surface-variant">{t("jobs.requirements", { text: j.requirements })}</p>}
                {state.canManage && (
                  <ul className="flex flex-wrap gap-1.5">
                    {STAGES.map((s) => (
                      <li key={s} className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", counts[s] ? stageStyle[s] : "bg-surface-container-low text-muted")}>
                        {t(`stages.${s}`)} {counts[s]}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                  {state.canManage ? (
                    <>
                      <Button size="sm" onClick={() => onShowCandidates(j.id)}>
                        <Users className="size-4" aria-hidden />
                        {t("jobs.candidates")}
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => setEditing(j)}>
                        <Pencil className="size-4" aria-hidden />
                        {t("jobs.edit")}
                      </Button>
                      <div className="w-36">
                        <Select value={j.status} disabled={pending} onChange={(e) => actions.setJobStatus(j, e.target.value as JobStatus)} aria-label={t("jobs.status")} className="h-8 text-xs">
                          {JOB_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {t(`jobStatus.${s}`)}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <Button size="sm" variant="icon" disabled={pending} onClick={() => actions.removeJob(j)} aria-label={t("jobs.delete")} title={t("jobs.delete")} className="text-danger">
                        <Trash2 className="size-4" aria-hidden />
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" onClick={() => setReferring(j.id)}>
                      <UserPlus className="size-4" aria-hidden />
                      {t("referrals.refer")}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function JobForm({ state, job, pending, onSubmit, onClose }: { state: RecruitmentData; job: Job | null; pending: boolean; onSubmit: (job: Job | null, input: JobInput) => void; onClose: () => void }) {
  const t = useTranslations("recruitment");
  const locale = useLocale() as "ar" | "en";
  const [draft, setDraft] = useState({
    title: job?.title ?? "",
    departmentId: job?.departmentId ?? "",
    employmentType: job?.employmentType ?? "fullTime",
    workMode: job?.workMode ?? "office",
    openings: job?.openings ?? 1,
    description: job?.description ?? "",
    requirements: job?.requirements ?? "",
    salaryMin: job?.salaryMin?.toString() ?? "",
    salaryMax: job?.salaryMax?.toString() ?? "",
    hiringManagerId: job?.hiringManagerId ?? "",
  });
  const set = (k: keyof typeof draft) => (e: { target: { value: string } }) => setDraft({ ...draft, [k]: e.target.value });
  const money = (v: string) => (v === "" ? null : Math.max(0, Number(v)));
  const badSalary = draft.salaryMin !== "" && draft.salaryMax !== "" && Number(draft.salaryMax) < Number(draft.salaryMin);

  return (
    <form
      className="grid gap-4 rounded-xl bg-surface-container-lowest p-5 shadow-ambient sm:grid-cols-2 lg:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!draft.title.trim() || badSalary) return;
        onSubmit(job, {
          title: draft.title.trim(),
          departmentId: draft.departmentId || null,
          employmentType: draft.employmentType,
          workMode: draft.workMode,
          openings: Math.max(1, Number(draft.openings) || 1),
          description: draft.description.trim() || null,
          requirements: draft.requirements.trim() || null,
          salaryMin: money(draft.salaryMin),
          salaryMax: money(draft.salaryMax),
          hiringManagerId: draft.hiringManagerId || null,
        });
      }}
    >
      <h3 className="text-lg font-bold sm:col-span-2 lg:col-span-4">{t(job ? "jobs.editTitle" : "jobs.newTitle")}</h3>
      <label className="flex flex-col gap-1 text-sm font-semibold sm:col-span-2">
        {t("jobs.title")}
        <input required maxLength={120} value={draft.title} onChange={set("title")} placeholder={t("jobs.titleHint")} className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("jobs.department")}
        <Select value={draft.departmentId} onChange={set("departmentId")} className="h-10 bg-surface-container-low">
          <option value="">—</option>
          {state.departments
            .filter((d) => d.active !== false || d.id === draft.departmentId)
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name[locale]}
              </option>
            ))}
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("jobs.hiringManager")}
        <Select value={draft.hiringManagerId} onChange={set("hiringManagerId")} className="h-10 bg-surface-container-low">
          <option value="">—</option>
          {state.members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name[locale]}
            </option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("jobs.type")}
        <Select value={draft.employmentType} onChange={set("employmentType")} className="h-10 bg-surface-container-low">
          {EMPLOYMENT_TYPES.map((x) => (
            <option key={x} value={x}>
              {t(`types.${x}`)}
            </option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("jobs.mode")}
        <Select value={draft.workMode} onChange={set("workMode")} className="h-10 bg-surface-container-low">
          {WORK_MODES.map((x) => (
            <option key={x} value={x}>
              {t(`modes.${x}`)}
            </option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("jobs.openingsLabel")}
        <input type="number" min={1} max={500} dir="ltr" value={draft.openings} onChange={set("openings")} className={fieldClass} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {t("jobs.salaryMin")}
          <input type="number" min={0} dir="ltr" value={draft.salaryMin} onChange={set("salaryMin")} className={fieldClass} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {t("jobs.salaryMax")}
          <input type="number" min={0} dir="ltr" value={draft.salaryMax} onChange={set("salaryMax")} className={cn(fieldClass, badSalary && "ring-2 ring-danger")} />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm font-semibold sm:col-span-2">
        {t("jobs.description")}
        <textarea rows={3} maxLength={4000} value={draft.description} onChange={set("description")} className={areaClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold sm:col-span-2">
        {t("jobs.requirementsLabel")}
        <textarea rows={3} maxLength={4000} value={draft.requirements} onChange={set("requirements")} className={areaClass} />
      </label>
      <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
        <Button type="submit" disabled={pending || !draft.title.trim() || badSalary}>
          <Check className="size-4" aria-hidden />
          {t("jobs.save")}
        </Button>
        <Button variant="tertiary" onClick={onClose}>
          {t("close")}
        </Button>
      </div>
    </form>
  );
}

// ---------- My referrals (members without recruitment.manage) ----------

export function Referrals({ state, jobById }: Shared) {
  const t = useTranslations("recruitment");
  const mine = state.candidates.filter((c) => c.referredById === state.meId);
  return mine.length === 0 ? (
    <p className="rounded-lg bg-surface-container-low px-4 py-8 text-center text-sm text-on-surface-variant">{t("referrals.empty")}</p>
  ) : (
    <ul className="flex flex-col gap-3">
      {mine.map((c) => (
        <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-container-lowest p-4 shadow-ambient">
          <div>
            <p className="font-bold">{c.name}</p>
            <p className="text-sm text-on-surface-variant">{jobById.get(c.jobId)?.title ?? "—"}</p>
          </div>
          <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold", stageStyle[c.stage])}>{t(`stages.${c.stage}`)}</span>
        </li>
      ))}
    </ul>
  );
}
