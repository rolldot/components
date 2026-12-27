import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type CashFlowId = "opening" | "inflow" | "expense";
export const cashFlowTimeline = defineTimeline<
  CashFlowId,
  { timing?: Timing<CashFlowId> }
>(() => [
  { id: "opening", lane: "Cash Flow", label: "Opening", start: 0, length: 29 },
  {
    id: "inflow",
    lane: "Cash Flow",
    label: "Inflow",
    start: 29,
    length: 47,
    follows: "opening",
  },
  {
    id: "expense",
    lane: "Cash Flow",
    label: "Expense",
    start: 76,
    length: 33,
    follows: "inflow",
  },
]);
