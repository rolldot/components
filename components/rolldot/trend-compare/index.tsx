"use client";

import {
  type ProductMotionProps,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { filled, formatOf, TrendCompareCard } from "./card";
import { axis } from "./curve";
import { Neon } from "./neon";
import { trendCompareTimeline } from "./timeline";

export { trendCompareFrames } from "./timeline";

export interface TrendCompareProps extends ProductMotionProps {
  /** Draws only the flat card, without the wall and its neon, to place it in your own layout. */
  inline?: boolean;
  /** Numbers of the accent line that lights up, as an array or comma-separated text. Empty shows example data. */
  current?: number[] | string;
  /** Numbers of the pale line shown from the start, as an array or comma-separated text. Empty shows example data. */
  previous?: number[] | string;
  /** Texts along the horizontal axis, spread evenly. They are not tied to the data points. */
  labels?: string[];
  /** Heading. In the scene it stands on the transformer. */
  title?: string;
  /** Text before the axis values and the amount, such as a currency sign. */
  prefix?: string;
  /** Legend name of the accent line. */
  currentLabel?: string;
  /** Legend name of the pale line. */
  previousLabel?: string;
  /** Time until the accent line and the amount burn, in frames at 30 fps. */
  duration?: number;
  /** Moves, trims or stretches single parts: "trace". */
  timing?: Timing<"trace">;
}

/** The scene of its own: two bent neon tubes on a concrete wall. */
const Alone = (props: ReturnType<typeof filled>) => {
  const { current, previous, prefix } = props;
  const scene = useProductMotion({
    ...props,
    ink: props.ink ?? (props.theme === "light" ? "#191919" : "#fafafa"),
  });
  const run = useTimeline(
    trendCompareTimeline,
    props,
    scene.length,
    props.timing,
  ).get("trace");
  const { digits, format } = formatOf(current, prefix);
  const { ticks } = axis([...current, ...previous], 0, 1);
  // The number keeps two digits that count, and no two lines of the axis read the same.
  const last = current[current.length - 1];
  const small = 1 - Math.floor(Math.log10(Math.abs(last)));
  const exact = digits && Math.min(8, Math.max(digits, small));
  const apart = [5, 6, 7, 8, 9, 10, 11].find(
    (n) => new Set(ticks.map((v) => format(v, true, n))).size === ticks.length,
  );
  return (
    <Neon
      scene={scene}
      trace={run}
      fontFamily={props.fontFamily}
      current={current}
      previous={previous}
      labels={props.labels}
      title={props.title}
      names={[props.currentLabel, props.previousLabel]}
      value={format(last, false, exact)}
      tick={(v) => format(v, true, apart)}
    />
  );
};

export function TrendCompare(given: TrendCompareProps) {
  const props = filled(given);
  // In a layout of your own, or over a picture, there is no room for a wall.
  return props.inline || props.background === "transparent" ? (
    <TrendCompareCard {...given} />
  ) : (
    <Alone {...props} />
  );
}
