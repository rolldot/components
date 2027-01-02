import { dareAt, shakeAt, type Times } from "./action";
import { edgesAt } from "./counter";
import type { Lens } from "./film";
import {
  add,
  basis,
  clamp,
  dot,
  ease,
  mix,
  mix3,
  mul,
  sub,
  type V3,
} from "./math";
import { faceOf, type Plan } from "./plan";

/** Where the camera looks, how high the picture is there, and from which side it comes. */
type View = { to: V3; high: number; yaw: number; pitch: number; roll: number };
export type Views = {
  first: View;
  run: View;
  wait: View;
  click: View;
  rest: View;
  focus: V3;
};

const ANGLE = 36;
const TAN = Math.tan((ANGLE * Math.PI) / 360);
/** So much of half the picture stays free on every side. */
const AIR = 0.07;

const eyeOf = ({ to, high, yaw, pitch }: View): V3 => {
  const far = high / 2 / TAN;
  return add(to, [
    far * Math.sin(yaw) * Math.cos(pitch),
    far * Math.sin(pitch),
    far * Math.cos(yaw) * Math.cos(pitch),
  ]);
};

/** Steps back, and aside, until all the points are in the picture. Where they are already it leaves the view as it is. */
const holding = (view: View, points: V3[], aspect: number): View => {
  const [wide, high] = [aspect * (1 - AIR), 1 - AIR];
  let v = view;
  for (let round = 0; round < 8; round++) {
    const eye = eyeOf(v);
    const { right, up, back } = basis(eye, v.to, v.roll);
    let [l, r, d, u] = [1e6, -1e6, 1e6, -1e6];
    for (const p of points) {
      const from = sub(p, eye);
      const deep = -dot(from, back) * TAN;
      const [x, y] = [dot(from, right) / deep, dot(from, up) / deep];
      [l, r, d, u] = [
        Math.min(l, x),
        Math.max(r, x),
        Math.min(d, y),
        Math.max(u, y),
      ];
    }
    const more = Math.max(1, (r - l) / (2 * wide), (u - d) / (2 * high));
    // How far one side sticks out once the other one may use up all its air.
    const aside = (a: number, b: number, room: number) => {
      const [low, top] = [a / more + room, b / more - room];
      return low < 0 ? low : top > 0 ? top : 0;
    };
    const [x, y] = [aside(l, r, wide), aside(d, u, high)];
    if (more < 1.0005 && Math.abs(x) + Math.abs(y) < 0.0005) break;
    const half = (v.high * more) / 2;
    v = {
      ...v,
      high: v.high * more,
      to: add(v.to, add(mul(right, x * half), mul(up, y * half))),
    };
  }
  return v;
};

/**
 * Five views, and all of the counter in each of them, whatever the picture is shaped like and however hard it shakes: every
 * view knows the outermost points of the counter for as long as it lasts.
 */
export const viewsFor = (p: Plan, times: Times, aspect: number): Views => {
  const { a, b, window: w, shape } = p;
  const [tall, wide] = [shape === "tall", shape === "wide"];
  const top = b + p.lift + 1.12;
  // The knob to the right belongs to it, and so does the ring to the left where there is one.
  const [left, right] = wide ? [-a - 1.75, a + 0.45] : [-a - 0.1, a + 0.45];
  const [middle, mid, z] = [(left + right) / 2, (top - b) / 2, 0.7];
  const whole = (air: number) =>
    Math.max(((right - left) * air) / aspect, (top + b) * air);
  const near = whole(wide ? 0.9 : 0.95);
  const { stop, last, home, end } = times;
  const start = times.race?.[0] ?? stop;
  const during = (from: number, to: number) =>
    Array.from({ length: 48 }, (_, k) =>
      edgesAt(p, times, mix(from, to, k / 47)),
    ).flat();
  const seen = (view: View, from: number, to: number): View =>
    holding(view, during(from, to), aspect);
  return {
    first: seen(
      {
        to: [
          a * (tall ? 0.29 : wide ? 0.34 : 0.3),
          b * (tall ? 0.32 : 0.34),
          z,
        ],
        high: whole(tall || !wide ? 0.98 : 0.97),
        yaw: 0.66,
        pitch: 0.36,
        roll: -0.05,
      },
      0,
      start,
    ),
    run: seen(
      {
        to: [middle * 0.8, mid + 0.05, z * 0.6],
        high: whole(tall ? 1.12 : 1.13),
        yaw: -0.42,
        pitch: 0.13,
        roll: 0.02,
      },
      start,
      stop + 0.3,
    ),
    wait: seen(
      {
        to: [
          wide ? middle * 0.3 : tall ? middle - 0.16 : -0.02,
          tall ? w.y + 0.7 : mid,
          z,
        ],
        high: near,
        yaw: -0.24,
        pitch: 0.12,
        roll: 0.012,
      },
      stop + 0.1,
      last,
    ),
    click: seen(
      {
        to: [
          wide ? middle * 0.5 : tall ? middle + 0.06 : 0.12,
          tall ? w.y + 0.66 : mid,
          z,
        ],
        high: near * 0.97,
        yaw: -0.33,
        pitch: 0.1,
        roll: 0.006,
      },
      last,
      home + 0.5,
    ),
    rest: seen(
      {
        to: [middle * 0.9, mid + 0.06, z * 0.6],
        high: whole(tall ? 1.1 : 1.14),
        yaw: -0.2,
        pitch: 0.085,
        roll: 0.01,
      },
      home,
      end,
    ),
    focus: [0, w.y - 0.2, faceOf(p)],
  };
};

const between = (a: View, b: View, k: number): View => ({
  to: mix3(a.to, b.to, k),
  high: mix(a.high, b.high, k),
  yaw: mix(a.yaw, b.yaw, k),
  pitch: mix(a.pitch, b.pitch, k),
  roll: mix(a.roll, b.roll, k),
});

export const lensAt = (v: Views, p: Times, scale: number, t: number): Lens => {
  const start =
    p.race?.[0] ?? p.clicks[Math.floor(p.clicks.length / 2)] ?? p.stop;
  // Back while it races, close while it stands, along with the wave, and slowly back once it is done.
  let view = between(v.first, v.run, ease((t - start + 0.75) / 1.35));
  view = between(view, v.wait, ease((t - p.stop + 0.35) / 1.25));
  view = between(view, v.click, ease((t - p.last) / (p.home - p.last)));
  view = between(view, v.rest, ease((t - p.home - 0.02) / 1.7));
  const s = shakeAt(p, t);
  const blow =
    t > p.home ? Math.exp(-(t - p.home) * 10) * Math.sin((t - p.home) * 58) : 0;
  const to = add(view.to, [
    0.012 * s * Math.sin(t * 67),
    0.02 * s * Math.sin(t * 57) - 0.035 * blow,
    0,
  ]);
  // It leans in a little when the lever tries, and never quite stands still.
  const now: View = {
    ...view,
    to,
    high: (view.high / scale) * (1 - 0.018 * dareAt(p, t)),
    yaw:
      view.yaw +
      0.03 * clamp(t / p.end) +
      0.035 * ease((t - p.home - 0.5) / 2.6),
  };
  return {
    eye: eyeOf(now),
    to,
    roll: view.roll + 0.004 * blow,
    angle: ANGLE,
    focus: v.focus,
    open: 0.03,
  };
};
