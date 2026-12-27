import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";

export type SwipeCarouselId = "enter" | "swipe" | "settle" | "tap";

export const swipeCarouselTimeline = defineTimeline<
  SwipeCarouselId,
  { timing?: Timing<SwipeCarouselId> }
>(() => [
  { id: "enter", label: "Enter", start: 0, length: 29, lane: "Swipe Carousel" },
  {
    id: "swipe",
    label: "Swipe",
    start: 29,
    length: 39,
    lane: "Swipe Carousel",
    follows: "enter",
  },
  {
    id: "settle",
    label: "Settle",
    start: 68,
    length: 19,
    lane: "Swipe Carousel",
    follows: "swipe",
  },
  {
    id: "tap",
    label: "Tap",
    start: 87,
    length: 33,
    lane: "Swipe Carousel",
    follows: "settle",
  },
]);
