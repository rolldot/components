import { defineTimeline } from "@/lib/rolldot/timeline";

export type PinnedAnnotationId = "box" | "label" | "arrow" | "camera";
export const pinnedAnnotationTimeline = defineTimeline<
  PinnedAnnotationId,
  { duration?: number }
>(({ duration = 58 }) => [
  { id: "box", lane: "Focus", label: "Lock selection", start: 0, length: 13 },
  { id: "label", lane: "Callout", label: "Reveal label", start: 6, length: 10 },
  {
    id: "arrow",
    lane: "Callout",
    label: "Trace arrow",
    start: 16,
    length: 13,
    follows: "label",
  },
  {
    id: "camera",
    lane: "Camera",
    label: "Pull back and tilt",
    start: 34,
    length: Math.max(1, duration),
    follows: "arrow",
  },
]);
