import { defineTimeline } from "@/lib/rolldot/timeline";

export type RangeSwitchId = "slide" | "fade";
export const defaultLabels = ["Jan", "Feb", "Mar"];
export const defaultClickAt = 42;

export const rangeSwitchTimeline = defineTimeline<
  RangeSwitchId,
  { clickAt?: number }
>(({ clickAt = defaultClickAt }) => {
  const start = Math.max(0, clickAt);
  return [
    {
      id: "slide",
      lane: "Selection",
      label: "Change range",
      start,
      length: 14,
    },
    {
      id: "fade",
      lane: "Pointer",
      label: "Fade out",
      start: start + 17,
      length: 8,
      follows: "slide",
    },
  ];
});
