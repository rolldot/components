import { defineTimeline } from "@/lib/rolldot/timeline";

export type SmartInputId = "typing" | "submit";

export const smartInputTimeline = defineTimeline<
  SmartInputId,
  {
    typeAt?: number;
    finishAt?: number;
    submitAt?: number;
  }
>(({ typeAt = 12, finishAt = 84, submitAt = 102 }) => {
  const start = Math.max(0, typeAt);
  const end = Math.max(start + 1, finishAt);
  return [
    { id: "typing", lane: "Prompt", label: "Type", start, length: end - start },
    {
      id: "submit",
      lane: "Prompt",
      label: "Send",
      start: Math.max(end, submitAt),
      length: 16,
      follows: "typing",
    },
  ];
});
