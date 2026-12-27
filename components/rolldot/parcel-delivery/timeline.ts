import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type ParcelDeliveryId = "drop" | "fold" | "label" | "exit";
export const parcelDeliveryTimeline = defineTimeline<
  ParcelDeliveryId,
  { timing?: Timing<ParcelDeliveryId> }
>(() => [
  { id: "drop", label: "Drop", start: 0, length: 24, lane: "Parcel Delivery" },
  {
    id: "fold",
    label: "Fold",
    start: 24,
    length: 37,
    lane: "Parcel Delivery",
    follows: "drop",
  },
  {
    id: "label",
    label: "Label",
    start: 61,
    length: 40,
    lane: "Parcel Delivery",
    follows: "fold",
  },
  {
    id: "exit",
    label: "Exit",
    start: 101,
    length: 19,
    lane: "Parcel Delivery",
    follows: "label",
  },
]);
