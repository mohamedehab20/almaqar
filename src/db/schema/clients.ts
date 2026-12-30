/** Clients and briefs. */
import { sql } from "drizzle-orm";
import { type AnyPgColumn, check, date, integer, jsonb, numeric, pgTable, primaryKey, text, uniqueIndex, uuid, index } from "drizzle-orm/pg-core";
import type { Localized } from "../../lib/localized";
import { companyId, createdAt, id } from "./columns";
import { departments, members } from "./company";
import { accountStatus, briefStatus, campaignStage, clientKind, clientStatus, ideaStage, socialPlatform } from "./enums";
import { tasks, workflowRuns } from "./operations";
import { candidates } from "./recruitment";

export const clients = pgTable("clients", {
  id: id(),
  companyId: companyId(),
  name: jsonb("name").$type<Localized>().notNull(),
  industry: jsonb("industry").$type<Localized>(),
  managerId: uuid("manager_id").references(() => members.id, { onDelete: "set null" }),
  monthlyBudget: numeric("monthly_budget", { mode: "number" }).notNull().default(0),
  status: clientStatus("status").notNull().default("onboarding"),
  /** Code a client's contact uses on the visitor login page */
  inviteCode: text("invite_code").unique(),
  /** Signed contract (PDF) in the attachments bucket: "<company_id>/contracts/…" */
  contractPath: text("contract_path"),
  /** Package in the contract: deliverables per month, and revisions allowed per deliverable */
  packageDeliverables: integer("package_deliverables"),
  packageRevisionsPerPost: integer("package_revisions_per_post"),
  kind: clientKind("kind").notNull().default("client"),
  /** Who the client belongs to: an HQ room (marketing, sales, …) or a company department; neither for a visitor */
  room: text("room"),
  departmentId: uuid("department_id").references(() => departments.id, { onDelete: "set null" }),
  contactName: text("contact_name"),
  contactPhone: text("contact_phone"),
  contactEmail: text("contact_email"),
  notes: text("notes"),
  /** operation: the operation this person follows (Operations room) */
  runId: uuid("run_id").references((): AnyPgColumn => workflowRuns.id, { onDelete: "set null" }),
  /** candidate: their application (Recruitment) */
  candidateId: uuid("candidate_id").references((): AnyPgColumn => candidates.id, { onDelete: "set null" }),
  /** What the client sees in their portal (set by the company): briefs, invoices, meetings, files, operation, application */
  portalAccess: text("portal_access").array().notNull().default(sql`'{briefs,invoices,meetings,files}'::text[]`),
  createdAt: createdAt(),
}, (t) => [
  index("clients_company_id_idx").on(t.companyId),
  index("clients_manager_id_idx").on(t.managerId),
  index("clients_department_id_idx").on(t.departmentId),
  check("clients_one_owner", sql`${t.room} is null or ${t.departmentId} is null`),
]);



/** Auth users who sign in to a client's portal */
export const clientUsers = pgTable(
  "client_users",
  {
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.clientId, t.userId] })],
);



export const briefs = pgTable("briefs", {
  id: id(),
  companyId: companyId(),
  clientId: uuid("client_id")
    .notNull()
    .references(() => clients.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  objective: jsonb("objective").$type<Localized>().notNull(),
  audience: jsonb("audience").$type<Localized>().notNull(),
  details: jsonb("details").$type<Localized>().notNull(),
  budget: numeric("budget", { mode: "number" }).notNull().default(0),
  deadline: date("deadline"),
  receivedOn: date("received_on").notNull().defaultNow(),
  /** Path in Supabase Storage */
  attachmentPath: text("attachment_path"),
  status: briefStatus("status").notNull().default("new"),
  clientReply: text("client_reply"),
  createdAt: createdAt(),
}, (t) => [index("briefs_company_id_idx").on(t.companyId), index("briefs_client_id_idx").on(t.clientId)]);



/** A test version in the lab (Version in src/modules/marketing/mock.ts) */
/** A client's account on a social / ads platform (Marketing → sections → accounts) */
export const socialAccounts = pgTable(
  "social_accounts",
  {
    id: id(),
    companyId: companyId(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    platform: socialPlatform("platform").notNull(),
    handle: text("handle").notNull(),
    followers: integer("followers").notNull().default(0),
    status: accountStatus("status").notNull().default("connected"),
    /** Human text such as "2 hours ago", until a platform integration provides real timestamps */
    lastPost: jsonb("last_post").$type<Localized>(),
    createdAt: createdAt(),
  },
  (t) => [
    index("social_accounts_company_id_idx").on(t.companyId),
    uniqueIndex("social_accounts_client_platform_handle_idx").on(t.clientId, t.platform, t.handle),
  ],
);



/** Per-platform results of a campaign; channel stats are computed from these. */
export type ChannelMetrics = { reach: number; results: number; conversions: number; spend: number };



/** A client's campaign (Marketing → sections → campaigns); budgets and channel stats are derived from campaigns. */
export const campaigns = pgTable(
  "campaigns",
  {
    id: id(),
    companyId: companyId(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    /** The brief it answers, if any */
    briefId: uuid("brief_id").references(() => briefs.id, { onDelete: "set null" }),
    name: jsonb("name").$type<Localized>().notNull(),
    channels: socialPlatform("channels").array().notNull().default([]),
    stage: campaignStage("stage").notNull().default("planning"),
    /** 0–1 */
    progress: numeric("progress", { mode: "number" }).notNull().default(0),
    startDate: date("start_date"),
    endDate: date("end_date"),
    spent: numeric("spent", { mode: "number" }).notNull().default(0),
    metrics: jsonb("metrics").$type<Partial<Record<(typeof socialPlatform.enumValues)[number], ChannelMetrics>>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [
    index("campaigns_company_id_idx").on(t.companyId),
    index("campaigns_client_id_idx").on(t.clientId),
    index("campaigns_brief_id_idx").on(t.briefId),
    check("campaigns_progress_range", sql`${t.progress} >= 0 and ${t.progress} <= 1`),
  ],
);



export type IdeaVersion = {
  id: string;
  label: string;
  description: Localized;
  duration: string;
  views: number;
  completion: number;
  engagement: number;
};


export type IdeaRatings = Record<"hook" | "clarity" | "fit" | "effort", number>;


/** One file or link sent to the client for approval. `path`: a file in storage (folder "ideas"); `url`: a link instead. */
export type SentFile = { id: string; name: string; duration: string; aspect: string; sizeMb: number; version: string; path?: string; url?: string };

export type IdeaDelivery = {
  status: "awaiting" | "approved" | "changes";
  sentOn: string;
  /** What the client answered when asking for changes */
  feedback?: Localized;
  /** Rounds of changes so far */
  rounds?: number;
  /** "client": the current answer came from the client's own portal, not recorded by the team */
  answeredBy?: "client";
  files?: SentFile[];
};



/** Marketing room: idea bank → test lab → delivery to the client */
export const marketingIdeas = pgTable("marketing_ideas", {
  id: id(),
  companyId: companyId(),
  stage: ideaStage("stage").notNull().default("bank"),
  title: jsonb("title").$type<Localized>().notNull(),
  clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
  /** The brief this idea came from, if any */
  briefId: uuid("brief_id").references(() => briefs.id, { onDelete: "set null" }),
  ownerId: uuid("owner_id").references(() => members.id, { onDelete: "set null" }),
  format: jsonb("format").$type<Localized>(),
  hook: jsonb("hook").$type<Localized>(),
  message: jsonb("message").$type<Localized>(),
  versions: jsonb("versions").$type<IdeaVersion[]>().notNull().default([]),
  ratings: jsonb("ratings").$type<IdeaRatings>(),
  delivery: jsonb("delivery").$type<IdeaDelivery>(),
  /** Production task of this content: a change request from the client counts as a revision on it */
  taskId: uuid("task_id").references((): AnyPgColumn => tasks.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("marketing_ideas_company_id_idx").on(t.companyId), index("marketing_ideas_client_id_idx").on(t.clientId), index("marketing_ideas_brief_id_idx").on(t.briefId), index("marketing_ideas_owner_id_idx").on(t.ownerId), index("marketing_ideas_task_id_idx").on(t.taskId)]);
