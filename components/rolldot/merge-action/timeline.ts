import { defineTimeline, type TimelineElement } from "@/lib/rolldot/timeline";

export const mergeActionDefaults = [
  "Safari hangs when I tap Pay.",
  "Checkout is stuck on my iPhone.",
  "Can’t finish my order in Safari.",
];
export type MergeActionId = "inbox" | "pointer" | "merge" | `row:${number}`;

export const mergeActionTimeline = defineTimeline<
  MergeActionId,
  { reports?: string[] }
>(({ reports = mergeActionDefaults }) => {
  const n = Math.max(1, Math.min(5, reports.length));
  const events: TimelineElement<MergeActionId>[] = [];
  events.push({
    id: "inbox",
    lane: "Inbox",
    label: "Open",
    start: 0,
    length: 22,
  });
  for (let i = 0; i < n; i++)
    events.push({
      id: `row:${i}`,
      lane: "Selection",
      label: reports[i] || "Report",
      start: 18 + i * 9,
      length: 11,
    });
  events.push({
    id: "pointer",
    lane: "Action",
    label: "Click",
    start: 61,
    length: 23,
  });
  events.push({
    id: "merge",
    lane: "Inbox",
    label: "Combine",
    start: 85,
    length: 31,
  });
  return events;
});
