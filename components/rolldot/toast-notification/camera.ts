import { FRONT, timesFor } from "./action";
import type { Lens } from "./film";
import { add, basis, clamp, dot, mix, mix3, mul, sub, type V3 } from "./math";
import { type Size, slotAt } from "./plan";

/** Where the camera stands: round the point it looks at, so many radians to the right and up, so far away. */
type View = { to: V3; yaw: number; pitch: number; far: number; angle: number };
type Frame = readonly [
  left: number,
  right: number,
  bottom: number,
  top: number,
];

const eyeOf = ({ to, yaw, pitch, far }: View): V3 =>
  add(to, [
    far * Math.sin(yaw) * Math.cos(pitch),
    far * Math.sin(pitch),
    far * Math.cos(yaw) * Math.cos(pitch),
  ]);

/** The nearest place from which all points lie within the frame, given in halves of the picture from -1 to 1. */
const fit = (
  points: readonly V3[],
  aim: { yaw: number; pitch: number; angle: number },
  [l, r, b, t]: Frame,
  aspect: number,
): View => {
  const view: View = { ...aim, to: [0, 1, 0], far: 9 };
  const tan = Math.tan((aim.angle * Math.PI) / 360);
  for (let k = 0; k < 40; k++) {
    const eye = eyeOf(view);
    const axes = basis(eye, view.to);
    let [x0, x1, y0, y1] = [9, -9, 9, -9];
    for (const p of points) {
      const v = sub(p, eye);
      const z = Math.max(0.2, -dot(v, axes.back)) * tan;
      const [x, y] = [dot(v, axes.right) / (z * aspect), dot(v, axes.up) / z];
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    const much = Math.max((x1 - x0) / (r - l), (y1 - y0) / (t - b));
    const half = view.far * tan;
    view.to = add(
      view.to,
      add(
        mul(axes.right, ((x0 + x1) / 2 - ((l + r) / 2) * much) * half * aspect),
        mul(axes.up, ((y0 + y1) / 2 - ((b + t) / 2) * much) * half),
      ),
    );
    view.far *= much;
  }
  return view;
};

const box = (w: number, y0: number, y1: number, z0: number, z1: number): V3[] =>
  [-w / 2, w / 2].flatMap((x) =>
    [y0, y1].flatMap((y) => [z0, z1].map((z): V3 => [x, y, z])),
  );

export type Views = { start: View; whole: View; close: View };
export const viewsFor = (s: Size, aspect: number, scale: number): Views => {
  const { h, d, up, card } = s;
  const wide = s.w + 0.4;
  const front = slotAt(s, 0);
  const shape = {
    wide: {
      angle: [30, 26, 24],
      start: [-1.12, 1.02, -1.0, 0.66] as Frame,
      whole: [-0.7, 0.7, -0.92, 0.9] as Frame,
      close: [-0.75, 0.75, -0.74, 0.5] as Frame,
    },
    square: {
      angle: [34, 30, 27],
      start: [-1.3, 0.96, -0.9, 0.5] as Frame,
      whole: [-0.84, 0.84, -0.82, 0.84] as Frame,
      close: [-0.84, 0.84, -0.96, 0.78] as Frame,
    },
    tall: {
      angle: [44, 40, 36],
      start: [-1.7, 0.92, -0.62, 0.3] as Frame,
      whole: [-0.93, 0.93, -0.72, 0.74] as Frame,
      close: [-0.89, 0.89, -0.2, 0.68] as Frame,
    },
  }[s.shape];
  const [a = 30, b = 26, c = 24] = shape.angle;
  const views = {
    // Close over the slots, the lever in the picture.
    start: fit(
      box(wide + 0.3, h * 0.5, h + s.down, -d / 2, d / 2),
      { yaw: 0.56, pitch: 0.62, angle: a },
      shape.start,
      aspect,
    ),
    // All of it, with room for the front card at the top of its jump.
    whole: fit(
      [
        ...box(wide, 0, h, -d / 2, d / 2),
        ...box(
          card.w,
          h + up + s.rise * (s.n - 1) + (s.n > 1 ? 0.12 : 0),
          h + up,
          slotAt(s, s.n - 1),
          front,
        ),
        // With few messages the toaster is small, and the jump needs most of the room.
        [
          0,
          h + up + FRONT.high * (s.n > 3 ? 0.7 : s.n > 1 ? 0.98 : 0.85),
          front,
        ] as V3,
      ],
      { yaw: 0.4, pitch: s.n > 1 ? 0.54 : 0.36, angle: b },
      shape.whole,
      aspect,
    ),
    // The front card carries the picture and the toaster stands under it.
    close: fit(
      [
        [-card.w / 2, h, front],
        [card.w / 2, h, front],
        [-card.w / 2, h + up, front],
        [card.w / 2, h + up, front],
      ],
      { yaw: 0.13, pitch: 0.2, angle: c },
      shape.close,
      aspect,
    ),
  };
  const k = 1 / scale;
  for (const v of Object.values(views)) v.far *= k;
  return views;
};

const between = (a: View, b: View, k: number): View => ({
  to: mix3(a.to, b.to, k),
  yaw: mix(a.yaw, b.yaw, k),
  pitch: mix(a.pitch, b.pitch, k),
  far: Math.exp(mix(Math.log(a.far), Math.log(b.far), k)),
  angle: mix(a.angle, b.angle, k),
});
const ease = (k: number) => {
  const x = clamp(k);
  return x * x * x * (x * (x * 6 - 15) + 10);
};

export const lensAt = (
  s: Size,
  { start, whole, close }: Views,
  t: number,
): Lens => {
  const { first, second, near, there, end } = timesFor(s.n);
  const out = ease((t - 0.12) / ((s.n > 1 ? first : second) + 0.2 - 0.12));
  const into = ease((t - near) / (there - near));
  let v = between(between(start, whole, out), close, into);
  // It never stands quite still: a slow push while the messages fill the toaster, and another one at the end.
  const slow = (from: number, to: number) => clamp((t - from) / (to - from));
  v = {
    ...v,
    far:
      v.far *
      (1 -
        0.035 * slow(first, near) * (1 - into) -
        0.022 * slow(near + 1, end)),
    yaw:
      v.yaw -
      0.05 * slow(first, near) * (1 - into) -
      0.018 * slow(near + 1, end),
  };
  // The jump of the front card pulls the camera up a little, late, and lets it down again.
  const x = t - second;
  if (x > 0)
    v.to = add(v.to, [
      0,
      0.24 * (x / 0.2) * Math.exp(1 - x / 0.2) * (1 - into),
      0,
    ]);
  const middle: V3 = [0, s.h + s.up * 0.5, slotAt(s, 0)];
  const first3: V3 = [0.2, s.h, slotAt(s, 0)];
  return {
    eye: eyeOf(v),
    to: v.to,
    angle: v.angle,
    focus: mix3(first3, middle, out),
    open: mix(0.03, 0.022, into),
  };
};
