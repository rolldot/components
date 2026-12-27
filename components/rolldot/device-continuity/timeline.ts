import { defineTimeline } from "@/lib/rolldot/timeline";

export type DeviceContinuityId = "launch" | "expand";
export const expandFrames = 56;
export const launchFrames = 44;

export const deviceContinuityTimeline = defineTimeline<
  DeviceContinuityId,
  { duration?: number }
>(({ duration = expandFrames }) => [
  {
    id: "launch",
    lane: "Publish",
    label: "Launch site",
    start: 0,
    length: launchFrames,
  },
  {
    id: "expand",
    lane: "Layout",
    label: "Phone to laptop",
    start: launchFrames,
    length: Math.max(1, duration),
    follows: "launch",
  },
]);
