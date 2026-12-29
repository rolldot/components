import { defineTimeline, type TimelineElement } from "@/lib/rolldot/timeline";

// The camera rests on every spot in turn and then pulls back to the whole picture.
// Frames on the 30 fps scene timeline, after `delay` and `speed`.
// The ids are public: a saved `timing` prop refers to them.

export type ScreenshotMoveElementId = `spot:${number}` | "whole";

/** A place in the picture, in parts of its width and height. */
export interface Spot {
  /** 0 is the left edge of the picture, 1 the right one. */
  x: number;
  /** 0 is the top edge of the picture, 1 the bottom one. */
  y: number;
  /** How close the camera goes. 2 shows half the width of the picture. Default: as close as the picture stays sharp, 2 at most. */
  zoom?: number;
  /** Seconds the camera stays. Default 1.4. */
  hold?: number;
}

export interface ScreenshotMoveTimingProps {
  spots?: readonly Spot[];
}

/** Where the camera goes when no spots are given: the heading, the middle, the action at the bottom right. */
export const SAMPLE_SPOTS: readonly Spot[] = [
  { x: 0.3, y: 0.14 },
  { x: 0.4, y: 0.48 },
  { x: 0.6, y: 0.8 },
];

/** The detail a move without spots starts on. */
export const CALM_START: Spot = { x: 0.32, y: 0.3 };

const FPS = 30;
/** Frames the camera stays with a spot. */
const HOLD = 42;
const HOLD_LEAST = 6;
const HOLD_MOST = 600;
/** Frames the camera takes from one spot to the next. */
const TRAVEL = 34;
/** Frames the camera takes to pull back to the whole picture, after spots and without any. */
const PULL = 54;
const CALM_PULL = 80;
/** Frames a move without spots stays on its detail first. */
const CALM_WAIT = 20;
/** Frames the whole picture stays. */
const REST = 48;

/** The spots as the camera visits them. Left out: the sample spots. An empty list: none. */
export const spotsOf = ({ spots }: ScreenshotMoveTimingProps = {}) =>
  (spots ?? SAMPLE_SPOTS).filter(
    (spot) => Number.isFinite(spot?.x) && Number.isFinite(spot?.y),
  );

export const screenshotMoveTimeline = defineTimeline(
  (
    props: ScreenshotMoveTimingProps,
  ): TimelineElement<ScreenshotMoveElementId>[] => {
    const spots = spotsOf(props);
    const elements: TimelineElement<ScreenshotMoveElementId>[] = [];
    let at = 0;
    let previous: ScreenshotMoveElementId | undefined;
    spots.forEach((spot, i) => {
      const id: ScreenshotMoveElementId = `spot:${i}`;
      const travel = i === 0 ? 0 : TRAVEL;
      const hold =
        typeof spot.hold === "number" && Number.isFinite(spot.hold)
          ? Math.min(Math.max(spot.hold * FPS, HOLD_LEAST), HOLD_MOST)
          : HOLD;
      elements.push({
        id,
        lane: "spots",
        label: `Spot ${i + 1}`,
        start: at,
        length: travel + hold,
        ...(previous ? { follows: previous } : {}),
        beats: { travel },
      });
      previous = id;
      at += travel + hold;
    });
    elements.push({
      id: "whole",
      lane: "whole",
      label: "Whole picture",
      start: spots.length > 0 ? at : CALM_WAIT,
      length: spots.length > 0 ? PULL : CALM_PULL,
      ...(previous ? { follows: previous } : {}),
    });
    return elements;
  },
);

/** Frames (at 30 fps) from the first picture to the end of the rest on the whole picture, before `delay` and `speed`. */
export function screenshotMoveFrames(props: ScreenshotMoveTimingProps = {}) {
  const elements = screenshotMoveTimeline(props, { length: 0 });
  const end = elements[elements.length - 1];
  return Math.ceil(end.start + end.length + REST);
}
