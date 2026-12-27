import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";

export type PlanSwitcherId = "enter" | "select" | "price" | "savings";

export const planSwitcherTimeline = defineTimeline<
  PlanSwitcherId,
  { timing?: Timing<PlanSwitcherId> }
>(() => [
  { id: "enter", lane: "Plan", label: "Reveal", start: 0, length: 26 },
  {
    id: "select",
    lane: "Plan",
    label: "Choose annual",
    start: 26,
    length: 33,
    follows: "enter",
  },
  {
    id: "price",
    lane: "Plan",
    label: "Roll price",
    start: 59,
    length: 34,
    follows: "select",
  },
  {
    id: "savings",
    lane: "Plan",
    label: "Show savings",
    start: 93,
    length: 24,
    follows: "price",
  },
]);
