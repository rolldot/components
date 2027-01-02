"use client";

import {
  type ProductMotionProps,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { wayAt } from "./action";
import { compact, filled, readingOf, TargetTrackerCard, whole } from "./card";
import { Glass } from "./glass";
import {
  isFlat,
  type TargetTrackerId,
  targetTrackerTimeline,
} from "./timeline";

export { targetTrackerFrames } from "./timeline";

export interface TargetTrackerProps extends ProductMotionProps {
  /** Draws only the flat card, without the glass, to place it in your own layout. */
  inline?: boolean;
  /** Amount where the progress starts. The scene shows it as percent of the target, not as a number. */
  from?: number;
  /** Amount where the progress ends. Above the target the percent goes past 100, and a lot more than the target makes the glass run over. */
  to?: number;
  /** Goal amount that equals 100 percent, at the line on the glass. Rounded, at least 1. */
  target?: number;
  /** Text before the target and the remaining amount, such as a currency sign. */
  prefix?: string;
  /** Heading above the line on the glass, or in the top left of the flat card. */
  label?: string;
  /** Time to get from the start to the end amount, in frames at 30 fps. */
  duration?: number;
  /** Moves, trims or stretches single parts: "sweep". */
  timing?: Timing<TargetTrackerId>;
}

/** The scene of its own: the goal is a line on a heavy glass, and the glass fills up to it. */
function Alone(props: ReturnType<typeof filled>) {
  const { from, to, target, prefix, label } = props;
  const scene = useProductMotion({
    ...props,
    ink: props.ink ?? (props.theme !== "light" ? "#fafafa" : "#191919"),
  });
  const sweep = useTimeline(
    targetTrackerTimeline,
    props,
    scene.length,
    props.timing,
  ).get("sweep");
  const reading = (value: number) => readingOf(value, target, prefix);
  const [start, end] = [from, to].map((v) => Math.max(0, Math.round(v)));
  const way = wayAt(scene.frame - sweep.start, sweep.length, end < start);
  const [now, last] = [start + (end - start) * way, end].map(reading);
  const rest = (r: typeof now) =>
    r.gap === 0 ? "Goal reached" : `${r.amount} ${r.side}`;
  // The longest text may come along on the way: 9,300% is wider than 10K%.
  const steps = Array.from({ length: 33 }, (_, i) => i / 32);
  const along = [
    ...steps.map((p) => start + (end - start) * p),
    ...[target - 999999, target + 999999, target * 99.99].filter(
      (v) => v > Math.min(start, end) && v < Math.max(start, end),
    ),
  ].map(reading);
  const longest = (texts: string[]) =>
    texts.reduce((a, b) => (b.length > a.length ? b : a)).replace(/\d/g, "0");
  return (
    <Glass
      scene={scene}
      sweep={sweep}
      speed={props.speed}
      from={start / target}
      to={end / target}
      label={label}
      goals={[prefix + whole.format(target), prefix + compact.format(target)]}
      percent={`${now.digits}%`}
      rest={rest(now)}
      widest={{
        percent: `${longest(along.map((r) => r.digits))}%`,
        rest: longest(along.map(rest)),
      }}
      last={{ percent: `${last.digits}%`, rest: rest(last) }}
    />
  );
}

export function TargetTracker(given: TargetTrackerProps) {
  const props = filled(given);
  // In a layout of your own, or over a picture, there is no room for a glass.
  return isFlat(props) ? (
    <TargetTrackerCard {...props} />
  ) : (
    <Alone {...props} />
  );
}
