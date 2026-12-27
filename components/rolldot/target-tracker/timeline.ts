import { defineTimeline } from "@/lib/rolldot/timeline";

export type TargetTrackerId = "sweep";

export const targetTrackerTimeline = defineTimeline<
  TargetTrackerId,
  { duration?: number }
>(({ duration = 60 }) => [
  {
    id: "sweep",
    lane: "Goal",
    label: "Update progress",
    start: 0,
    length: Math.max(1, duration),
  },
]);
