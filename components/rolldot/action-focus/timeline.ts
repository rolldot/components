import { defineTimeline } from "@/lib/rolldot/timeline";

export type ActionFocusId = "focus" | "cursor" | "press" | "confirm" | "return";

export const actionFocusTimeline = defineTimeline<
  ActionFocusId,
  { duration?: number }
>(({ duration = 109 }) => {
  const unit = Math.max(1, duration) / 109;
  return [
    {
      id: "focus",
      lane: "Camera",
      label: "Move to action",
      start: 10 * unit,
      length: 34 * unit,
    },
    {
      id: "cursor",
      lane: "Pointer",
      label: "Aim cursor",
      start: 33 * unit,
      length: 19 * unit,
      follows: "focus",
    },
    {
      id: "press",
      lane: "Button",
      label: "Press and release",
      start: 53 * unit,
      length: 8 * unit,
      follows: "cursor",
    },
    {
      id: "confirm",
      lane: "Result",
      label: "Confirm review",
      start: 57 * unit,
      length: 13 * unit,
      follows: "press",
    },
    {
      id: "return",
      lane: "Camera",
      label: "Reveal updated review",
      start: 75 * unit,
      length: 34 * unit,
      follows: "confirm",
    },
  ];
});
