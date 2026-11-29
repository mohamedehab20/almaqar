/** Operations, automation, sales. */
import { sql } from "drizzle-orm";
import { boolean, check, date, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid, index } from "drizzle-orm/pg-core";
import type { Localized } from "../../lib/localized";
import { clients } from "./clients";
import { companyId, createdAt, id } from "./columns";
import { members } from "./company";
import { StoredFile, orderStatus, orderType, runNature, runStatus, taskPriority, taskStatus } from "./enums";

export type NoteAudience = { type: "company" } | { type: "custom"; departmentIds: string[]; memberIds: string[] };



export const notes = pgTable("notes", {
  id: id(),
  companyId: companyId(),
  authorId: uuid("author_id").references(() => members.id, { onDelete: "set null" }),
  text: text("text").notNull(),
  operationId: text("operation_id"),
  audience: jsonb("audience").$type<NoteAudience>().notNull(),
  pinned: boolean("pinned").notNull().default(false),
  /** Files attached to the note ("<company_id>/notes/…") */
  attachments: jsonb("attachments").$type<StoredFile[]>().notNull().default([]),
  createdAt: createdAt(),
}, (t) => [index("notes_company_id_idx").on(t.companyId), index("notes_author_id_idx").on(t.authorId)]);



/** Team tasks (Operations room → task management) */
export const tasks = pgTable(
  "tasks",
  {
    id: id(),
    companyId: companyId(),
    title: text("title").notNull(),
    assigneeId: uuid("assignee_id").references(() => members.id, { onDelete: "set null" }),
    createdById: uuid("created_by_id").references(() => members.id, { onDelete: "set null" }),
    dueDate: date("due_date"),
    priority: taskPriority("priority").notNull().default("medium"),
    status: taskStatus("status").notNull().default("todo"),
    /** Optional operation the task belongs to (workflow_runs.id) */
    operationId: uuid("operation_id").references(() => workflowRuns.id, { onDelete: "set null" }),
    /** Client work (profitability): the client, the kind of work (TASK_TYPES), the optional timer, and revisions requested */
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    taskType: text("task_type"),
    trackedMinutes: integer("tracked_minutes"),
    revisions: integer("revisions").notNull().default(0),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("tasks_company_id_idx").on(t.companyId),
    index("tasks_assignee_id_idx").on(t.assigneeId),
    index("tasks_created_by_id_idx").on(t.createdById),
    index("tasks_operation_id_idx").on(t.operationId),
    index("tasks_client_id_idx").on(t.clientId),
    check("tasks_tracked_minutes_positive", sql`${t.trackedMinutes} is null or ${t.trackedMinutes} >= 0`),
  ],
);



export type WorkflowStep = { id: string; title: Localized; assigneeId: string };


export type WorkflowAttachment = { id: string; name: string; size: number; type: string; path: string };


export type RunHistoryEntry = {
  action: "started" | "approved" | "rejected" | "changes_requested" | "resubmitted";
  stepIndex: number;
  byId: string;
  at: string;
  note?: string;
};



export const workflows = pgTable("workflows", {
  id: id(),
  companyId: companyId(),
  name: jsonb("name").$type<Localized>().notNull(),
  steps: jsonb("steps").$type<WorkflowStep[]>().notNull().default([]),
  attachments: jsonb("attachments").$type<WorkflowAttachment[]>().notNull().default([]),
  createdAt: createdAt(),
}, (t) => [index("workflows_company_id_idx").on(t.companyId)]);



/** An operation in the Operations room: one run of an approval workflow (or a standalone task). */
export const workflowRuns = pgTable("workflow_runs", {
  id: id(),
  companyId: companyId(),
  /** OP-####, assigned by the database */
  code: text("code").notNull(),
  workflowId: uuid("workflow_id").references(() => workflows.id, { onDelete: "set null" }),
  /** OpsCategory in src/modules/operations/mock.ts */
  category: text("category").notNull().default("operations"),
  nature: runNature("nature").notNull().default("human"),
  ownerId: uuid("owner_id").references(() => members.id, { onDelete: "set null" }),
  subject: jsonb("subject").$type<Localized>().notNull(),
  currentStep: integer("current_step").notNull().default(0),
  status: runStatus("status").notNull().default("in_progress"),
  history: jsonb("history").$type<RunHistoryEntry[]>().notNull().default([]),
  createdAt: createdAt(),
}, (t) => [index("workflow_runs_company_id_idx").on(t.companyId), index("workflow_runs_workflow_id_idx").on(t.workflowId), index("workflow_runs_owner_id_idx").on(t.ownerId)]);



/**
 * Automated flow: trigger → optional condition → action (Automation room → automated flows).
 * The texts describe the flow for people; `triggerEvent` is the machine-readable event type the
 * automation engine (future service) listens to, e.g. "order.created".
 */
export const automationFlows = pgTable(
  "automation_flows",
  {
    id: id(),
    companyId: companyId(),
    name: jsonb("name").$type<Localized>().notNull(),
    trigger: jsonb("trigger").$type<Localized>().notNull(),
    condition: jsonb("condition").$type<Localized>(),
    action: jsonb("action").$type<Localized>().notNull(),
    triggerEvent: text("trigger_event"),
    /** Template it was created from (templates live in src/modules/automation/mock.ts) */
    templateId: text("template_id"),
    enabled: boolean("enabled").notNull().default(true),
    runs: integer("runs").notNull().default(0),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("automation_flows_company_id_idx").on(t.companyId)],
);



export const suppliers = pgTable("suppliers", {
  id: id(),
  companyId: companyId(),
  name: jsonb("name").$type<Localized>().notNull(),
  category: jsonb("category").$type<Localized>(),
  createdAt: createdAt(),
}, (t) => [index("suppliers_company_id_idx").on(t.companyId)]);



export type OrderItem = { name: string; qty: number; unitPrice: number };



export const orders = pgTable(
  "orders",
  {
    id: id(),
    companyId: companyId(),
    /** SO-#### / PO-####, assigned on the server */
    number: text("number").notNull(),
    type: orderType("type").notNull(),
    /** Client id for sales, supplier id for purchases */
    partyId: uuid("party_id").notNull(),
    items: jsonb("items").$type<OrderItem[]>().notNull().default([]),
    date: date("date").notNull().defaultNow(),
    deliveryDate: date("delivery_date"),
    status: orderStatus("status").notNull().default("draft"),
    /** Member who created it (scopes orders.approve by department) */
    createdById: uuid("created_by_id").references(() => members.id, { onDelete: "set null" }),
    /** Approval workflow this order goes through when it becomes pending (optional) */
    workflowId: uuid("workflow_id").references(() => workflows.id, { onDelete: "set null" }),
    /** The approval run started for this order; its outcome sets the order status */
    runId: uuid("run_id").references(() => workflowRuns.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("orders_company_number_idx").on(t.companyId, t.number),
    index("orders_workflow_id_idx").on(t.workflowId),
    index("orders_created_by_id_idx").on(t.createdById),
    index("orders_run_id_idx").on(t.runId),
  ],
);
