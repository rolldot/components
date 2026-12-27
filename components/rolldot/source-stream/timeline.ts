import { defineTimeline } from "@/lib/rolldot/timeline";

export const defaultTimes = ["09:12", "10:40", "13:25", "16:08"];
export const defaultSources = ["Mail", "Notes", "Chat", "Code"];
export const defaultEvents = [
  "Read beta feedback from Kai",
  "Revised the checkout flow",
  "Got sign-off from Design",
  "Shipped the new checkout",
];

export type SourceStreamId = "send" | "gather" | "recap" | "events";

export const sourceStreamTimeline = defineTimeline<
  SourceStreamId,
  { sendAt?: number }
>(({ sendAt = 24 }) => {
  const start = Math.max(0, sendAt);
  return [
    { id: "send", lane: "Window", label: "Send question", start, length: 22 },
    {
      id: "gather",
      lane: "Sources",
      label: "Gather four sources",
      start: start + 10,
      length: 56,
      follows: "send",
    },
    {
      id: "recap",
      lane: "Window",
      label: "Open recap",
      start: start + 62,
      length: 22,
      follows: "gather",
    },
    {
      id: "events",
      lane: "Sources",
      label: "Reveal timeline",
      start: start + 76,
      length: 36,
      follows: "recap",
    },
  ];
});
