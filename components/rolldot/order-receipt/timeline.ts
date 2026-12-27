import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type OrderReceiptId = "print" | "check" | "confirm";
export const orderReceiptTimeline = defineTimeline<
  OrderReceiptId,
  { timing?: Timing<OrderReceiptId> }
>(() => [
  { id: "print", label: "Print", start: 0, length: 28, lane: "Order Receipt" },
  {
    id: "check",
    label: "Check",
    start: 28,
    length: 34,
    lane: "Order Receipt",
    follows: "print",
  },
  {
    id: "confirm",
    label: "Confirm",
    start: 62,
    length: 58,
    lane: "Order Receipt",
    follows: "check",
  },
]);
