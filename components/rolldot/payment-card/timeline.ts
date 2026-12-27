import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type PaymentCardId = "reveal" | "drift" | "finish";
export const paymentCardTimeline = defineTimeline<
  PaymentCardId,
  { timing?: Timing<PaymentCardId> }
>(() => [
  { id: "reveal", lane: "Payment Card", label: "Reveal", start: 0, length: 43 },
  {
    id: "drift",
    lane: "Payment Card",
    label: "Drift",
    start: 43,
    length: 43,
    follows: "reveal",
  },
  {
    id: "finish",
    lane: "Payment Card",
    label: "Finish",
    start: 86,
    length: 22,
    follows: "drift",
  },
]);
