import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type ExpressCheckoutId = "enter" | "review" | "payment";
export const expressCheckoutTimeline = defineTimeline<
  ExpressCheckoutId,
  { timing?: Timing<ExpressCheckoutId> }
>(() => [
  {
    id: "enter",
    label: "Enter",
    start: 0,
    length: 26,
    lane: "Express Checkout",
  },
  {
    id: "review",
    label: "Review",
    start: 26,
    length: 39,
    lane: "Express Checkout",
    follows: "enter",
  },
  {
    id: "payment",
    label: "Payment",
    start: 65,
    length: 55,
    lane: "Express Checkout",
    follows: "review",
  },
]);
