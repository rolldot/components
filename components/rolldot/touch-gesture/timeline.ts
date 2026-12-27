import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type TouchGestureId = "enter" | "contact" | "action" | "release";
export const touchGestureTimeline = defineTimeline<
  TouchGestureId,
  { timing?: Timing<TouchGestureId> }
>(() => [
  { id: "enter", label: "Enter", start: 0, length: 30, lane: "Touch Gesture" },
  {
    id: "contact",
    label: "Contact",
    start: 30,
    length: 15,
    lane: "Touch Gesture",
    follows: "enter",
  },
  {
    id: "action",
    label: "Action",
    start: 45,
    length: 35,
    lane: "Touch Gesture",
    follows: "contact",
  },
  {
    id: "release",
    label: "Release",
    start: 80,
    length: 40,
    lane: "Touch Gesture",
    follows: "action",
  },
]);
