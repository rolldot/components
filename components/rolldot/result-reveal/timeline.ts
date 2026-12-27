import { defineTimeline } from "@/lib/rolldot/timeline";

export type ResultRevealId = `row:${number}` | "content";

export const defaultNames = ["Tarnbridge", "Corbrae", "Halden Labs"];
export const defaultReasons = [
  "41% fewer reports",
  "Two unused seats",
  "No sign-ins for 19 days",
];

export const resultRevealTimeline = defineTimeline<
  ResultRevealId,
  { names?: string[]; revealAt?: number; children?: unknown }
>(({ names, revealAt = 30, children }) => {
  const start = Math.max(0, revealAt);
  if (children != null)
    return [
      { id: "content", lane: "Results", label: "Content", start, length: 24 },
    ];
  const rows = names?.length ? names.slice(0, 3) : defaultNames;
  return rows.map((label, index) => ({
    id: `row:${index}` as const,
    lane: "Results",
    label,
    start: start + index * 10,
    length: 24,
    follows: index ? (`row:${index - 1}` as const) : undefined,
  }));
});
