import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type SmartphoneMockupId = "enter" | "orbit" | "settle";
export const smartphoneMockupTimeline = defineTimeline<
  SmartphoneMockupId,
  { timing?: Timing<SmartphoneMockupId> }
>(() => [
  {
    id: "enter",
    label: "Enter",
    start: 0,
    length: 35,
    lane: "Smartphone Mockup",
  },
  {
    id: "orbit",
    label: "Orbit",
    start: 35,
    length: 60,
    lane: "Smartphone Mockup",
    follows: "enter",
  },
  {
    id: "settle",
    label: "Settle",
    start: 95,
    length: 25,
    lane: "Smartphone Mockup",
    follows: "orbit",
  },
]);
