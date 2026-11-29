/** Styles, types and small helpers shared by the recruitment screen's parts. */

import { type Candidate, type Job, type JobStatus, type Source, type Stage } from "@/modules/recruitment/pipeline";
import type { JobInput, RecruitmentData } from "@/modules/recruitment/service";

export const stageStyle: Record<Stage, string> = {
  applied: "bg-surface-container text-on-surface-variant",
  screening: "bg-primary-fixed text-primary",
  interview: "bg-tertiary-fixed text-tertiary",
  offer: "bg-secondary-container text-on-secondary-container",
  hired: "bg-success-container text-success",
  rejected: "bg-danger-container text-danger",
};

export const statusStyle: Record<JobStatus, string> = {
  open: "bg-success-container text-success",
  paused: "bg-secondary-container text-on-secondary-container",
  closed: "bg-surface-container text-muted",
};

export const inputClass = "h-10 w-full rounded-md bg-surface-container-low px-3 text-sm font-normal outline-none focus:ring-2 focus:ring-primary/40";

export const areaClass = "w-full rounded-md bg-surface-container-low p-3 text-sm font-normal outline-none focus:ring-2 focus:ring-primary/40";

export const num = (n: number) => n.toLocaleString("en-US");

export type NewCandidate = { jobId: string; name: string; email: string; phone: string; source: Source; cvUrl: string; notes: string };

export type Actions = {
  saveJob: (job: Job | null, input: JobInput, after: () => void) => void;
  setJobStatus: (job: Job, status: JobStatus) => void;
  removeJob: (job: Job) => void;
  add: (input: NewCandidate, after: () => void) => void;
  update: (c: Candidate, change: { rating?: number | null; notes?: string | null }) => void;
  move: (c: Candidate, stage: Stage, reason?: string) => void;
  interview: (c: Candidate, startsAt: string, durationMinutes: number, location: string, after: () => void) => void;
  hire: (c: Candidate, invite: boolean) => void;
  remove: (c: Candidate) => void;
};

export type Shared = {
  state: RecruitmentData;
  pending: boolean;
  actions: Actions;
  jobById: Map<string, Job>;
  memberName: (id: string | null) => string | null;
  deptName: (id: string | null) => string;
  fmtDate: Intl.DateTimeFormat;
};
