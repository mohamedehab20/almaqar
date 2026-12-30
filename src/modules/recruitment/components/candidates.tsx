"use client";

/** The candidates pipeline, a candidate's card, form and panel, and booking an interview. Part of recruitment-view.tsx. */

import { ArrowLeft, ArrowRight, CalendarClock, Check, FileText, Mail, MapPin, Phone, Star, Trash2, UserCheck, UserPlus, UserX, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Dialog } from "@/components/ui/dialog";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { ACTIVE_STAGES, daysSince, SOURCES, STAGES, stageCounts, type Candidate, type Job } from "@/modules/recruitment/pipeline";
import type { RecruitmentData } from "@/modules/recruitment/service";
import { stageStyle, NewCandidate, Shared } from "./recruitment-shared";
import { areaClass, EMAIL_PATTERN, fieldClass } from "@/components/ui/input";
import { useTimeZone } from "@/lib/time-zone";
import { localParts, zonedToUtc } from "@/modules/hours/calc";

export function Stars({ value, onChange, size = "size-4" }: { value: number | null; onChange?: (v: number | null) => void; size?: string }) {
  const t = useTranslations("recruitment");
  return (
    <span className="inline-flex gap-0.5" aria-label={t("candidate.rating", { value: value ?? 0 })}>
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = value !== null && n <= value;
        const star = <Star className={cn(size, filled ? "fill-[#f59e0b] text-[#f59e0b]" : "text-outline-variant")} aria-hidden />;
        return onChange ? (
          <button key={n} type="button" onClick={() => onChange(value === n ? null : n)} aria-label={t("candidate.rate", { value: n })}>
            {star}
          </button>
        ) : (
          <span key={n}>{star}</span>
        );
      })}
    </span>
  );
}

// ---------- Pipeline ----------

export function Pipeline({
  state,
  pending,
  actions,
  jobById,
  fmtDate,
  jobFilter,
  setJobFilter,
  onOpen,
}: Shared & { jobFilter: string; setJobFilter: (id: string) => void; onOpen: (id: string) => void }) {
  const t = useTranslations("recruitment");
  const [adding, setAdding] = useState(false);
  const [ended, setEnded] = useState<"hired" | "rejected" | null>(null);
  const list = state.candidates.filter((c) => jobFilter === "all" || c.jobId === jobFilter);
  const counts = stageCounts(list);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-64">
          <Select value={jobFilter} onChange={(e) => setJobFilter(e.target.value)} aria-label={t("pipeline.job")} className="h-10">
            <option value="all">{t("pipeline.allJobs")}</option>
            {state.jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title}
              </option>
            ))}
          </Select>
        </div>
        {!adding && (
          <Button onClick={() => setAdding(true)} disabled={!state.jobs.length}>
            <UserPlus className="size-4" aria-hidden />
            {t("pipeline.add")}
          </Button>
        )}
        <div className="ms-auto flex gap-2">
          {(["hired", "rejected"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={ended === s}
              onClick={() => setEnded(ended === s ? null : s)}
              className={cn("flex h-9 items-center gap-2 rounded-full px-4 text-sm font-semibold", ended === s ? stageStyle[s] : "bg-surface-container-low hover:bg-surface-container")}
            >
              {s === "hired" ? <UserCheck className="size-4" aria-hidden /> : <UserX className="size-4" aria-hidden />}
              {t(`stages.${s}`)} ({counts[s]})
            </button>
          ))}
        </div>
      </div>

      {adding && <CandidateForm state={state} pending={pending} defaultJob={jobFilter === "all" ? undefined : jobFilter} onClose={() => setAdding(false)} onSubmit={(input) => actions.add(input, () => setAdding(false))} />}

      {ended ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.filter((c) => c.stage === ended).map((c) => (
            <CandidateCard key={c.id} c={c} job={jobById.get(c.jobId)} now={state.now} fmtDate={fmtDate} onOpen={() => onOpen(c.id)} />
          ))}
          {!counts[ended] && <p className="text-sm text-on-surface-variant">{t("pipeline.none")}</p>}
        </ul>
      ) : (
        <div className="grid gap-4 overflow-x-auto pb-2 md:grid-cols-2 xl:grid-cols-4">
          {ACTIVE_STAGES.map((stage) => (
            <section key={stage} className="flex min-w-64 flex-col gap-3 rounded-xl bg-surface-container-low p-3">
              <h3 className="flex items-center justify-between px-1 text-sm font-bold">
                <span className="flex items-center gap-2">
                  <span className={cn("rounded-full px-2.5 py-0.5 text-xs", stageStyle[stage])}>{t(`stages.${stage}`)}</span>
                </span>
                <span className="text-on-surface-variant">{counts[stage]}</span>
              </h3>
              <ul className="flex flex-col gap-2">
                {list
                  .filter((c) => c.stage === stage)
                  .sort((a, b) => a.stageChangedAt.localeCompare(b.stageChangedAt))
                  .map((c) => (
                    <CandidateCard key={c.id} c={c} job={jobById.get(c.jobId)} now={state.now} fmtDate={fmtDate} onOpen={() => onOpen(c.id)} />
                  ))}
                {!counts[stage] && <li className="rounded-lg border border-dashed border-outline-variant/60 px-3 py-6 text-center text-xs text-muted">{t("pipeline.empty")}</li>}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export function CandidateCard({ c, job, now, fmtDate, onOpen }: { c: Candidate; job?: Job; now: string; fmtDate: Intl.DateTimeFormat; onOpen: () => void }) {
  const t = useTranslations("recruitment");
  const days = daysSince(c.stageChangedAt, now);
  const upcoming = c.interviewAt && Date.parse(c.interviewAt) >= Date.parse(now);
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full flex-col gap-1.5 rounded-lg bg-surface-container-lowest p-3 text-start shadow-ambient transition hover:-translate-y-0.5 hover:shadow-ambient-lg">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate font-bold">{c.name}</span>
          {c.rating !== null && <Stars value={c.rating} size="size-3" />}
        </span>
        <span className="truncate text-xs text-on-surface-variant">{job?.title}</span>
        <span className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="rounded-full bg-surface-container px-2 py-0.5 font-semibold text-on-surface-variant">{t(`sources.${c.source}`)}</span>
          <span className={cn("text-muted", days >= 7 && ACTIVE_STAGES.includes(c.stage) && "font-semibold text-danger")}>{t("pipeline.days", { count: days })}</span>
        </span>
        {upcoming && (
          <span className="flex items-center gap-1 text-[11px] font-semibold text-tertiary">
            <CalendarClock className="size-3.5" aria-hidden />
            {fmtDate.format(new Date(c.interviewAt!))}
          </span>
        )}
      </button>
    </li>
  );
}

export function CandidateForm({
  state,
  pending,
  defaultJob,
  referral = false,
  onSubmit,
  onClose,
}: {
  state: RecruitmentData;
  pending: boolean;
  defaultJob?: string;
  referral?: boolean;
  onSubmit: (input: NewCandidate) => void;
  onClose: () => void;
}) {
  const t = useTranslations("recruitment");
  const jobs = referral ? state.jobs.filter((j) => j.status === "open") : state.jobs;
  const [draft, setDraft] = useState<NewCandidate>({ jobId: defaultJob ?? jobs[0]?.id ?? "", name: "", email: "", phone: "", source: referral ? "referral" : "linkedin", cvUrl: "", notes: "" });
  const set = (k: keyof NewCandidate) => (e: { target: { value: string } }) => setDraft({ ...draft, [k]: e.target.value });

  return (
    <form
      className="grid gap-4 rounded-xl bg-surface-container-lowest p-5 shadow-ambient sm:grid-cols-2 lg:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!draft.name.trim() || !draft.jobId) return;
        onSubmit(draft);
      }}
    >
      <h3 className="text-lg font-bold sm:col-span-2 lg:col-span-3">{t(referral ? "referrals.formTitle" : "pipeline.formTitle")}</h3>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("candidate.job")}
        <Select value={draft.jobId} onChange={set("jobId")} required className="h-10 bg-surface-container-low">
          {jobs.map((j) => (
            <option key={j.id} value={j.id}>
              {j.title}
            </option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("candidate.name")}
        <input required maxLength={120} value={draft.name} onChange={set("name")} className={fieldClass} />
      </label>
      {!referral && (
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {t("candidate.source")}
          <Select value={draft.source} onChange={set("source")} className="h-10 bg-surface-container-low">
            {SOURCES.map((s) => (
              <option key={s} value={s}>
                {t(`sources.${s}`)}
              </option>
            ))}
          </Select>
        </label>
      )}
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("candidate.email")}
        <input type="email" pattern={EMAIL_PATTERN} title={t("candidate.emailHint")} dir="ltr" maxLength={200} value={draft.email} onChange={set("email")} className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("candidate.phone")}
        <input type="tel" dir="ltr" maxLength={40} value={draft.phone} onChange={set("phone")} className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("candidate.cv")}
        <input type="url" dir="ltr" maxLength={1000} placeholder="https://" value={draft.cvUrl} onChange={set("cvUrl")} className={fieldClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold sm:col-span-2 lg:col-span-3">
        {t(referral ? "referrals.why" : "candidate.notes")}
        <textarea rows={2} maxLength={4000} value={draft.notes} onChange={set("notes")} className={areaClass} />
      </label>
      <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
        <Button type="submit" disabled={pending || !draft.name.trim() || !draft.jobId}>
          <Check className="size-4" aria-hidden />
          {t(referral ? "referrals.submit" : "pipeline.save")}
        </Button>
        <Button variant="tertiary" onClick={onClose}>
          {t("close")}
        </Button>
      </div>
    </form>
  );
}

// ---------- One candidate ----------

export function CandidatePanel({ state, pending, actions, jobById, memberName, fmtDate, candidate: c, onClose }: Shared & { candidate: Candidate; onClose: () => void }) {
  const t = useTranslations("recruitment");
  const job = jobById.get(c.jobId);
  const [notes, setNotes] = useState(c.notes ?? "");
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [booking, setBooking] = useState(false);
  const canInvite = state.canInviteTo.includes(job?.departmentId ?? null);
  const [wantInvite, setInvite] = useState(true);
  const invite = wantInvite && canInvite && Boolean(c.email);
  const index = STAGES.indexOf(c.stage);
  const next = ACTIVE_STAGES.includes(c.stage) && c.stage !== "offer" ? STAGES[index + 1] : null;
  const prev = ACTIVE_STAGES.includes(c.stage) && c.stage !== "applied" ? STAGES[index - 1] : null;
  const ended = c.stage === "hired" || c.stage === "rejected";

  return (
    <Dialog onClose={onClose} label={c.name} side="end" className="max-w-lg gap-5 overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-2xl font-extrabold">{c.name}</h3>
            <p className="text-sm text-on-surface-variant">{job?.title}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold", stageStyle[c.stage])}>{t(`stages.${c.stage}`)}</span>
              <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-xs font-semibold text-on-surface-variant">{t(`sources.${c.source}`)}</span>
              {c.referredById && <span className="text-xs text-on-surface-variant">{t("candidate.referredBy", { name: memberName(c.referredById) ?? "—" })}</span>}
            </div>
          </div>
          <Button variant="icon" size="icon" onClick={onClose} aria-label={t("close")}>
            <X className="size-5" aria-hidden />
          </Button>
        </div>

        <ul className="flex flex-col gap-2 rounded-lg bg-surface-container-low p-4 text-sm">
          {c.email && (
            <li className="flex items-center gap-2">
              <Mail className="size-4 text-primary" aria-hidden />
              <a href={`mailto:${c.email}`} dir="ltr" className="hover:underline">
                {c.email}
              </a>
            </li>
          )}
          {c.phone && (
            <li className="flex items-center gap-2">
              <Phone className="size-4 text-primary" aria-hidden />
              <a href={`tel:${c.phone.replace(/\s/g, "")}`} dir="ltr" className="hover:underline">
                {c.phone}
              </a>
            </li>
          )}
          {c.cvUrl && (
            <li className="flex items-center gap-2">
              <FileText className="size-4 text-primary" aria-hidden />
              <a href={c.cvUrl} target="_blank" rel="noreferrer" className="font-semibold text-primary hover:underline">
                {t("candidate.openCv")}
              </a>
            </li>
          )}
          {c.interviewAt && (
            <li className="flex items-center gap-2">
              <CalendarClock className="size-4 text-tertiary" aria-hidden />
              {t("candidate.interviewOn", { date: fmtDate.format(new Date(c.interviewAt)) })}
            </li>
          )}
          {c.rejectedReason && <li className="text-danger">{t("candidate.rejectedBecause", { reason: c.rejectedReason })}</li>}
          <li className="text-xs text-on-surface-variant">{t("candidate.inStage", { count: daysSince(c.stageChangedAt, state.now) })}</li>
        </ul>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">{t("candidate.ratingLabel")}</span>
          <Stars value={c.rating} size="size-6" onChange={(rating) => actions.update(c, { rating })} />
        </div>

        <label className="flex flex-col gap-2 text-sm font-semibold">
          {t("candidate.notes")}
          <textarea rows={4} maxLength={4000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("candidate.notesHint")} className={areaClass} />
          {notes !== (c.notes ?? "") && (
            <Button size="sm" variant="secondary" className="w-fit" disabled={pending} onClick={() => actions.update(c, { notes: notes.trim() || null })}>
              {t("candidate.saveNotes")}
            </Button>
          )}
        </label>

        {/* Stage */}
        <section className="flex flex-col gap-3 rounded-lg bg-surface-container-lowest p-4 shadow-ambient">
          <h4 className="font-bold">{t("candidate.stageTitle")}</h4>
          {ended ? (
            c.stage === "rejected" && (
              <Button variant="secondary" disabled={pending} onClick={() => actions.move(c, "applied")} className="w-fit">
                {t("candidate.reopen")}
              </Button>
            )
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {next && (
                  <Button size="sm" disabled={pending} onClick={() => actions.move(c, next)}>
                    {t("candidate.moveTo", { stage: t(`stages.${next}`) })}
                    <ArrowLeft className="size-4 ltr:rotate-180" aria-hidden />
                  </Button>
                )}
                {prev && (
                  <Button size="sm" variant="secondary" disabled={pending} onClick={() => actions.move(c, prev)}>
                    <ArrowRight className="size-4 ltr:rotate-180" aria-hidden />
                    {t("candidate.backTo", { stage: t(`stages.${prev}`) })}
                  </Button>
                )}
                {!booking && (
                  <Button size="sm" variant="secondary" disabled={pending} onClick={() => setBooking(true)}>
                    <CalendarClock className="size-4" aria-hidden />
                    {t(c.interviewAt ? "candidate.moveInterview" : "candidate.bookInterview")}
                  </Button>
                )}
                {!rejecting && (
                  <Button size="sm" variant="secondary" disabled={pending} onClick={() => setRejecting(true)} className="text-danger">
                    <UserX className="size-4" aria-hidden />
                    {t("candidate.reject")}
                  </Button>
                )}
              </div>
              {booking && <InterviewForm pending={pending} hiringManager={memberName(job?.hiringManagerId ?? null)} onClose={() => setBooking(false)} onSubmit={(at, minutes, place) => actions.interview(c, at, minutes, place, () => setBooking(false))} />}
              {rejecting && (
                <form
                  className="flex flex-col gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    actions.move(c, "rejected", reason, () => setRejecting(false));
                  }}
                >
                  <input autoFocus maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("candidate.rejectReason")} className={fieldClass} />
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={pending} className="bg-danger bg-none text-white">
                      {t("candidate.confirmReject")}
                    </Button>
                    <Button size="sm" variant="tertiary" onClick={() => setRejecting(false)}>
                      {t("close")}
                    </Button>
                  </div>
                </form>
              )}
              {c.stage === "offer" && (
                <div className="flex flex-col gap-2 rounded-md bg-success-container/50 p-3">
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" checked={invite} disabled={!c.email || !canInvite} onChange={(e) => setInvite(e.target.checked)} className="mt-1" />
                    <span>{t(!canInvite ? "candidate.inviteNotAllowed" : c.email ? "candidate.inviteToTeam" : "candidate.inviteNeedsEmail")}</span>
                  </label>
                  <Button size="sm" disabled={pending} onClick={() => actions.hire(c, invite)} className="w-fit">
                    <UserCheck className="size-4" aria-hidden />
                    {t("candidate.hire")}
                  </Button>
                </div>
              )}
            </>
          )}
        </section>

        <Button variant="tertiary" disabled={pending} onClick={() => actions.remove(c)} className="w-fit text-danger">
          <Trash2 className="size-4" aria-hidden />
          {t("candidate.delete")}
        </Button>
    </Dialog>
  );
}

export function InterviewForm({ pending, hiringManager, onSubmit, onClose }: { pending: boolean; hiringManager: string | null; onSubmit: (at: string, minutes: number, place: string) => void; onClose: () => void }) {
  const t = useTranslations("recruitment");
  const timeZone = useTimeZone();
  // Tomorrow on the company's calendar
  const [date, setDate] = useState(() => localParts(Date.now() + 86_400_000, timeZone).date);
  const [time, setTime] = useState("11:00");
  const [minutes, setMinutes] = useState(45);
  const [place, setPlace] = useState("");
  return (
    <form
      className="grid gap-3 rounded-md bg-tertiary-fixed/40 p-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        // The time typed is the company's time, whatever the device's clock is set to
        onSubmit(zonedToUtc(date, time, timeZone), minutes, place);
      }}
    >
      <label className="flex flex-col gap-1 text-xs font-semibold">
        {t("interview.date")}
        <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={cn(fieldClass, "bg-surface-container-lowest")} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold">
        {t("interview.time")}
        <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} className={cn(fieldClass, "bg-surface-container-lowest")} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold">
        {t("interview.duration")}
        <Select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className="h-10 bg-surface-container-lowest">
          {[20, 30, 45, 60, 90].map((m) => (
            <option key={m} value={m}>
              {t("interview.minutes", { count: m })}
            </option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold">
        {t("interview.place")}
        <span className="relative">
          <MapPin className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input maxLength={300} value={place} onChange={(e) => setPlace(e.target.value)} placeholder={t("interview.placeHint")} className={cn(fieldClass, "bg-surface-container-lowest ps-9")} />
        </span>
      </label>
      <p className="text-xs text-on-surface-variant sm:col-span-2">{hiringManager ? t("interview.withManager", { name: hiringManager }) : t("interview.inSchedule")}</p>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm" disabled={pending}>
          <Check className="size-4" aria-hidden />
          {t("interview.save")}
        </Button>
        <Button size="sm" variant="tertiary" onClick={onClose}>
          {t("close")}
        </Button>
      </div>
    </form>
  );
}
