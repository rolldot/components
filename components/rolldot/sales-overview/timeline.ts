import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type SalesOverviewId = "enter" | "count" | "settle";
export const salesOverviewTimeline = defineTimeline<
  SalesOverviewId,
  { timing?: Timing<SalesOverviewId> }
>(() => [
  { id: "enter", label: "Enter", start: 0, length: 27, lane: "Sales Overview" },
  {
    id: "count",
    label: "Count",
    start: 27,
    length: 60,
    lane: "Sales Overview",
    follows: "enter",
  },
  {
    id: "settle",
    label: "Settle",
    start: 87,
    length: 48,
    lane: "Sales Overview",
    follows: "count",
  },
]);
