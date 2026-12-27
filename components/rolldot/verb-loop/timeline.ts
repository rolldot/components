import { defineTimeline } from "@/lib/rolldot/timeline";

export type VerbLoopId = `swap:${number}`;
export const defaultPhrases = ["spot risks.", "draft briefs.", "plan sprints."];
export const defaultHold = 30;
export const defaultRoll = 18;

export function phrasesOf(phrases?: string[]) {
  const clean = phrases?.map((line) => line.trim()).filter(Boolean);
  return clean?.length ? clean : defaultPhrases;
}

export const verbLoopTimeline = defineTimeline<
  VerbLoopId,
  { phrases?: string[]; hold?: number; roll?: number }
>(({ phrases, hold = defaultHold, roll = defaultRoll }) => {
  const lines = phrasesOf(phrases);
  const pause = Math.max(0, hold);
  const length = Math.max(1, roll);
  // Split the opening phrase's pause across the loop boundary.
  return lines.map((_, i) => ({
    id: `swap:${i}`,
    lane: "Phrases",
    label: lines[(i + 1) % lines.length],
    start: Math.ceil(pause / 2) + i * (pause + length),
    length,
    follows: i > 0 ? `swap:${i - 1}` : undefined,
  }));
});
