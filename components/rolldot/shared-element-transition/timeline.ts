import { defineTimeline } from "@/lib/rolldot/timeline";

export type SharedElementTransitionId = "move" | "details";

export const sharedElementTransitionTimeline = defineTimeline<
  SharedElementTransitionId,
  { duration?: number }
>(({ duration = 48 }) => {
  const length = Math.max(1, duration);
  return [
    {
      id: "move",
      lane: "Task",
      label: "Move into calendar",
      start: 12,
      length,
    },
    {
      id: "details",
      lane: "Event",
      label: "Reveal time",
      start: 12 + length - 6,
      length: 18,
      follows: "move",
    },
  ];
});
