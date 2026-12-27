import { defineTimeline } from "@/lib/rolldot/timeline";

export type AIComposerId = "prompt" | "attachment" | "model" | "submit";

export const aiComposerTimeline = defineTimeline<
  AIComposerId,
  { submitAt?: number }
>(({ submitAt = 96 }) => {
  const send = Math.max(0, submitAt);
  const pace = Math.min(1, send / 75);
  return [
    {
      id: "prompt",
      lane: "Input",
      label: "Enter prompt",
      start: 3 * pace,
      length: 48 * pace,
    },
    {
      id: "attachment",
      lane: "Toolbar",
      label: "Attach file",
      start: 15 * pace,
      length: 16 * pace,
    },
    {
      id: "model",
      lane: "Toolbar",
      label: "Select model",
      start: 53 * pace,
      length: 18 * pace,
      follows: "prompt",
    },
    {
      id: "submit",
      lane: "Send",
      label: "Send prompt",
      start: send,
      length: 18,
    },
  ];
});
