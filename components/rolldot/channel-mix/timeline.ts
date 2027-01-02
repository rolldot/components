import { defineTimeline, resolve, type Timing } from "@/lib/rolldot/timeline";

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

/** The props that decide how long the scene takes. */
export type ChannelMixTimingProps = {
  duration?: number;
  timing?: Timing<ChannelMixId>;
};

/** Frames the new shares stay after the change. */
const REST = 60;

/** Frames (at 30 fps) from the old shares to the end of the rest on the new ones, before `delay` and `speed`. */
export function channelMixFrames(props: ChannelMixTimingProps = {}) {
  const change = resolve(
    channelMixTimeline(props, { length: 0 }),
    props.timing,
  ).get("distribution");
  return Math.ceil(Math.max(0, change.end) + REST);
}
