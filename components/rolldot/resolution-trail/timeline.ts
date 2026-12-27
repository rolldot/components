import { defineTimeline } from "@/lib/rolldot/timeline";

export type ResolutionTrailId = "inspect" | "patch" | "verify" | "resolve";

export const resolutionTrailTimeline = defineTimeline<
  ResolutionTrailId,
  unknown
>(() => [
  {
    id: "inspect",
    lane: "Issue",
    label: "Inspect source",
    start: 16,
    length: 22,
  },
  {
    id: "patch",
    lane: "Source",
    label: "Compare lines",
    start: 46,
    length: 22,
    follows: "inspect",
  },
  {
    id: "verify",
    lane: "Checks",
    label: "Run tests",
    start: 72,
    length: 32,
    follows: "patch",
  },
  {
    id: "resolve",
    lane: "Issue",
    label: "Mark resolved",
    start: 104,
    length: 16,
    follows: "verify",
  },
]);
