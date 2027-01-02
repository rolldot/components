import { defineTimeline, resolve, type Timing } from "@/lib/rolldot/timeline";

export const defaultLabels = ["01", "06", "11", "16", "21", "26", "31"];

export const trendCompareTimeline = defineTimeline<
  "trace",
  { duration?: number; currentLabel?: string }
>(({ duration = 105, currentLabel = "Mar" }) => [
  {
    id: "trace",
    lane: "Revenue",
    label: currentLabel,
    start: 0,
    length: Math.max(1, duration),
  },
]);

/** The props that decide how long the scene takes. */
export type TrendCompareTimingProps = {
  duration?: number;
  timing?: Timing<"trace">;
  inline?: boolean;
  background?: string;
};

/** Frames the finished picture stays: the neon with its amount, and the flat card. */
const REST = 50;
const CARD_REST = 25;

/** Frames (at 30 fps) until the line is drawn and has stood for a while, before `delay` and `speed`. */
export function trendCompareFrames(props: TrendCompareTimingProps = {}) {
  const { end } = resolve(
    trendCompareTimeline(props, { length: 0 }),
    props.timing,
  ).get("trace");
  const flat = props.inline || props.background === "transparent";
  return Math.ceil(Math.max(0, end) + (flat ? CARD_REST : REST));
}
