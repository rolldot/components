import { defineTimeline, resolve, type Timing } from "@/lib/rolldot/timeline";

export type TargetTrackerId = "sweep";

export const targetTrackerTimeline = defineTimeline<
  TargetTrackerId,
  { duration?: number }
>(({ duration = 60 }) => [
  {
    id: "sweep",
    lane: "Goal",
    label: "Update progress",
    start: 0,
    length: Math.max(1, duration),
  },
]);

/** The props that decide how long the scene takes. */
export type TargetTrackerTimingProps = {
  duration?: number;
  timing?: Timing<TargetTrackerId>;
  inline?: boolean;
  background?: string;
};

/** Inline or over a picture of your own it is the flat card. */
export const isFlat = (props: TargetTrackerTimingProps) =>
  Boolean(props.inline) || props.background === "transparent";

/** Frames (at 30 fps) from the first picture to the end of the rest on the last amount, before `delay` and `speed`. */
export function targetTrackerFrames(props: TargetTrackerTimingProps = {}) {
  const sweep = resolve(
    targetTrackerTimeline(props, { length: 0 }),
    props.timing,
  ).get("sweep");
  // The glass calms down for two seconds. On the flat card nothing moves any more.
  return Math.ceil(Math.max(0, sweep.end) + (isFlat(props) ? 25 : 60));
}
