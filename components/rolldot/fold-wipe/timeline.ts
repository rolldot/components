import { defineTimeline, type TimelineElement } from "@/lib/rolldot/timeline";

export type FoldWipeId = "wipe";

export const foldWipeTimeline = defineTimeline<
  FoldWipeId,
  { at?: number; duration?: number }
>(({ at = 45, duration = 32 }) => {
  const events: TimelineElement<FoldWipeId>[] = [];
  const length = Math.max(2, duration);
  events.push({
    id: "wipe",
    lane: "Transition",
    label: "Fold wipe",
    start: Math.max(0, at - length / 2),
    length,
  });
  return events;
});
