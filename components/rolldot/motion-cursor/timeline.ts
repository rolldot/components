import { defineTimeline, type TimelineElement } from "@/lib/rolldot/timeline";
export type MotionCursorId = `point:${number}`;

export interface MotionPoint {
  /** Local frame in 30 fps units. Coordinates are relative to the positioned parent. */
  frame: number;
  x: number;
  y: number;
  click?: boolean;
  /** Perpendicular offset as a fraction of this leg, positive or negative. */
  bend?: number;
}
export function cursorPoints({
  path,
  clickAt = 48,
  demo = !path,
}: {
  path?: readonly MotionPoint[];
  clickAt?: number;
  demo?: boolean;
}): MotionPoint[] {
  if (path?.length) return [...path].sort((a, b) => a.frame - b.frame);
  const end = Math.max(2, clickAt);
  // Land in the lower right padding, clear of the confirmation label.
  const target = demo ? { x: 65, y: 54 } : { x: 58, y: 52 };
  return [
    { frame: 0, x: 24, y: 78 },
    { frame: end - 5 > 0 ? end - 5 : end * 0.8, ...target, bend: -0.19 },
    { frame: end, ...target, click: true },
    { frame: end + (demo ? 9 : 19), ...target },
    { frame: end + (demo ? 37 : 43), x: 73, y: 71, bend: 0.09 },
  ];
}

export const motionCursorTimeline = defineTimeline<
  MotionCursorId,
  { path?: readonly MotionPoint[]; clickAt?: number; demo?: boolean }
>((props) => {
  const events: TimelineElement<MotionCursorId>[] = [];

  cursorPoints(props).forEach(({ frame, click }, i) => {
    events.push({
      id: `point:${i}`,
      lane: "Pointer",
      label: click ? "Click" : "Move",
      start: frame,
      length: click ? 16 : 0,
    });
  });

  return events;
});
