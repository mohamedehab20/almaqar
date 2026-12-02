import type { Localized } from "@/lib/localized";
import type { Order, OrderItem, OrderStatus, OrderType, Supplier } from "./model";

/** The first number of a series, as the database counts (private.next_number, drizzle/0002: SO-1001, PO-1001). */
export const FIRST_ORDER_NUMBER = 1001;

const PREFIX: Record<OrderType, string> = { sale: "SO", purchase: "PO" };

/** The next number of a series after the orders shown, the way the database continues a series. */
export function nextOrderNumber(orders: Pick<Order, "type" | "number">[], type: OrderType) {
  const numbers = orders.filter((o) => o.type === type).map((o) => Number(o.number.split("-")[1]) || 0);
  return `${PREFIX[type]}-${Math.max(FIRST_ORDER_NUMBER - 1, ...numbers) + 1}`;
}

/**
 * The public demo's answers to the sales actions: what sales/service.ts returns for the same input,
 * made up in the browser. tests/db/demo-parity.test.ts runs both and compares them.
 */
export const salesDemo = {
  setOrderStatus: (order: Order, status: OrderStatus): Order => ({ ...order, status }),
  createSupplier: (name: Localized): Supplier => ({ id: `new-supplier-${Date.now()}`, name, category: { ar: "", en: "" } }),
  createOrder: (
    orders: Order[],
    input: { type: OrderType; partyId: string; items: OrderItem[]; deliveryDate: string | null; status: "draft" | "pending" },
  ) => ({
    id: `new-${Date.now()}`,
    number: nextOrderNumber(orders, input.type),
    type: input.type,
    partyId: input.partyId,
    items: input.items,
    date: new Date().toISOString().slice(0, 10),
    deliveryDate: input.deliveryDate ?? "",
    status: input.status,
    workflowId: null,
    runId: null,
  }),
};
