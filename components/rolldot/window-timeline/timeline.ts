import { defineTimeline } from "@/lib/rolldot/timeline";

export type WindowTimelineId = "fold" | "expand";

export const windowTimelineTimeline = defineTimeline<WindowTimelineId, unknown>(
  () => [
    {
      id: "fold",
      lane: "Windows",
      label: "Align and compress",
      start: 16,
      length: 48,
    },
    {
      id: "expand",
      lane: "Windows",
      label: "Open the day view",
      start: 72,
      length: 42,
      follows: "fold",
    },
  ],
);
