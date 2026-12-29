/** The camera over the plate, and where things on the plate land in the picture. */
import type { P2 } from "./map";

export type P3 = readonly [number, number, number];
export type Camera = {
  /** The place it looks at, in plate units, and how much of the plate fits across the picture there. */
  on: P3;
  wide: number;
  /** Degrees: around the plate, and down from straight above. */
  turn: number;
  tilt: number;
  /** Field of view across, in degrees. */
  fov: number;
};
export type Eye = {
  pos: P3;
  x: P3;
  y: P3;
  /** Into the picture. */
  z: P3;
  /** Half the picture across at distance 1. */
  tan: number;
  dist: number;
};

export const RAD = Math.PI / 180;
export const TAU = 2 * Math.PI;
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: P3, b: P3): P3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const mix3 = (a: P3, b: P3, k: number): P3 => [
  mix(a[0], b[0], k),
  mix(a[1], b[1], k),
  mix(a[2], b[2], k),
];

export const eyeOf = (c: Camera): Eye => {
  const [t, l] = [c.turn * RAD, c.tilt * RAD];
  const back: P3 = [
    Math.sin(l) * Math.sin(t),
    -Math.sin(l) * Math.cos(t),
    Math.cos(l),
  ];
  const x: P3 = [Math.cos(t), Math.sin(t), 0];
  const tan = Math.tan((c.fov * RAD) / 2);
  const dist = c.wide / 2 / tan;
  return {
    pos: [
      c.on[0] + back[0] * dist,
      c.on[1] + back[1] * dist,
      c.on[2] + back[2] * dist,
    ],
    x,
    y: cross(back, x),
    z: [-back[0], -back[1], -back[2]],
    tan,
    dist,
  };
};

/** Distance along the view. */
export const depthOf = (eye: Eye, p: P3) =>
  dot([p[0] - eye.pos[0], p[1] - eye.pos[1], p[2] - eye.pos[2]], eye.z);

/** Places in the picture. The middle is (0, 0), y points up, and `width` is what the picture measures across. */
export const lensOf =
  (eye: Eye, width: number) =>
  (p: P3): P2 => {
    const v: P3 = [p[0] - eye.pos[0], p[1] - eye.pos[1], p[2] - eye.pos[2]];
    const d = Math.max(1e-4, dot(v, eye.z)) * eye.tan;
    return [
      ((dot(v, eye.x) / d) * width) / 2,
      ((dot(v, eye.y) / d) * width) / 2,
    ];
  };

/* --------------------------------------------------------------- flat shapes */

const toSegment = (p: P2, a: P2, b: P2) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const k = clamp(
    ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1),
  );
  return Math.hypot(p[0] - a[0] - dx * k, p[1] - a[1] - dy * k);
};
const side = (a: P2, b: P2, p: P2) =>
  (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
const crossing = (a: P2, b: P2, c: P2, d: P2) =>
  side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
/** Whether a point lies in a convex shape. */
const within = (p: P2, shape: readonly P2[]) => {
  const s = shape.map((a, i) => side(a, shape[(i + 1) % shape.length], p));
  return s.every((v) => v >= 0) || s.every((v) => v <= 0);
};

/** Free space between a convex shape and a line. 0 when they touch or cover each other. */
export const gapToLine = (shape: readonly P2[], a: P2, b: P2) => {
  if (within(a, shape) || within(b, shape)) return 0;
  let gap = Number.POSITIVE_INFINITY;
  shape.forEach((p, i) => {
    const q = shape[(i + 1) % shape.length];
    if (crossing(p, q, a, b)) gap = 0;
    gap = Math.min(
      gap,
      toSegment(p, a, b),
      toSegment(a, p, q),
      toSegment(b, p, q),
    );
  });
  return gap;
};
/** Free space between two convex shapes. 0 when they touch or cover each other. */
export const gapToShape = (a: readonly P2[], b: readonly P2[]) => {
  if (within(a[0], b) || within(b[0], a)) return 0;
  return Math.min(...b.map((p, i) => gapToLine(a, p, b[(i + 1) % b.length])));
};
