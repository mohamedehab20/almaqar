import { and, asc, desc, eq } from "drizzle-orm";
import { orders, suppliers, workflowRuns, workflows, type Localized, type OrderItem } from "@/db/schema";
import { optional, type Ctx } from "@/server/context";
import { AppError } from "@/server/errors";
import { found, requireMember } from "@/server/membership";
import { departmentOf, requirePermission } from "@/server/permissions";
import { assertWithinPlan } from "@/server/plans";
import { emitEvent } from "@/modules/events/service";
import { startOperation } from "@/modules/automation/service";
import { listClients } from "@/modules/clients/service";
import { canChangeOrderStatus, orderTotal, type Order, type OrderStatus, type OrderType, type Supplier, type Party, type SalesData } from "./model";

const EMPTY: Localized = { ar: "", en: "" };

type OrderRow = typeof orders.$inferSelect;

function toOrder(r: OrderRow): Order & { workflowId: string | null; runId: string | null } {
  return {
    id: r.id,
    number: r.number,
    type: r.type,
    partyId: r.partyId,
    items: r.items,
    date: r.date,
    deliveryDate: r.deliveryDate ?? "",
    status: r.status,
    workflowId: r.workflowId,
    runId: r.runId,
  };
}


export async function listOrders(ctx: Ctx, companyId: string) {
  const rows = await ctx.tx.select().from(orders).where(eq(orders.companyId, companyId)).orderBy(desc(orders.createdAt));
  return rows.map(toOrder);
}

/**
 * Starts the order's approval run when it has a workflow: once, and again when an order whose run was rejected
 * (closed) is sent back for approval. The run's outcome later sets the order status (see syncOrderWithRun).
 * The order already counted toward the plan, so the run does not.
 */
async function startApproval(ctx: Ctx, order: OrderRow): Promise<OrderRow> {
  if (!order.workflowId) return order;
  if (order.runId) {
    const [previous] = await ctx.tx.select({ status: workflowRuns.status }).from(workflowRuns).where(eq(workflowRuns.id, order.runId));
    if (previous && previous.status !== "closed") return order;
  }
  const run = await startOperation(
    ctx,
    {
      companyId: order.companyId,
      workflowId: order.workflowId,
      subject: { ar: `اعتماد الطلب ${order.number}`, en: `Approve order ${order.number}` },
      category: order.type === "sale" ? "sales" : "purchasing",
    },
    { countsTowardPlan: false, internal: true },
  );
  // A one-step workflow is approved by the starter right away
  const status = run.status === "completed" ? "approved" : order.status;
  const [row] = await ctx.tx.update(orders).set({ runId: run.id, status }).where(eq(orders.id, order.id)).returning();
  if (status === "approved") {
    await emitEvent(ctx, row.companyId, { type: "order.approved", source: "automation", payload: { orderId: row.id, number: row.number, runId: run.id } });
  }
  return row;
}

/** The number (SO-#### / PO-####) is assigned by the database. Counts toward the plan's monthly operations. */
export async function createOrder(
  ctx: Ctx,
  input: {
    companyId: string;
    type: OrderType;
    partyId: string;
    items: OrderItem[];
    deliveryDate?: string | null;
    status?: "draft" | "pending";
    /** Approval workflow to run when the order is pending */
    workflowId?: string | null;
  },
) {
  const me = await requireMember(ctx, input.companyId);
  await requirePermission(ctx, input.companyId, "orders.create");
  await assertWithinPlan(ctx, input.companyId, "operationsPerMonth");
  if (input.workflowId) {
    const [workflow] = await ctx.tx.select({ companyId: workflows.companyId }).from(workflows).where(eq(workflows.id, input.workflowId));
    if (found(workflow).companyId !== input.companyId) throw new AppError("not_found");
  }
  const [inserted] = await ctx.tx
    .insert(orders)
    .values({ ...input, number: "", status: input.status ?? "pending", createdById: me.id })
    .returning();
  await emitEvent(ctx, input.companyId, {
    type: "order.created",
    payload: { orderId: inserted.id, number: inserted.number, type: inserted.type, amount: orderTotal(inserted) },
  });
  const row = inserted.status === "pending" ? await startApproval(ctx, inserted) : inserted;
  return toOrder(row);
}

/**
 * Manual status change. With an approval workflow, "pending" starts the run, and "approved" is only
 * possible once the run is completed (the run approves the order itself).
 */
export async function setOrderStatus(ctx: Ctx, input: { orderId: string; status: OrderStatus }) {
  const [current] = await ctx.tx.select().from(orders).where(eq(orders.id, input.orderId));
  const order = found(current);
  // The creator may submit or withdraw their own draft; any other change needs orders.approve.
  const ownDraft = order.status === "draft" && (input.status === "pending" || input.status === "cancelled");
  await requireOrderAccess(ctx, order, ownDraft);
  if (!canChangeOrderStatus(order.status, input.status)) throw new AppError("invalid");
  if (input.status === "approved" && order.workflowId) {
    const [run] = order.runId
      ? await ctx.tx.select({ status: workflowRuns.status }).from(workflowRuns).where(eq(workflowRuns.id, order.runId))
      : [];
    if (run?.status !== "completed") throw new AppError("invalid");
  }
  let [row] = await ctx.tx.update(orders).set({ status: input.status }).where(eq(orders.id, order.id)).returning();
  await emitEvent(ctx, row.companyId, { type: `order.${input.status}`, payload: { orderId: row.id, number: row.number } });
  if (input.status === "pending") row = await startApproval(ctx, row);
  return toOrder(row);
}

/**
 * Called when an approval run changes: a completed run approves its order, a closed (rejected) run
 * cancels it. Only an order still pending follows: one cancelled by hand meanwhile stays cancelled.
 * Orders without a run are untouched.
 */
export async function syncOrderWithRun(ctx: Ctx, run: { id: string; status: string }) {
  const status = run.status === "completed" ? "approved" : run.status === "closed" ? "cancelled" : null;
  if (!status) return;
  const updated = await ctx.tx
    .update(orders)
    .set({ status })
    .where(and(eq(orders.runId, run.id), eq(orders.status, "pending")))
    .returning();
  for (const order of updated) {
    await emitEvent(ctx, order.companyId, {
      type: `order.${status}`,
      source: "automation",
      payload: { orderId: order.id, number: order.number, runId: run.id },
    });
  }
}

/** The creator editing their own draft needs orders.create; everything else orders.approve for the creator's department. */
async function requireOrderAccess(ctx: Ctx, order: OrderRow, creatorMayAct: boolean) {
  const me = await requireMember(ctx, order.companyId);
  if (creatorMayAct && order.createdById === me.id) await requirePermission(ctx, order.companyId, "orders.create");
  else await requirePermission(ctx, order.companyId, "orders.approve", await departmentOf(ctx, order.createdById));
}

/** Only while the order is a draft or waiting for approval: an approved or cancelled order keeps what was decided. */
export async function updateOrder(ctx: Ctx, input: { orderId: string; items?: OrderItem[]; deliveryDate?: string | null; partyId?: string }) {
  const { orderId, ...patch } = input;
  const [current] = await ctx.tx.select().from(orders).where(eq(orders.id, orderId));
  const order = found(current);
  if (order.status !== "draft" && order.status !== "pending") throw new AppError("invalid");
  await requireOrderAccess(ctx, order, order.status === "draft");
  const [row] = await ctx.tx.update(orders).set(patch).where(eq(orders.id, orderId)).returning();
  return toOrder(found(row));
}

// ---------- Suppliers ----------

export async function listSuppliers(ctx: Ctx, companyId: string): Promise<Supplier[]> {
  const rows = await ctx.tx.select().from(suppliers).where(eq(suppliers.companyId, companyId)).orderBy(asc(suppliers.createdAt));
  return rows.map((r) => ({ id: r.id, name: r.name, category: r.category ?? EMPTY }));
}

export async function createSupplier(ctx: Ctx, input: { companyId: string; name: Localized; category?: Localized }): Promise<Supplier> {
  await requirePermission(ctx, input.companyId, "suppliers.manage");
  const [row] = await ctx.tx.insert(suppliers).values(input).returning();
  return { id: row.id, name: row.name, category: row.category ?? EMPTY };
}

/** The sales room in one transaction: orders, suppliers and the clients to sell to (empty if the member may not list clients). */
export async function getSalesRoom(ctx: Ctx, companyId: string): Promise<SalesData> {
  const party = ({ id, name }: { id: string; name: Localized }): Party => ({ id, name });
  const [orderList, supplierList] = await Promise.all([listOrders(ctx, companyId), listSuppliers(ctx, companyId)]);
  const clientList = await optional(ctx, [], (c) => listClients(c, companyId));
  return { orders: orderList, suppliers: supplierList.map(party), clients: clientList.map(party) };
}
