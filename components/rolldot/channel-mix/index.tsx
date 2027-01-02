"use client";

import {
  type ProductMotionProps,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { ChannelMixCard, filled } from "./card";
import { Bar } from "./scene";
import { type ChannelMixId, channelMixTimeline } from "./timeline";

export { channelMixFrames } from "./timeline";

export interface ChannelMixProps extends ProductMotionProps {
  /** Draws only the flat card, without the bar of soap, to place it in your own layout. */
  inline?: boolean;
  /** Three starting amounts, as an array or comma-separated text. Negative or invalid entries count as 0. */
  previous?: number[] | string;
  /** Three end amounts, as an array or comma-separated text. Negative or invalid entries count as 0. */
  values?: number[] | string;
  /** Names of the three channels. Missing names are filled in, and more than three are ignored. */
  labels?: string[];
  /** Text before each amount, such as a currency sign. */
  prefix?: string;
  /** Heading. In the scene it is engraved in the front of the bench. */
  title?: string;
  /** Time for the amounts to change from previous to values, in frames at 30 fps. */
  duration?: number;
  /** Moves, trims or stretches single parts: "distribution". */
  timing?: Timing<ChannelMixId>;
}

/** The scene of its own: a bar of soap that is cut into the new shares. */
const Alone = (props: ReturnType<typeof filled>) => {
  const scene = useProductMotion(props);
  const change = useTimeline(
    channelMixTimeline,
    props,
    scene.length,
    props.timing,
  ).get("distribution");
  return (
    <Bar
      frame={scene.frame}
      from={change.start}
      length={change.length}
      speed={props.speed}
      previous={props.previous}
      values={props.values}
      labels={props.labels}
      title={props.title}
      prefix={props.prefix}
      accent={props.accent}
      theme={props.theme === "light" ? "light" : "dark"}
      ink={props.ink}
      background={props.background}
      fontFamily={props.fontFamily}
      scale={props.scale}
    />
  );
};

export function ChannelMix(given: ChannelMixProps) {
  const props = filled(given);
  // In a layout of your own, or over a picture, there is no room for a bench.
  return props.inline || props.background === "transparent" ? (
    <ChannelMixCard {...props} />
  ) : (
    <Alone {...props} />
  );
}
