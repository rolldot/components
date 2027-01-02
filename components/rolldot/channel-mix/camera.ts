import { at, seg, type Times } from "./action";
import type { Lens } from "./film";
import { add, basis, dot, mix, mix3, mul, point, sub, type V3 } from "./math";
import type { Shape } from "./shape";
import type { Split } from "./split";
import { cardsOf } from "./stage";
import { CARD, type Setting } from "./words";

type View = { to: V3; yaw: number; pitch: number; far: number; angle: number };
type Frame = readonly [
  left: number,
  right: number,
  bottom: number,
  top: number,
];

const eyeOf = (v: View): V3 =>
  add(v.to, [
    v.far * Math.sin(v.yaw) * Math.cos(v.pitch),
    v.far * Math.sin(v.pitch),
    v.far * Math.cos(v.yaw) * Math.cos(v.pitch),
  ]);
const halfOf = (angle: number) => Math.tan((angle * Math.PI) / 360);

/** The nearest place from which all points lie inside a frame, given in halves of the picture from -1 to 1. */
const fit = (
  points: readonly V3[],
  aim: { yaw: number; pitch: number; angle: number },
  [l, r, b, t]: Frame,
  aspect: number,
): View => {
  const tan = halfOf(aim.angle);
  const v: View = { ...aim, to: [0, 0.6, 0], far: 3 / tan };
  for (let k = 0; k < 60; k++) {
    const eye = eyeOf(v);
    const ax = basis(eye, v.to);
    let [x0, x1, y0, y1] = [9, -9, 9, -9];
    for (const p of points) {
      const e = sub(p, eye);
      const z = Math.max(0.2, -dot(e, ax.back)) * tan;
      const [x, y] = [dot(e, ax.right) / (z * aspect), dot(e, ax.up) / z];
      [x0, x1, y0, y1] = [
        Math.min(x0, x),
        Math.max(x1, x),
        Math.min(y0, y),
        Math.max(y1, y),
      ];
    }
    const much = Math.max((x1 - x0) / (r - l), (y1 - y0) / (t - b));
    const half = v.far * tan;
    v.to = add(
      v.to,
      add(
        mul(ax.right, ((x0 + x1) / 2 - ((l + r) / 2) * much) * half * aspect),
        mul(ax.up, ((y0 + y1) / 2 - ((b + t) / 2) * much) * half),
      ),
    );
    v.far *= 1 + (much - 1) * 0.7;
  }
  return v;
};
const box = (
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
): V3[] =>
  [x0, x1].flatMap((x) =>
    [y0, y1].flatMap((y) => [z0, z1].map((z): V3 => [x, y, z])),
  );

export type Views = { near: readonly [View, View]; wide: View };

export const viewsFor = (
  split: Split,
  shape: Shape,
  times: Times,
  setting: Setting,
  aspect: number,
  scale: number,
): Views => {
  const { L, H, D, stand, front, room } = shape;
  const inRoom = (p: V3) => point(room, p);
  const near = ([setting.from, setting.to] as const).map((s, n) => {
    const part = n ? split.to : split.from;
    // The whole bar, or a clean cut behind the last words.
    const from = (part[0] + part[1]) * L - L / 2;
    const reach = s.on[2]
      ? from + (stand ? 0.9 : (s.wide[2] as number) + 0.3)
      : L / 2;
    const right = L / 2 - reach < 0.3 ? L / 2 + 0.04 : reach;
    const seam = (part[0] - 0.5) * L;
    const points = [
      ...box(-L / 2, right, 0, H, -D / 2, D / 2),
      ...(stand ? [[seam, H + 1.1, 0] as V3] : [[seam, H + 0.95, 0] as V3]),
    ].map(inRoom);
    return stand
      ? fit(
          points,
          { yaw: 0.5, pitch: 0.24, angle: 13 },
          [-0.9, 1.02, -0.9, 0.9],
          aspect,
        )
      : fit(
          points,
          { yaw: 0.5, pitch: 0.22, angle: 8 },
          [-0.9, 0.965, -0.91, 1],
          aspect,
        );
  }) as unknown as readonly [View, View];

  const end = at(split, shape, times, 400);
  const points = end.pieces.flatMap((p) =>
    p.b - p.a < 1e-6
      ? []
      : box(p.a + p.x, p.b + p.x, p.y, H + p.y, p.z - D / 2, p.z + D / 2).map(
          inRoom,
        ),
  );
  for (const { x, y } of cardsOf(end, shape, setting)) {
    points.push(
      [x - CARD.w / 2, y, D / 2],
      [x + CARD.w / 2, y + CARD.h / 2, D / 2],
    );
  }
  const { title, x, sizes } = setting.bench;
  points.push(
    [title.x, -title.low - 0.04, front],
    [title.x + title.wide, -title.low - 0.04, front],
  );
  setting.place.forEach((where, i) => {
    if (where === "bench")
      points.push([(x[i] as number) + sizes.a * 1.6, -0.9, front]);
  });
  const k = Math.min(1.15, Math.max(0.4, scale));
  const frame: Frame = stand
    ? [-0.9, 0.9, -0.9, 0.9]
    : [-0.945, 0.945, -0.89, 0.89];
  const wide = fit(
    points,
    stand
      ? { yaw: 0.36, pitch: 0.24, angle: 6 }
      : { yaw: 0.32, pitch: 0.29, angle: 2.4 },
    frame.map((v) => v * k) as unknown as Frame,
    aspect,
  );
  return { near, wide };
};

/** A stroke that dies away: what the blow does to the camera. */
const shake = (
  f: number,
  hit: number | undefined,
  tau: number,
  fast: number,
) => {
  const t = f - (hit ?? 1e6);
  return t < 0 ? 0 : Math.exp(-t / tau) * Math.sin(t * fast);
};

export const lensAt = (
  views: Views,
  shape: Shape,
  times: Times,
  f: number,
): Lens => {
  const { near, wide } = views;
  const back = seg(f, times.leave - 0.6, times.rest);
  const q = seg(f, times.run[0] - 0.5, times.run[1] + 2);
  const [a, b] = near;
  // Closing in on the edge until the first blow.
  const creep = 1 + 0.035 * (1 - seg(f, 0, 26));
  // The lens gets longer as the camera goes back: from far away equal lengths look equal.
  const angle = mix(a.angle, wide.angle, back);
  const size = (v: View) => v.far * halfOf(v.angle);
  const drift = 1 - Math.exp(-Math.max(0, f - times.rest + 6) / 34);
  const v: View = {
    to: mix3(mix3(a.to, b.to, q), wide.to, back),
    yaw: mix(mix(a.yaw, b.yaw, q), wide.yaw, back) - 0.016 * drift,
    pitch: mix(mix(a.pitch, b.pitch, q), wide.pitch, back),
    far:
      (mix(mix(size(a), size(b), q) * creep, size(wide), back) *
        (1 - 0.012 * drift)) /
      halfOf(angle),
    angle,
  };
  const j =
    shake(f, times.hits[0], 2.3, 2.6) +
    1.35 * shake(f, times.hits[1], 1.7, 3.3);
  const eye = eyeOf(v);
  const ax = basis(eye, v.to);
  const jolt = add(mul(ax.up, 0.032 * j), mul(ax.right, 0.01 * j));
  return {
    eye: add(eye, jolt),
    to: add(v.to, jolt),
    roll: 0.006 * j,
    angle,
    focus: [0, shape.stand ? shape.L / 2 : shape.H * 0.6, shape.D / 2],
    open: mix(0.045, 0.03, back),
  };
};
