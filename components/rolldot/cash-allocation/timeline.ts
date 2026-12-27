import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type CashAllocationId = "draw" | "lift" | "settle";
export const cashAllocationTimeline = defineTimeline<
  CashAllocationId,
  { timing?: Timing<CashAllocationId> }
>(() => [
  { id: "draw", lane: "Cash Allocation", label: "Draw", start: 0, length: 24 },
  {
    id: "lift",
    lane: "Cash Allocation",
    label: "Lift",
    start: 24,
    length: 44,
    follows: "draw",
  },
  {
    id: "settle",
    lane: "Cash Allocation",
    label: "Settle",
    start: 68,
    length: 31,
    follows: "lift",
  },
]);
