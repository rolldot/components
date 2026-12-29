import { defineTimeline, type TimelineElement } from "@/lib/rolldot/timeline";

export type CrossDissolveId = "dissolve";

export const crossDissolveTimeline = defineTimeline<
  CrossDissolveId,
  { at?: number; duration?: number }
>(({ at = 45, duration = 20 }) => {
  const events: TimelineElement<CrossDissolveId>[] = [];
  const length = Math.max(2, duration);
  events.push({
    id: "dissolve",
    lane: "Transition",
    label: "Cross dissolve",
    // `at` is the frame both scenes are equally present: the middle.
    start: Math.max(0, at - length / 2),
    length,
  });
  return events;
});
