import { defineTimeline } from "@/lib/rolldot/timeline";

export const planSteps = [
  "Collect trial events",
  "Calculate activation",
  "Draft the report",
  "Compare plans",
];
export type AdaptivePlanId =
  | "send"
  | "insert"
  | "measure"
  | "draft"
  | "compare"
  | "open"
  | "bars";

export const adaptivePlanTimeline = defineTimeline<
  AdaptivePlanId,
  { steps?: string[] }
>(({ steps = planSteps }) => [
  { id: "send", lane: "Prompt", label: "Send follow-up", start: 6, length: 18 },
  {
    id: "insert",
    lane: "Plan",
    label: "Add a step",
    start: 27,
    length: 19,
    follows: "send",
  },
  {
    id: "measure",
    lane: "Plan",
    label: steps[1] || planSteps[1],
    start: 49,
    length: 11,
    follows: "insert",
  },
  {
    id: "draft",
    lane: "Plan",
    label: steps[2] || planSteps[2],
    start: 65,
    length: 11,
    follows: "measure",
  },
  {
    id: "compare",
    lane: "Plan",
    label: steps[3] || planSteps[3],
    start: 81,
    length: 11,
    follows: "draft",
  },
  {
    id: "open",
    lane: "Document",
    label: "Open report",
    start: 86,
    length: 29,
    follows: "compare",
  },
  {
    id: "bars",
    lane: "Chart",
    label: "Draw comparison",
    start: 105,
    length: 25,
    follows: "open",
  },
]);
