import { defineTimeline } from "@/lib/rolldot/timeline";

export const defaultLabels = ["01", "06", "11", "16", "21", "26", "31"];

export const trendCompareTimeline = defineTimeline<
  "trace",
  { duration?: number; currentLabel?: string }
>(({ duration = 105, currentLabel = "Mar" }) => [
  {
    id: "trace",
    lane: "Revenue",
    label: currentLabel,
    start: 0,
    length: Math.max(1, duration),
  },
]);
