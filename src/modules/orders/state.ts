export type OrderState = "PENDING_PAYMENT" | "CONFIRMED" | "PROCESSING" | "READY_FOR_DISPATCH" | "DISPATCHED" | "DELIVERED" | "CANCELLED" | "REFUND_PENDING" | "REFUNDED";

const allowed: Record<OrderState, readonly OrderState[]> = {
  PENDING_PAYMENT: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["READY_FOR_DISPATCH", "CANCELLED"],
  READY_FOR_DISPATCH: ["DISPATCHED", "CANCELLED"],
  DISPATCHED: ["DELIVERED"],
  DELIVERED: ["REFUND_PENDING"],
  REFUND_PENDING: ["REFUNDED"],
  CANCELLED: [],
  REFUNDED: [],
};

export function transitionOrder(from: OrderState, to: OrderState): OrderState {
  if (!allowed[from].includes(to)) throw new Error(`Invalid order transition: ${from} -> ${to}`);
  return to;
}
