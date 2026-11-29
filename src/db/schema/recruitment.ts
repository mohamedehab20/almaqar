/** Recruitment. */
import { sql } from "drizzle-orm";
import { check, integer, numeric, pgTable, text, timestamp, uuid, index } from "drizzle-orm/pg-core";
import { companyId, createdAt, id } from "./columns";
import { departments, members } from "./company";
import { candidateSource, candidateStage, employmentType, jobStatus, workMode } from "./enums";
import { meetings } from "./profitability";

export const jobOpenings = pgTable(
  "job_openings",
  {
    id: id(),
    companyId: companyId(),
    title: text("title").notNull(),
    departmentId: uuid("department_id").references(() => departments.id, { onDelete: "set null" }),
    employmentType: employmentType("employment_type").notNull().default("fullTime"),
    workMode: workMode("work_mode").notNull().default("office"),
    openings: integer("openings").notNull().default(1),
    status: jobStatus("status").notNull().default("open"),
    description: text("description"),
    requirements: text("requirements"),
    salaryMin: numeric("salary_min", { mode: "number" }),
    salaryMax: numeric("salary_max", { mode: "number" }),
    hiringManagerId: uuid("hiring_manager_id").references(() => members.id, { onDelete: "set null" }),
    createdById: uuid("created_by_id").references(() => members.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("job_openings_company_id_idx").on(t.companyId),
    index("job_openings_department_id_idx").on(t.departmentId),
    index("job_openings_hiring_manager_id_idx").on(t.hiringManagerId),
    index("job_openings_created_by_id_idx").on(t.createdById),
    check("job_openings_openings_positive", sql`${t.openings} > 0`),
    check("job_openings_salary_order", sql`${t.salaryMin} is null or ${t.salaryMax} is null or ${t.salaryMax} >= ${t.salaryMin}`),
  ],
);



/** A person applying for a job. Referrals by employees carry referred_by_id. */
export const candidates = pgTable(
  "candidates",
  {
    id: id(),
    companyId: companyId(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobOpenings.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email"),
    phone: text("phone"),
    source: candidateSource("source").notNull().default("other"),
    stage: candidateStage("stage").notNull().default("applied"),
    rating: integer("rating"),
    notes: text("notes"),
    cvUrl: text("cv_url"),
    referredById: uuid("referred_by_id").references(() => members.id, { onDelete: "set null" }),
    interviewAt: timestamp("interview_at", { withTimezone: true }),
    /** The interview in the company schedule (meetings, kind = interview) */
    interviewItemId: uuid("interview_item_id").references(() => meetings.id, { onDelete: "set null" }),
    rejectedReason: text("rejected_reason"),
    hiredMemberId: uuid("hired_member_id").references(() => members.id, { onDelete: "set null" }),
    stageChangedAt: timestamp("stage_changed_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [
    index("candidates_company_stage_idx").on(t.companyId, t.stage),
    index("candidates_job_id_idx").on(t.jobId),
    index("candidates_referred_by_id_idx").on(t.referredById),
    index("candidates_interview_item_id_idx").on(t.interviewItemId),
    index("candidates_hired_member_id_idx").on(t.hiredMemberId),
    check("candidates_rating_range", sql`${t.rating} is null or ${t.rating} between 1 and 5`),
  ],
);
