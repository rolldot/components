import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type ShipmentTrackingId = "enter" | "travel" | "arrive";
export const shipmentTrackingTimeline = defineTimeline<
  ShipmentTrackingId,
  { timing?: Timing<ShipmentTrackingId> }
>(() => [
  {
    id: "enter",
    label: "Enter",
    start: 0,
    length: 10,
    lane: "Shipment Tracking",
  },
  {
    id: "travel",
    label: "Travel",
    start: 10,
    length: 99,
    lane: "Shipment Tracking",
    follows: "enter",
  },
  {
    id: "arrive",
    label: "Arrive",
    start: 109,
    length: 11,
    lane: "Shipment Tracking",
    follows: "travel",
  },
]);
