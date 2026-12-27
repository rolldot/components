import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type StorefrontId = "enter" | "focus" | "click";
export const storefrontTimeline = defineTimeline<
  StorefrontId,
  { timing?: Timing<StorefrontId> }
>(() => [
  { id: "enter", label: "Enter", start: 0, length: 26, lane: "Storefront" },
  {
    id: "focus",
    label: "Focus",
    start: 26,
    length: 62,
    lane: "Storefront",
    follows: "enter",
  },
  {
    id: "click",
    label: "Click",
    start: 88,
    length: 32,
    lane: "Storefront",
    follows: "focus",
  },
]);
