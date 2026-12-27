import { defineTimeline, type TimelineElement } from "@/lib/rolldot/timeline";
export type ProductWindowId = "enter" | "push";

export const productWindowTimeline = defineTimeline<
  ProductWindowId,
  { enterFrames?: number; pushFrames?: number }
>((props) => {
  const events: TimelineElement<ProductWindowId>[] = [];

  const entry = Math.max(0, props.enterFrames ?? 26);
  events.push(
    { id: "enter", lane: "Window", label: "Reveal", start: 0, length: entry },
    {
      id: "push",
      lane: "Window",
      label: "Zoom",
      start: entry,
      length: Math.max(1, props.pushFrames ?? 106),
      follows: "enter",
    },
  );

  return events;
});
