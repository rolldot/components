import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type LiveCollaborationId = "enter" | "type" | "art" | "snap" | "release";
export const liveCollaborationTimeline = defineTimeline<
  LiveCollaborationId,
  { timing?: Timing<LiveCollaborationId> }
>(() => [
  { id: "enter", lane: "Canvas", label: "Approach", start: 0, length: 26 },
  {
    id: "type",
    lane: "Canvas",
    label: "Align type",
    start: 26,
    length: 33,
    follows: "enter",
  },
  {
    id: "art",
    lane: "Canvas",
    label: "Place artwork",
    start: 59,
    length: 31,
    follows: "type",
  },
  {
    id: "snap",
    lane: "Canvas",
    label: "Snap to grid",
    start: 90,
    length: 24,
    follows: "art",
  },
  {
    id: "release",
    lane: "Canvas",
    label: "Release",
    start: 114,
    length: 36,
    follows: "snap",
  },
]);
