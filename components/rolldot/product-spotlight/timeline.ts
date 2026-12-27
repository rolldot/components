import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type ProductSpotlightId = "pullback" | "reveal" | "drift";
export const productSpotlightTimeline = defineTimeline<
  ProductSpotlightId,
  { timing?: Timing<ProductSpotlightId> }
>(() => [
  {
    id: "pullback",
    label: "Pullback",
    start: 0,
    length: 18,
    lane: "Product Spotlight",
  },
  {
    id: "reveal",
    label: "Reveal",
    start: 18,
    length: 54,
    lane: "Product Spotlight",
    follows: "pullback",
  },
  {
    id: "drift",
    label: "Drift",
    start: 72,
    length: 48,
    lane: "Product Spotlight",
    follows: "reveal",
  },
]);
