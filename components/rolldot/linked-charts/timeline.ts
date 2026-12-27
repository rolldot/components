import { defineTimeline } from "@/lib/rolldot/timeline";

export const leftSamples = [
  1832, 1950, 1911, 2190, 1984, 2042, 2356, 2489, 2201, 2149, 2250, 2480, 2716,
  2514, 2559, 2922, 3042, 2800, 2468, 2602, 2875, 3164, 2830, 2710, 2946, 2857,
  3010, 3318, 3050, 3073, 3280,
];
export const rightSamples = [
  103, 97, 88, 102, 115, 93, 106, 108, 99, 124, 138, 117, 129, 111, 102, 143,
  122, 130, 101, 93, 129, 164, 141, 147, 119, 124, 110, 132, 142, 128, 147,
];

export type LinkedChartsId = "draw" | "focus" | "inspect" | "track";

export const linkedChartsTimeline = defineTimeline<
  LinkedChartsId,
  { duration?: number }
>(({ duration = 108 }) => {
  const unit = Math.max(1, duration) / 108;
  return [
    {
      id: "draw",
      lane: "Charts",
      label: "Reveal both series",
      start: 0,
      length: 21 * unit,
    },
    {
      id: "focus",
      lane: "Camera",
      label: "Push toward the date range",
      start: 21 * unit,
      length: 29 * unit,
      follows: "draw",
    },
    {
      id: "inspect",
      lane: "Cursor",
      label: "Show linked tooltips",
      start: 43 * unit,
      length: 12 * unit,
      follows: "focus",
    },
    {
      id: "track",
      lane: "Camera",
      label: "Follow the selected day",
      start: 55 * unit,
      length: 53 * unit,
      follows: "inspect",
    },
  ];
});
