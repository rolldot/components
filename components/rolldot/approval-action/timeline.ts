import { defineTimeline } from "@/lib/rolldot/timeline";

export type ApprovalActionId = "click" | "result";
export const defaultRecipients = [
  "Maya Lindqvist",
  "Daniel Reyes",
  "Priya Raman",
];
export const defaultClickAt = 60;

export const approvalActionTimeline = defineTimeline<
  ApprovalActionId,
  { clickAt?: number }
>(({ clickAt = defaultClickAt }) => {
  const start = Math.max(0, clickAt);
  return [
    { id: "click", lane: "Decision", label: "Press button", start, length: 6 },
    {
      id: "result",
      lane: "Decision",
      label: "Show receipt",
      start: start + 6,
      length: 14,
      follows: "click",
    },
  ];
});
