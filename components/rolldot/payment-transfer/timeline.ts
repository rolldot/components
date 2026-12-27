import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type PaymentTransferId = "prepare" | "send" | "confirm";
export const paymentTransferTimeline = defineTimeline<
  PaymentTransferId,
  { timing?: Timing<PaymentTransferId> }
>(() => [
  {
    id: "prepare",
    lane: "Payment Transfer",
    label: "Prepare",
    start: 0,
    length: 9,
  },
  {
    id: "send",
    lane: "Payment Transfer",
    label: "Send",
    start: 9,
    length: 58,
    follows: "prepare",
  },
  {
    id: "confirm",
    lane: "Payment Transfer",
    label: "Confirm",
    start: 67,
    length: 19,
    follows: "send",
  },
]);
