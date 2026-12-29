import { SCENE_FPS } from "@/lib/rolldot/frame-rate";

/** Seconds the scene takes at speed 1. */
export const OPENING_LINE_SECONDS = 4.4;

/** What you see without `lines`. Write your own before you publish. */
export const openingLineSample = {
  lines: ["Nine days to close the books.", "Now it takes two."],
  highlight: "two",
} as const;

/** How long the scene needs, in seconds: `durationInFrames={Math.ceil(openingLineSeconds(props) * fps)}`. */
export const openingLineSeconds = ({
  delay = 0,
  speed = 1,
}: {
  delay?: number;
  speed?: number;
} = {}) => delay / SCENE_FPS + OPENING_LINE_SECONDS / speed;
