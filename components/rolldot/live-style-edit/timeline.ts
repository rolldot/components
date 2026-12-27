import { defineTimeline } from "@/lib/rolldot/timeline";

export type LiveStyleEditId =
  | "approach"
  | "select"
  | "palette"
  | "choose"
  | "preview";

export const liveStyleEditTimeline = defineTimeline<
  LiveStyleEditId,
  { hold?: number }
>(({ hold = 20 }) => [
  {
    id: "approach",
    lane: "Pointer",
    label: "Reach the text",
    start: 0,
    length: 14,
  },
  {
    id: "select",
    lane: "Text",
    label: "Drag across the second line",
    start: 14,
    length: 18,
    follows: "approach",
  },
  {
    id: "palette",
    lane: "Tools",
    label: "Show text colors",
    start: 32,
    length: 10,
    follows: "select",
  },
  {
    id: "choose",
    lane: "Pointer",
    label: "Move to swatch and apply",
    start: 42,
    length: 21,
    follows: "palette",
  },
  {
    id: "preview",
    lane: "Tools",
    label: "Hide editing tools",
    start: 63 + Math.max(0, hold),
    length: 10,
    follows: "choose",
  },
]);
