import { defineTimeline, type TimelineElement } from "@/lib/rolldot/timeline";

// The camera rests on one spot of every picture in turn and then pulls back to the last one.
// Frames on the 30 fps scene timeline, after `delay` and `speed`.
// The ids are public: a saved `timing` prop refers to them.

export type ScreenshotWalkElementId = `shot:${number}` | "whole";

/** A place in a picture, in parts of its width and height. */
export interface Spot {
  /** 0 is the left edge of the picture, 1 the right one. */
  x: number;
  /** 0 is the top edge of the picture, 1 the bottom one. */
  y: number;
}

/** One picture of the row and what the camera does with it. */
export interface WalkShot {
  /** The picture: a PNG, JPG or WebP in your public folder, `staticFile("dashboard.png")`. Without it the window shows where the picture goes. */
  src?: string;
  /** Where the camera pauses in this picture: `{ x, y }` in parts of the picture, 0 to 1 from the top left. Default: the upper left third. */
  spot?: Spot;
  /** How close the camera goes. 2 shows half the width of the picture. Default: as close as the picture stays sharp and the preview stays smooth, 1.5 in a 16:9 video. */
  zoom?: number;
  /** Seconds the camera stays. Default 1.4. */
  hold?: number;
  /** A short text in the middle of the bar above this picture. */
  title?: string;
}

export interface ScreenshotWalkTimingProps {
  shots?: readonly WalkShot[];
}

/** Where the camera pauses in a picture that names no spot: the upper left third. */
export const DEFAULT_SPOT: Spot = { x: 0.32, y: 0.3 };

/** The row filmed when no pictures are given: three windows that say where yours go. */
export const SAMPLE_SHOTS: readonly WalkShot[] = [
  { spot: { x: 0.3, y: 0.24 } },
  { spot: { x: 0.5, y: 0.76 } },
  { spot: { x: 0.68, y: 0.28 } },
];

/** The most pictures in one row. */
export const MOST = 5;

const FPS = 30;
/** Frames the camera stays with a picture. */
const HOLD = 42;
const HOLD_LEAST = 6;
const HOLD_MOST = 600;
/** Frames the camera takes from one picture to the next. */
const TRAVEL = 48;
/** Frames the camera takes to pull back to the last picture. */
const PULL = 54;
/** Frames the last picture stays. */
const REST = 48;

/** The pictures as the camera visits them. Left out or empty: the sample row. */
export const shotsOf = ({ shots }: ScreenshotWalkTimingProps = {}) => {
  const given = (Array.isArray(shots) ? shots : []).filter(
    (shot) => shot != null && typeof shot === "object",
  );
  return (given.length > 0 ? given : SAMPLE_SHOTS).slice(0, MOST);
};

export const screenshotWalkTimeline = defineTimeline(
  (
    props: ScreenshotWalkTimingProps,
  ): TimelineElement<ScreenshotWalkElementId>[] => {
    const shots = shotsOf(props);
    const elements: TimelineElement<ScreenshotWalkElementId>[] = [];
    let at = 0;
    let previous: ScreenshotWalkElementId | undefined;
    shots.forEach((shot, i) => {
      const id: ScreenshotWalkElementId = `shot:${i}`;
      const travel = i === 0 ? 0 : TRAVEL;
      const hold =
        typeof shot.hold === "number" && Number.isFinite(shot.hold)
          ? Math.min(Math.max(shot.hold * FPS, HOLD_LEAST), HOLD_MOST)
          : HOLD;
      elements.push({
        id,
        lane: "shots",
        label: `Picture ${i + 1}`,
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
      label: "Last picture",
      start: at,
      length: PULL,
      ...(previous ? { follows: previous } : {}),
    });
    return elements;
  },
);

/** Frames (at 30 fps) from the first picture to the end of the rest on the last one, before `delay` and `speed`. */
export function screenshotWalkFrames(props: ScreenshotWalkTimingProps = {}) {
  const elements = screenshotWalkTimeline(props, { length: 0 });
  const end = elements[elements.length - 1];
  return Math.ceil(end.start + end.length + REST);
}
