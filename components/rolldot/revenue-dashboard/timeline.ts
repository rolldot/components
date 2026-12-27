import { defineTimeline } from "@/lib/rolldot/timeline";

export type RevenueDashboardId = "update" | "trend" | "retention";

export const revenueDashboardTimeline = defineTimeline<
  RevenueDashboardId,
  object
>(() => [
  {
    id: "update",
    lane: "Overview",
    label: "Select March and update revenue",
    start: 42,
    length: 60,
  },
  {
    id: "trend",
    lane: "Chart",
    label: "Trace March revenue",
    start: 102,
    length: 108,
    follows: "update",
  },
  {
    id: "retention",
    lane: "Cohorts",
    label: "Reveal retention rows",
    start: 120,
    length: 90,
    follows: "update",
  },
]);
