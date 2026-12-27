import { defineTimeline } from "@/lib/rolldot/timeline";

export type SearchReelId = "search" | "reel" | "focus" | "chart";
export const defaultCards = [
  "Distance | 6.72 km | Outdoor run",
  "Sleep | 7h 36m | Last night",
  "Move | 648 | of 800 kcal",
  "Pulse | 72 bpm | Resting average",
  "Steps | 8,940 | Today",
];

export const searchReelTimeline = defineTimeline<
  SearchReelId,
  { searchFrames?: number }
>(({ searchFrames = 28 }) => {
  const start = Math.max(0, searchFrames);
  return [
    {
      id: "search",
      lane: "Query",
      label: "Search library",
      start: 0,
      length: start,
    },
    {
      id: "reel",
      lane: "Screens",
      label: "Reveal matches",
      start,
      length: 48,
      follows: "search",
    },
    {
      id: "focus",
      lane: "Selection",
      label: "Enlarge screen",
      start: start + 40,
      length: 24,
      follows: "reel",
    },
    {
      id: "chart",
      lane: "Chart",
      label: "Play preview",
      start: start + 48,
      length: 30,
      follows: "focus",
    },
  ];
});
