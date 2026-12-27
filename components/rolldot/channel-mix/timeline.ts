import { defineTimeline } from "@/lib/rolldot/timeline";

export type ChannelMixId = "distribution";

export const defaultLabels = ["Direct", "Organic", "Partners"];

export const channelMixTimeline = defineTimeline<
  ChannelMixId,
  { duration?: number }
>(({ duration = 60 }) => [
  {
    id: "distribution",
    lane: "Revenue",
    label: "Update channel shares",
    start: 0,
    length: Math.max(1, duration),
  },
]);
