import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type PaymentReceivedId = "count" | "hold" | "finish";
export const paymentReceivedTimeline = defineTimeline<
  PaymentReceivedId,
  { timing?: Timing<PaymentReceivedId> }
>(() => [
  {
    id: "count",
    lane: "Payment Received",
    label: "Count",
    start: 0,
    length: 40,
  },
  {
    id: "hold",
    lane: "Payment Received",
    label: "Hold",
    start: 40,
    length: 34,
    follows: "count",
  },
  {
    id: "finish",
    lane: "Payment Received",
    label: "Finish",
    start: 74,
    length: 34,
    follows: "hold",
  },
]);
