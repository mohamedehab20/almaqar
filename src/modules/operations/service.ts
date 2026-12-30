import { and, asc, desc, eq, gte, inArray, lt } from "drizzle-orm";
import { clients, departments, meetings, members, notes, tasks, workflowRuns, workflows, workSettings, type NoteAudience, type StoredFile } from "@/db/schema";
import type { Ctx } from "@/server/context";
import { AppError } from "@/server/errors";
import { found, requireMember } from "@/server/membership";
import { departmentOf, requirePermission } from "@/server/permissions";
import { emitEvent } from "@/modules/events/service";
import { localParts, readWorkSettings } from "@/modules/hours/calc";
import { noteConcernsDepartment, type Note } from "./notes";
import type { ScheduleItem, Transport } from "./schedule";
import type { WorkflowRow } from "./model";
import { OPS_CATEGORIES, runToRow, type OpsKpis } from "./rows";
import type { Task, TaskPriority, TaskStatus } from "./tasks";

type NoteRow = typeof notes.$inferSelect;

function toNote(r: NoteRow): Note {
  return {
    id: r.id,
    text: r.text,
    authorId: r.authorId ?? "",
    createdAt: r.createdAt.toISOString(),
    operationId: r.operationId ?? undefined,
    audience: r.audience,
    pinned: r.pinned,
    attachments: r.attachments,
  };
}

/** Pinned first, then newest. With `departmentId`, only notes that concern that department. */
export async function listNotes(ctx: Ctx, companyId: string, departmentId?: string) {
  const rows = await ctx.tx
    .select()
    .from(notes)
    .where(eq(notes.companyId, companyId))
    .orderBy(desc(notes.pinned), desc(notes.createdAt));
  const list = rows.map(toNote);
  if (!departmentId) return list;

  const people = await ctx.tx
    .select({ id: members.id, departmentId: members.departmentId })
    .from(members)
    .where(eq(members.companyId, companyId));
  const departmentOf = (memberId: string) => people.find((p) => p.id === memberId)?.departmentId ?? undefined;
  return list.filter((note) => noteConcernsDepartment(note, departmentId, departmentOf));
}

/** Files are uploaded first with uploadAttachment({ folder: "notes" }) and must sit in this company's notes folder. */
export async function createNote(
  ctx: Ctx,
  input: { companyId: string; text: string; audience: NoteAudience; operationId?: string | null; pinned?: boolean; attachments?: StoredFile[] },
) {
  const me = await requireMember(ctx, input.companyId);
  await requirePermission(ctx, input.companyId, "notes.write");
  if ((input.attachments ?? []).some((f) => !f.path.startsWith(`${input.companyId}/notes/`))) throw new AppError("invalid");
  const [row] = await ctx.tx
    .insert(notes)
    .values({ ...input, authorId: me.id })
    .returning();
  // The UI notifies the audience from this event (realtime on `events` / `notes`).
  await emitEvent(ctx, input.companyId, { type: "note.created", payload: { noteId: row.id, audience: input.audience } });
  return toNote(row);
}

/** Your own notes need notes.write; someone else's need notes.manage for the author's department. */
async function requireNoteAccess(ctx: Ctx, note: NoteRow) {
  const me = await requireMember(ctx, note.companyId);
  if (note.authorId === me.id) await requirePermission(ctx, note.companyId, "notes.write");
  else await requirePermission(ctx, note.companyId, "notes.manage", await departmentOf(ctx, note.authorId));
}

export async function setNotePinned(ctx: Ctx, input: { noteId: string; pinned: boolean }) {
  const [current] = await ctx.tx.select().from(notes).where(eq(notes.id, input.noteId));
  await requireNoteAccess(ctx, found(current));
  const [row] = await ctx.tx.update(notes).set({ pinned: input.pinned }).where(eq(notes.id, input.noteId)).returning();
  return toNote(found(row));
}

/** The author, or whoever has notes.manage for the author's department, may delete a note. */
export async function deleteNote(ctx: Ctx, input: { noteId: string }) {
  const [row] = await ctx.tx.select().from(notes).where(eq(notes.id, input.noteId));
  const note = found(row);
  await requireNoteAccess(ctx, note);
  await ctx.tx.delete(notes).where(and(eq(notes.id, note.id), eq(notes.companyId, note.companyId)));
}

// ---------- KPIs (Operations room header) ----------

const HOUR = 3_600_000;

/**
 * Figures for the KPI cards and category tabs. Totals, categories, automation rate and cycle time come from
 * the operations (workflow runs) of the last `days` days; what is still open (active, pending approvals, the
 * oldest pending) counts every open run, however old: a run stuck for months is the one to see.
 * Replaces `kpis` and `categoryCounts` in mock.ts.
 */
export async function getOperationsStats(ctx: Ctx, companyId: string, days = 30) {
  await requireMember(ctx, companyId);
  const since = new Date(Date.now() - days * 24 * HOUR);
  const [runs, active] = await Promise.all([
    ctx.tx
      .select()
      .from(workflowRuns)
      .where(and(eq(workflowRuns.companyId, companyId), gte(workflowRuns.createdAt, since))),
    ctx.tx
      .select({ workflowId: workflowRuns.workflowId, createdAt: workflowRuns.createdAt })
      .from(workflowRuns)
      .where(and(eq(workflowRuns.companyId, companyId), inArray(workflowRuns.status, ["in_progress", "changes_requested"]))),
  ]);

  const pending = active.filter((r) => r.workflowId !== null);
  const oldestPending = pending.reduce<Date | null>((min, r) => (!min || r.createdAt < min ? r.createdAt : min), null);
  const completed = runs.filter((r) => r.status === "completed");
  const cycleHours = completed.map((r) => {
    const last = r.history.at(-1)?.at;
    return last ? (new Date(last).getTime() - r.createdAt.getTime()) / HOUR : 0;
  });

  const byCategory: Record<string, number> = {};
  for (const r of runs) byCategory[r.category] = (byCategory[r.category] ?? 0) + 1;

  return {
    periodDays: days,
    total: runs.length,
    activeOperations: active.length,
    pendingApprovals: pending.length,
    oldestPendingHours: oldestPending ? Math.round(((Date.now() - oldestPending.getTime()) / HOUR) * 10) / 10 : null,
    /** Share of operations that ran without a person (automated or auto-completed), 0–100 */
    automationRate: runs.length ? Math.round((runs.filter((r) => r.nature !== "human").length / runs.length) * 1000) / 10 : 0,
    avgCycleHours: cycleHours.length ? Math.round((cycleHours.reduce((a, b) => a + b, 0) / cycleHours.length) * 10) / 10 : null,
    byCategory,
  };
}

export type OperationsData = {
  meId: string;
  people: { id: string; name: { ar: string; en: string }; title: { ar: string; en: string } | null; departmentId: string | null }[];
  departments: { id: string; name: { ar: string; en: string } }[];
  rows: WorkflowRow[];
  counts: Record<string, number>;
  kpis: OpsKpis;
  notes: Note[];
  tasks: TaskBoard;
  schedule: ScheduleBoard;
};

/**
 * The Operations room of a real company: every operation as a table row (newest first), the figures of the
 * last 30 days, the notes and the task board. Attachment links are added by the query (signed URLs).
 */
export async function getOperationsData(ctx: Ctx, companyId: string): Promise<OperationsData> {
  const me = await requireMember(ctx, companyId);
  const [people, depts, runs, stats, noteList, board] = await Promise.all([
    ctx.tx.select({ id: members.id, name: members.name, title: members.title, departmentId: members.departmentId }).from(members).where(eq(members.companyId, companyId)).orderBy(asc(members.createdAt)),
    ctx.tx.select({ id: departments.id, name: departments.name }).from(departments).where(eq(departments.companyId, companyId)).orderBy(asc(departments.createdAt)),
    ctx.tx.select({ run: workflowRuns, steps: workflows.steps }).from(workflowRuns).leftJoin(workflows, eq(workflows.id, workflowRuns.workflowId)).where(eq(workflowRuns.companyId, companyId)).orderBy(desc(workflowRuns.createdAt)),
    getOperationsStats(ctx, companyId),
    listNotes(ctx, companyId),
    getTaskBoard(ctx, companyId),
  ]);
  const schedule = await getScheduleBoard(ctx, companyId);
  const persons = people.map((p) => ({ ...p, title: p.title ?? null, departmentId: p.departmentId ?? null }));
  const rows = runs.map(({ run, steps }) => runToRow({ ...run, steps: run.workflowId ? (steps ?? []) : null }, persons));
  const counts = Object.fromEntries(OPS_CATEGORIES.map((c) => [c, rows.filter((r) => r.category === c).length]));
  const oldest = stats.oldestPendingHours === null ? null : { hours: Math.floor(stats.oldestPendingHours), minutes: Math.round((stats.oldestPendingHours % 1) * 60) };
  return {
    meId: me.id,
    people: persons,
    departments: depts,
    rows,
    counts,
    kpis: { active: stats.activeOperations, total: stats.total, pending: stats.pendingApprovals, oldest, cycleHours: stats.avgCycleHours, periodDays: stats.periodDays },
    notes: noteList,
    tasks: board,
    schedule,
  };
}

// ---------- Tasks (Operations room → task management) ----------

type TaskRow = typeof tasks.$inferSelect;

function toTask(r: TaskRow): Task {
  return {
    id: r.id,
    title: r.title,
    assigneeId: r.assigneeId ?? "",
    createdById: r.createdById ?? "",
    dueDate: r.dueDate ?? undefined,
    priority: r.priority,
    status: r.status,
    operationId: r.operationId ?? undefined,
    clientId: r.clientId ?? undefined,
    taskType: r.taskType ?? undefined,
    trackedMinutes: r.trackedMinutes ?? undefined,
    createdAt: r.createdAt.toISOString(),
  };
}

/** The assignee must be a member of the same company. */
async function assertMemberOf(ctx: Ctx, companyId: string, memberId: string) {
  const [m] = await ctx.tx.select({ id: members.id }).from(members).where(and(eq(members.id, memberId), eq(members.companyId, companyId)));
  if (!m) throw new AppError("invalid");
}

/** A client set on a task must belong to the same company (client work counts toward its profitability). */
async function assertClientOf(ctx: Ctx, companyId: string, clientId: string) {
  const [c] = await ctx.tx.select({ id: clients.id }).from(clients).where(and(eq(clients.id, clientId), eq(clients.companyId, companyId)));
  if (!c) throw new AppError("invalid");
}

/** Who the board can show and assign to, and which operations a task can be linked to. */
export type TaskBoard = {
  meId: string;
  tasks: Task[];
  members: { id: string; name: { ar: string; en: string }; title: { ar: string; en: string } | null }[];
  operations: { id: string; code: string; title: { ar: string; en: string } }[];
  /** Clients a task can be done for (not visitors or candidates) */
  clients: { id: string; name: { ar: string; en: string } }[];
};

/** The task board of a real company: every task (members see all tasks), the members and the operations. */
export async function getTaskBoard(ctx: Ctx, companyId: string): Promise<TaskBoard> {
  const me = await requireMember(ctx, companyId);
  const [list, people, runs, clientRows] = await Promise.all([
    listTasks(ctx, companyId),
    ctx.tx.select({ id: members.id, name: members.name, title: members.title }).from(members).where(eq(members.companyId, companyId)).orderBy(asc(members.createdAt)),
    ctx.tx.select({ id: workflowRuns.id, code: workflowRuns.code, title: workflowRuns.subject }).from(workflowRuns).where(eq(workflowRuns.companyId, companyId)).orderBy(desc(workflowRuns.createdAt)),
    ctx.tx.select({ id: clients.id, name: clients.name }).from(clients).where(and(eq(clients.companyId, companyId), eq(clients.kind, "client"))).orderBy(asc(clients.createdAt)),
  ]);
  return { meId: me.id, tasks: list, members: people.map((m) => ({ ...m, title: m.title ?? null })), operations: runs, clients: clientRows };
}

/** Open tasks first by status order, then newest. With `assigneeId`, only that member's tasks. */
export async function listTasks(ctx: Ctx, companyId: string, assigneeId?: string) {
  const rows = await ctx.tx
    .select()
    .from(tasks)
    .where(assigneeId ? and(eq(tasks.companyId, companyId), eq(tasks.assigneeId, assigneeId)) : eq(tasks.companyId, companyId))
    .orderBy(desc(tasks.createdAt));
  return rows.map(toTask);
}

export async function createTask(
  ctx: Ctx,
  input: {
    companyId: string;
    title: string;
    assigneeId?: string | null;
    dueDate?: string | null;
    priority?: TaskPriority;
    operationId?: string | null;
    /** Client work: the client, the kind of work (profitability TASK_TYPES) and an optional timer */
    clientId?: string | null;
    taskType?: string | null;
    trackedMinutes?: number | null;
  },
) {
  const me = await requireMember(ctx, input.companyId);
  await requirePermission(ctx, input.companyId, "tasks.create");
  const assigneeId = input.assigneeId ?? me.id;
  await assertMemberOf(ctx, input.companyId, assigneeId);
  if (input.clientId) await assertClientOf(ctx, input.companyId, input.clientId);
  const [row] = await ctx.tx
    .insert(tasks)
    .values({ ...input, assigneeId, createdById: me.id })
    .returning();
  await emitEvent(ctx, input.companyId, { type: "task.created", payload: { taskId: row.id, assigneeId } });
  return toTask(row);
}

/**
 * The creator and the assignee may work on their own task. Anyone else needs tasks.manage for the
 * assignee's department (and for the new assignee's department when reassigning).
 */
async function requireTaskAccess(ctx: Ctx, task: TaskRow, newAssigneeId?: string | null) {
  const me = await requireMember(ctx, task.companyId);
  const own = task.createdById === me.id || task.assigneeId === me.id;
  if (!own) await requirePermission(ctx, task.companyId, "tasks.manage", await departmentOf(ctx, task.assigneeId));
  if (newAssigneeId && newAssigneeId !== task.assigneeId && newAssigneeId !== me.id && !own) {
    await requirePermission(ctx, task.companyId, "tasks.manage", await departmentOf(ctx, newAssigneeId));
  }
}

export async function updateTask(
  ctx: Ctx,
  input: {
    taskId: string;
    title?: string;
    assigneeId?: string | null;
    dueDate?: string | null;
    priority?: TaskPriority;
    status?: TaskStatus;
    clientId?: string | null;
    taskType?: string | null;
    trackedMinutes?: number | null;
  },
) {
  const [current] = await ctx.tx.select().from(tasks).where(eq(tasks.id, input.taskId));
  const task = found(current);
  await requireTaskAccess(ctx, task, input.assigneeId);
  if (input.assigneeId) await assertMemberOf(ctx, task.companyId, input.assigneeId);
  if (input.clientId) await assertClientOf(ctx, task.companyId, input.clientId);
  const { taskId, ...patch } = input;
  // Stamped when the task becomes done, cleared when it is reopened; saving the same status keeps the date
  const completedAt = input.status === undefined || input.status === task.status ? undefined : input.status === "done" ? new Date() : null;
  const [row] = await ctx.tx
    .update(tasks)
    .set({ ...patch, completedAt })
    .where(eq(tasks.id, taskId))
    .returning();
  if (input.status === "done" && task.status !== "done") {
    await emitEvent(ctx, task.companyId, { type: "task.completed", payload: { taskId } });
  }
  return toTask(found(row));
}

/** The creator, the assignee, or whoever has tasks.manage for the assignee's department may delete a task. */
export async function deleteTask(ctx: Ctx, input: { taskId: string }) {
  const [row] = await ctx.tx.select().from(tasks).where(eq(tasks.id, input.taskId));
  const task = found(row);
  await requireTaskAccess(ctx, task);
  await ctx.tx.delete(tasks).where(eq(tasks.id, task.id));
}

// ---------- Schedule (Operations room → «الجدولة») ----------

type ScheduleRow = typeof meetings.$inferSelect;
export type ScheduleKind = ScheduleRow["kind"];
export type ScheduleStatus = ScheduleRow["status"];

type ScheduleFields = {
  kind?: ScheduleKind;
  title?: string;
  /** ISO date-time with offset */
  startsAt?: string;
  durationMinutes?: number;
  location?: string | null;
  attendeeIds?: string[];
  clientId?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
  contactRole?: string | null;
  purpose?: string | null;
  transport?: string | null;
  notes?: string | null;
};

function toScheduleItem(r: ScheduleRow) {
  return {
    id: r.id,
    kind: r.kind,
    status: r.status,
    title: r.title,
    startsAt: r.startsAt.toISOString(),
    durationMinutes: r.durationMinutes,
    location: r.location,
    organizerId: r.organizerId,
    attendeeIds: r.attendeeIds,
    clientId: r.clientId,
    contact: r.contactName ? { name: r.contactName, phone: r.contactPhone, role: r.contactRole } : null,
    purpose: r.purpose,
    transport: r.transport,
    notes: r.notes,
  };
}

/** Attendees must be members of the company, and a client must be one of its clients. */
async function assertScheduleRefs(ctx: Ctx, companyId: string, input: ScheduleFields) {
  const ids = [...new Set(input.attendeeIds ?? [])];
  if (ids.length) {
    const rows = await ctx.tx.select({ id: members.id }).from(members).where(and(eq(members.companyId, companyId), inArray(members.id, ids)));
    if (rows.length !== ids.length) throw new AppError("invalid");
  }
  if (input.clientId) await assertClientOf(ctx, companyId, input.clientId);
}

/** Everything scheduled between `from` and `to` (ISO), earliest first. Optionally only one member's (organizer or attendee). */
export async function listSchedule(ctx: Ctx, companyId: string, range: { from: string; to: string; memberId?: string }) {
  await requireMember(ctx, companyId);
  const rows = await ctx.tx
    .select()
    .from(meetings)
    .where(and(eq(meetings.companyId, companyId), gte(meetings.startsAt, new Date(range.from)), lt(meetings.startsAt, new Date(range.to))))
    .orderBy(asc(meetings.startsAt));
  const list = rows.map(toScheduleItem);
  return range.memberId ? list.filter((i) => i.organizerId === range.memberId || i.attendeeIds.includes(range.memberId!)) : list;
}

/** What the schedule screen needs: the items (in the company's local time), who can attend, and the clients. */
export type ScheduleBoard = {
  meId: string;
  timeZone: string;
  items: ScheduleItem[];
  members: { id: string; name: { ar: string; en: string } }[];
  clients: { id: string; name: { ar: string; en: string } }[];
};

/**
 * The schedule of a real company, from two months back to four months ahead. Times are turned into the
 * company's local "yyyy-mm-ddThh:mm" (work settings time zone), the shape the screen works with.
 */
export async function getScheduleBoard(ctx: Ctx, companyId: string): Promise<ScheduleBoard> {
  const me = await requireMember(ctx, companyId);
  const day = 86_400_000;
  const [list, people, clientRows, [work]] = await Promise.all([
    listSchedule(ctx, companyId, { from: new Date(Date.now() - 60 * day).toISOString(), to: new Date(Date.now() + 120 * day).toISOString() }),
    ctx.tx.select({ id: members.id, name: members.name }).from(members).where(eq(members.companyId, companyId)).orderBy(asc(members.createdAt)),
    ctx.tx.select({ id: clients.id, name: clients.name }).from(clients).where(eq(clients.companyId, companyId)).orderBy(asc(clients.createdAt)),
    ctx.tx.select({ timeZone: workSettings.timeZone }).from(workSettings).where(eq(workSettings.companyId, companyId)),
  ]);
  const timeZone = readWorkSettings(work).timeZone;
  const items: ScheduleItem[] = list.map((i) => {
    const local = localParts(i.startsAt, timeZone);
    return {
      id: i.id,
      kind: i.kind,
      title: i.title,
      startsAt: `${local.date}T${local.time}`,
      durationMinutes: i.durationMinutes,
      location: i.location ?? "",
      organizerId: i.organizerId ?? "",
      attendeeIds: i.attendeeIds,
      clientId: i.clientId ?? undefined,
      contact: i.contact ? { name: i.contact.name, phone: i.contact.phone ?? undefined, role: i.contact.role ?? undefined } : undefined,
      purpose: i.purpose ?? undefined,
      transport: (i.transport as Transport | null) ?? undefined,
      notes: i.notes ?? undefined,
      status: i.status,
    };
  });
  return { meId: me.id, timeZone, items, members: people, clients: clientRows };
}

/** Any member adds to the company schedule; they become its organizer. */
export async function createScheduleItem(ctx: Ctx, input: { companyId: string; kind: ScheduleKind; title: string; startsAt: string; durationMinutes: number } & ScheduleFields) {
  const me = await requireMember(ctx, input.companyId);
  await requirePermission(ctx, input.companyId, "operations.view");
  await assertScheduleRefs(ctx, input.companyId, input);
  const { companyId, startsAt, attendeeIds, ...rest } = input;
  const [row] = await ctx.tx
    .insert(meetings)
    .values({ ...rest, companyId, startsAt: new Date(startsAt), attendeeIds: [...new Set(attendeeIds ?? [])].filter((id) => id !== me.id), organizerId: me.id })
    .returning();
  await emitEvent(ctx, companyId, { type: "schedule.created", payload: { itemId: row.id, kind: row.kind, startsAt: row.startsAt.toISOString() } });
  return toScheduleItem(row);
}

/** The organizer changes their own items; anyone else needs tasks.manage for the organizer's department. */
async function requireScheduleAccess(ctx: Ctx, item: ScheduleRow) {
  const me = await requireMember(ctx, item.companyId);
  if (item.organizerId !== me.id) await requirePermission(ctx, item.companyId, "tasks.manage", await departmentOf(ctx, item.organizerId));
}

export async function updateScheduleItem(ctx: Ctx, input: { itemId: string; status?: ScheduleStatus } & ScheduleFields) {
  const [current] = await ctx.tx.select().from(meetings).where(eq(meetings.id, input.itemId));
  const item = found(current);
  await requireScheduleAccess(ctx, item);
  await assertScheduleRefs(ctx, item.companyId, input);
  const { itemId, startsAt, ...rest } = input;
  const [row] = await ctx.tx
    .update(meetings)
    .set({ ...rest, ...(startsAt !== undefined && { startsAt: new Date(startsAt) }) })
    .where(eq(meetings.id, itemId))
    .returning();
  if (input.status && input.status !== item.status) {
    await emitEvent(ctx, item.companyId, { type: `schedule.${input.status}`, payload: { itemId } });
  }
  return toScheduleItem(found(row));
}

export async function deleteScheduleItem(ctx: Ctx, input: { itemId: string }) {
  const [current] = await ctx.tx.select().from(meetings).where(eq(meetings.id, input.itemId));
  const item = found(current);
  await requireScheduleAccess(ctx, item);
  await ctx.tx.delete(meetings).where(eq(meetings.id, item.id));
}
