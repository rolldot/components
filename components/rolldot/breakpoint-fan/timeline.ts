import { defineTimeline } from "@/lib/rolldot/timeline";

export type BreakpointFanId =
  | "open"
  | "select"
  | "desktop"
  | "tablet"
  | "phone";
export const breakpointFanTimeline = defineTimeline<
  BreakpointFanId,
  { clickAt?: number }
>(({ clickAt = 27 }) => {
  const start = Math.max(0, clickAt);
  return [
    { id: "open", lane: "Menu", label: "Open sizes", start, length: 10 },
    {
      id: "select",
      lane: "Menu",
      label: "Add both",
      start: start + 36,
      length: 12,
      follows: "open",
    },
    {
      id: "desktop",
      lane: "Layout",
      label: "Make room",
      start: start + 48,
      length: 37,
      follows: "select",
    },
    {
      id: "tablet",
      lane: "Tablet",
      label: "Reveal tablet",
      start: start + 49,
      length: 37,
      follows: "desktop",
    },
    {
      id: "phone",
      lane: "Phone",
      label: "Reveal phone",
      start: start + 54,
      length: 39,
      follows: "tablet",
    },
  ];
});
