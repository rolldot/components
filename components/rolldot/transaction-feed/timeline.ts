import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type TransactionFeedId = "enter" | "focus" | "click" | "finish";
export const transactionFeedTimeline = defineTimeline<
  TransactionFeedId,
  { timing?: Timing<TransactionFeedId> }
>(() => [
  {
    id: "enter",
    lane: "Transaction Feed",
    label: "Enter",
    start: 0,
    length: 32,
  },
  {
    id: "focus",
    lane: "Transaction Feed",
    label: "Focus",
    start: 32,
    length: 44,
    follows: "enter",
  },
  {
    id: "click",
    lane: "Transaction Feed",
    label: "Click",
    start: 76,
    length: 13,
    follows: "focus",
  },
  {
    id: "finish",
    lane: "Transaction Feed",
    label: "Finish",
    start: 89,
    length: 20,
    follows: "click",
  },
]);
