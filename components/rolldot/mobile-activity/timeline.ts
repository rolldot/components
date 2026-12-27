import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type MobileActivityId = "enter" | "progress" | "exit";
export const mobileActivityTimeline = defineTimeline<
  MobileActivityId,
  { timing?: Timing<MobileActivityId> }
>(() => [
  {
    id: "enter",
    label: "Enter",
    start: 0,
    length: 29,
    lane: "Mobile Activity",
  },
  {
    id: "progress",
    label: "Progress",
    start: 29,
    length: 59,
    lane: "Mobile Activity",
    follows: "enter",
  },
  {
    id: "exit",
    label: "Exit",
    start: 88,
    length: 32,
    lane: "Mobile Activity",
    follows: "progress",
  },
]);
