import { defineTimeline, type TimelineElement } from "@/lib/rolldot/timeline";

export type FocusCutId = "focus";

/** Share of the cut spent losing focus, and share spent fully soft. */
export const FOCUS_SOFTEN = 0.5;
export const FOCUS_HOLD = 0.14;

export const focusCutTimeline = defineTimeline<
  FocusCutId,
  { at?: number; duration?: number }
>(({ at = 45, duration = 40 }) => {
  const events: TimelineElement<FocusCutId>[] = [];
  const length = Math.max(2, duration);
  const soften = length * FOCUS_SOFTEN;
  const hold = length * FOCUS_HOLD;
  events.push({
    id: "focus",
    lane: "Transition",
    label: "Focus cut",
    // `at` is the frame the scene changes: the middle of the soft hold.
    start: Math.max(0, at - soften - hold / 2),
    length,
    beats: { soften, hold },
  });
  return events;
});
