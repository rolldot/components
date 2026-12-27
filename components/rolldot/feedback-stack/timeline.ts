import { defineTimeline, type TimelineElement } from "@/lib/rolldot/timeline";

export const feedbackStackDefaults = [
  "Safari hangs when I tap Pay.",
  "Checkout is stuck on my iPhone.",
  "Can’t finish my order in Safari.",
];
export type FeedbackStackId = "heading" | "fold" | `card:${number}`;

export const feedbackStackTimeline = defineTimeline<
  FeedbackStackId,
  { reports?: string[] }
>(({ reports = feedbackStackDefaults }) => {
  const n = Math.max(1, Math.min(5, reports.length));
  const events: TimelineElement<FeedbackStackId>[] = [];
  events.push({
    id: "heading",
    lane: "Title",
    label: "Reveal",
    start: 0,
    length: 21,
  });
  for (let i = 0; i < n; i++)
    events.push({
      id: `card:${i}`,
      lane: "Reports",
      label: reports[i] || "Report",
      start: 10 + i * 13,
      length: 22,
    });
  events.push({
    id: "fold",
    lane: "Stack",
    label: "Fold cards",
    start: 100,
    length: 24,
  });
  return events;
});
