/** sales: the domain types, constants and small rules. The service, the screens and the demo data all use these. */
export type { Localized } from "@/lib/localized";
import type { Localized } from "@/lib/localized";

export type OrderType = "sale" | "purchase";

export type OrderStatus = "draft" | "pending" | "approved" | "fulfilled" | "cancelled";

export type OrderItem = { name: string; qty: number; unitPrice: number };

export type Order = {
  id: string;
  number: string;
  type: OrderType;
  /** Client id for sales, supplier id for purchases */
  partyId: string;
  items: OrderItem[];
  date: string;
  deliveryDate: string;
  status: OrderStatus;
};

export type Supplier = { id: string; name: Localized; category: Localized };

/**
 * Which status an order may move to: a draft is submitted or withdrawn, a pending order is approved or cancelled,
 * an approved one is fulfilled or cancelled. Fulfilled and cancelled are final.
 */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  draft: ["pending", "cancelled"],
  pending: ["approved", "cancelled"],
  approved: ["fulfilled", "cancelled"],
  fulfilled: [],
  cancelled: [],
};

export const canChangeOrderStatus = (from: OrderStatus, to: OrderStatus) => ORDER_TRANSITIONS[from].includes(to);

export const orderTotal =(order: Pick<Order, "items">) =>
  order.items.reduce((sum, item) => sum + item.qty * item.unitPrice, 0);

/** A client or a supplier, as the order screens list them. */
export type Party = { id: string; name: Localized };

/** Everything the sales room shows. */
export type SalesData = { orders: Order[]; clients: Party[]; suppliers: Party[] };
