import { defineTimeline } from "@/lib/rolldot/timeline";

export type CommandZoomId =
  | "query"
  | "camera"
  | "results"
  | "selection"
  | "enter";

export const defaultResults = [
  "Record entire screen",
  "Record selected area",
  "Record a window",
];

export const commandZoomTimeline = defineTimeline<
  CommandZoomId,
  { query?: string }
>(() => [
  { id: "query", lane: "Input", label: "Type query", start: 5, length: 41 },
  { id: "camera", lane: "Camera", label: "Pull back", start: 10, length: 54 },
  {
    id: "results",
    lane: "Results",
    label: "Reveal matches",
    start: 18,
    length: 46,
  },
  {
    id: "selection",
    lane: "Keyboard",
    label: "Move selection",
    start: 69,
    length: 15,
    follows: "results",
  },
  {
    id: "enter",
    lane: "Keyboard",
    label: "Press Return",
    start: 91,
    length: 13,
    follows: "selection",
  },
]);
