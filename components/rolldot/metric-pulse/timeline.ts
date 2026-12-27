import { defineTimeline } from "@/lib/rolldot/timeline";

export type MetricPulseId = "value" | "sparkline";

export const metricPulseTimeline = defineTimeline<
  MetricPulseId,
  { duration?: number }
>(({ duration = 60 }) => {
  const length = Math.max(1, duration);
  return [
    {
      id: "value",
      lane: "Metric",
      label: "Value and change",
      start: 0,
      length,
    },
    { id: "sparkline", lane: "Chart", label: "Draw trend", start: 0, length },
  ];
});
