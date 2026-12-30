"use client";
import { ArrowRight, BriefcaseBusiness, CalendarClock, UserCheck, Users, type LucideIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useActionRunner } from "@/lib/action-runner";
import { useNotice, useServerState } from "@/lib/hooks";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

import { useTimeZone } from "@/lib/time-zone";
import { addCandidate, createJob, deleteCandidate, deleteJob, hireCandidate, moveCandidate, scheduleInterview, updateCandidate, updateJob } from "../actions";
import { ACTIVE_STAGES, canMove, daysSince, type Candidate, type Job, type JobStatus, type Stage } from "../pipeline";
import type { JobInput, RecruitmentData } from "../service";
import { Pipeline, CandidatePanel } from "./candidates";
import { Jobs, Referrals } from "./jobs";
import { num, NewCandidate } from "./recruitment-shared";
import { Notice } from "@/components/ui/notice";

type Tab = "pipeline" | "jobs" | "referrals";

/**
 * HR → «التوظيف»: job openings, candidates through the stages (applied → screening → interview → offer →
 * hired / rejected), interviews booked into the company schedule, hiring into the team, and referrals by
 * employees. `companyId` null = the public demo (changes stay in the browser).
 */
export function RecruitmentView({ data, companyId, companySlug }: { data: RecruitmentData; companyId: string | null; companySlug: string }) {
  const t = useTranslations("recruitment");
  const tErr = useTranslations("errors");
  const locale = useLocale() as "ar" | "en";

  const [state, setState] = useServerState(data);
  const [tab, setTab] = useState<Tab>(data.canManage ? "pipeline" : "jobs");
  const [jobFilter, setJobFilter] = useState("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useNotice();

  const jobById = useMemo(() => new Map(state.jobs.map((j) => [j.id, j])), [state.jobs]);
  const memberName = (id: string | null) => (id ? (state.members.find((m) => m.id === id)?.name[locale] ?? "—") : null);
  const deptName = (id: string | null) => (id ? (state.departments.find((d) => d.id === id)?.name[locale] ?? "") : "");
  const timeZone = useTimeZone();
  const fmtDate = useMemo(() => new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone }), [locale, timeZone]);

  const { run: runStep, runLocal: run, pending, demo } = useActionRunner({ companyId, notify: setNotice, errorText: tErr });

  const patchCandidate = (id: string, change: Partial<Candidate>) => setState((s) => ({ ...s, candidates: s.candidates.map((c) => (c.id === id ? { ...c, ...change } : c)) }));

  const actions = {
    saveJob(job: Job | null, input: JobInput, after: () => void) {
      run(
        () => {
          if (input.salaryMin != null && input.salaryMax != null && input.salaryMax < input.salaryMin) return "invalid";
          if (job) setState((s) => ({ ...s, jobs: s.jobs.map((j) => (j.id === job.id ? { ...j, ...input } as Job : j)) }));
          else
            setState((s) => ({
              ...s,
              jobs: [
                { id: `demo-job-${Date.now()}`, departmentId: null, employmentType: "fullTime", workMode: "office", openings: 1, status: "open", description: null, requirements: null, salaryMin: null, salaryMax: null, hiringManagerId: null, createdAt: new Date().toISOString(), ...input } as Job,
                ...s.jobs,
              ],
            }));
          return null;
        },
        () => (job ? updateJob({ jobId: job.id, ...input }) : createJob({ companyId: companyId!, ...input })),
        t(job ? "notices.jobSaved" : "notices.jobAdded"),
        after,
      );
    },
    setJobStatus(job: Job, status: JobStatus) {
      run(
        () => {
          setState((s) => ({ ...s, jobs: s.jobs.map((j) => (j.id === job.id ? { ...j, status } : j)) }));
          return null;
        },
        () => updateJob({ jobId: job.id, status }),
        t(`notices.job_${status}`),
      );
    },
    removeJob(job: Job) {
      if (!window.confirm(t("jobs.deleteConfirm", { title: job.title }))) return;
      run(
        () => {
          setState((s) => ({ ...s, jobs: s.jobs.filter((j) => j.id !== job.id), candidates: s.candidates.filter((c) => c.jobId !== job.id) }));
          return null;
        },
        () => deleteJob({ jobId: job.id }),
        t("notices.jobDeleted"),
      );
    },
    add(input: NewCandidate, after: () => void) {
      run(
        () => {
          const referral = !state.canManage;
          const candidate: Candidate = {
            id: `demo-cand-${Date.now()}`,
            jobId: input.jobId,
            name: input.name.trim(),
            email: input.email.trim() || null,
            phone: input.phone.trim() || null,
            source: referral ? "referral" : input.source,
            stage: "applied",
            rating: null,
            notes: input.notes.trim() || null,
            cvUrl: input.cvUrl.trim() || null,
            referredById: referral || input.source === "referral" ? state.meId : null,
            interviewAt: null,
            rejectedReason: null,
            hiredMemberId: null,
            stageChangedAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
          };
          setState((s) => ({ ...s, candidates: [...s.candidates, candidate] }));
          return null;
        },
        () => addCandidate({ companyId: companyId!, ...input, email: input.email || null, cvUrl: input.cvUrl || null }),
        t(state.canManage ? "notices.added" : "notices.referred", { name: input.name.trim() }),
        after,
      );
    },
    update(c: Candidate, change: { rating?: number | null; notes?: string | null }) {
      run(
        () => {
          patchCandidate(c.id, change);
          return null;
        },
        () => updateCandidate({ candidateId: c.id, ...change }),
        t("notices.saved"),
      );
    },
    move(c: Candidate, stage: Stage, reason?: string, after?: () => void) {
      run(
        () => {
          if (!canMove(c.stage, stage)) return "invalid";
          patchCandidate(c.id, { stage, stageChangedAt: new Date().toISOString(), rejectedReason: stage === "rejected" ? reason?.trim() || null : null });
          return null;
        },
        () => moveCandidate({ candidateId: c.id, stage, reason: reason ?? null }),
        t(`notices.moved_${stage}`, { name: c.name }),
        after,
      );
    },
    interview(c: Candidate, startsAt: string, durationMinutes: number, location: string, after: () => void) {
      const job = jobById.get(c.jobId);
      run(
        () => {
          patchCandidate(c.id, { interviewAt: startsAt, ...((c.stage === "applied" || c.stage === "screening") && { stage: "interview" as Stage, stageChangedAt: new Date().toISOString() }) });
          return null;
        },
        () => scheduleInterview({ candidateId: c.id, startsAt, durationMinutes, location: location || null, attendeeIds: job?.hiringManagerId ? [job.hiringManagerId] : [] }),
        t("notices.interview", { name: c.name }),
        after,
      );
    },
    hire(c: Candidate, invite: boolean) {
      void runStep<{ emailed: boolean | null }>({
        check: () => (invite && !c.email ? "invalid" : null),
        save: () => hireCandidate({ candidateId: c.id, invite, locale }),
        demo: () => ({ emailed: invite ? true : null }),
        apply: () => patchCandidate(c.id, { stage: "hired", stageChangedAt: new Date().toISOString() }),
        success: ({ emailed }) => t(emailed === null ? "notices.hired" : emailed ? "notices.hiredInvited" : "notices.hiredNotEmailed", { name: c.name }),
      });
    },
    remove(c: Candidate) {
      if (!window.confirm(t("candidate.deleteConfirm", { name: c.name }))) return;
      run(
        () => {
          setState((s) => ({ ...s, candidates: s.candidates.filter((x) => x.id !== c.id) }));
          return null;
        },
        () => deleteCandidate({ candidateId: c.id }),
        t("notices.deleted"),
        () => setOpenId(null),
      );
    },
  };

  // ---------- Stats ----------
  const weekAhead = Date.parse(state.now) + 7 * 86_400_000;
  const stats: { key: string; icon: LucideIcon; value: number }[] = [
    { key: "openJobs", icon: BriefcaseBusiness, value: state.jobs.filter((j) => j.status === "open").length },
    { key: "active", icon: Users, value: state.candidates.filter((c) => ACTIVE_STAGES.includes(c.stage)).length },
    { key: "interviews", icon: CalendarClock, value: state.candidates.filter((c) => c.interviewAt && Date.parse(c.interviewAt) >= Date.parse(state.now) && Date.parse(c.interviewAt) <= weekAhead).length },
    { key: "hired", icon: UserCheck, value: state.candidates.filter((c) => c.stage === "hired" && daysSince(c.stageChangedAt, state.now) <= 90).length },
  ];

  const tabs: { key: Tab; show: boolean }[] = [
    { key: "pipeline", show: state.canManage },
    { key: "jobs", show: true },
    { key: "referrals", show: !state.canManage },
  ];
  const open = state.candidates.find((c) => c.id === openId) ?? null;
  const shared = { state, pending, actions, jobById, memberName, deptName, fmtDate };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-6 p-4 sm:p-8">
        <header>
          <Link href={`/c/${companySlug}/hr`} className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
            <ArrowRight className="size-4 ltr:rotate-180" aria-hidden />
            {t("back")}
          </Link>
          <h2 className="text-2xl font-extrabold sm:text-3xl">{t("title")}</h2>
          <p className="mt-1 text-on-surface-variant">{t(state.canManage ? "subtitle" : "subtitleMember")}</p>
        </header>

        {demo && <p className="rounded-lg bg-surface-container-low px-5 py-3 text-sm text-on-surface-variant">{t("demoNotice")}</p>}

        {state.canManage && (
          <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {stats.map(({ key, icon: Icon, value }) => (
              <li key={key} className="flex items-center gap-4 rounded-xl bg-surface-container-lowest p-5 shadow-ambient">
                <span className="grid size-11 place-items-center rounded-lg bg-primary-fixed text-primary">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div>
                  <p className="text-2xl font-black">{num(value)}</p>
                  <p className="text-xs text-on-surface-variant">{t(`stats.${key}`)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div role="tablist" aria-label={t("title")} className="flex flex-wrap gap-2">
          {tabs
            .filter((x) => x.show)
            .map(({ key }) => (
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
                {t(`tabs.${key}`)}
              </button>
            ))}
        </div>

        {tab === "pipeline" && state.canManage && <Pipeline {...shared} jobFilter={jobFilter} setJobFilter={setJobFilter} onOpen={setOpenId} />}
        {tab === "jobs" && (
          <Jobs
            {...shared}
            onShowCandidates={(jobId) => {
              setJobFilter(jobId);
              setTab("pipeline");
            }}
          />
        )}
        {tab === "referrals" && <Referrals {...shared} />}
      </div>

      {open && <CandidatePanel {...shared} candidate={open} onClose={() => setOpenId(null)} />}

      <Notice message={notice} />
    </div>
  );
}
