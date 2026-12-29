import type { Shot } from "../camera-move";

/**
 * Where Camera Move's camera stands at a given second.
 *
 * Camera Move does not hand out its pose, and the cuts of Logo Board need it:
 * how much of a cut's wall is in view depends on where the lens is. So this
 * walks the same way: the same curve through the shots, the same lens. It
 * covers what Logo Board uses: shots on points, each with a `hold`.
 */

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const pick = <T>(list: readonly T[], i: number) => list[i] as T;

/** Camera Move's curve through all values: never stops at a shot, barely overshoots, rolls out after the last one. */
const track = (points: readonly (readonly [time: number, value: number])[]) => {
  const n = points.length;
  const [t0, v0] = pick(points, 0);
  if (n === 1) return () => v0;
  const pieces = points.slice(1).map(([t, v], i) => {
    const [from, start] = pick(points, i);
    return { from, start, end: v, h: t - from, s: (v - start) / (t - from) };
  });
  const first = pick(pieces, 0);
  const last = pick(pieces, n - 2);
  const c = [0.5];
  const m = [1.5 * first.s];
  for (let i = 1; i < n; i++) {
    const before = pick(pieces, i - 1);
    const after = i < n - 1 ? pick(pieces, i) : null;
    const low = after ? after.h : 1;
    const right = after
      ? 3 * (after.h * before.s + before.h * after.s)
      : 3 * before.s;
    const w = (after ? 2 * (after.h + before.h) : 2) - low * pick(c, i - 1);
    c.push(after ? before.h / w : 0);
    m.push((right - low * pick(m, i - 1)) / w);
  }
  for (let i = n - 2; i >= 0; i--)
    m[i] = pick(m, i) - pick(c, i) * pick(m, i + 1);
  for (let i = 1; i < n - 1; i++) {
    const [before, after] = [pick(pieces, i - 1), pick(pieces, i)];
    const [a, b] = [Math.abs(before.s), Math.abs(after.s)];
    const [waits, way] =
      a < b ? [before.h, b * after.h] : [after.h, a * before.h];
    const most =
      (before.s * after.s > 0 ? 3 * Math.min(a, b) : 0) +
      Math.min(0.25 * Math.max(a, b), (0.18 * way) / waits);
    m[i] = clamp(pick(m, i), -most, most);
  }
  const start = clamp(pick(m, 0), -Math.abs(first.s), Math.abs(first.s));
  const land = clamp(
    pick(m, n - 1),
    -0.2 * Math.abs(last.s),
    0.2 * Math.abs(last.s),
  );
  m[0] = start;
  m[n - 1] = land;
  const roll = (x: number) => 0.9 * (1 - Math.exp(-x / 0.9));
  const tEnd = last.from + last.h;
  return (x: number) => {
    if (x <= t0) return v0 - start * roll(t0 - x);
    if (x >= tEnd) return last.end + land * roll(x - tEnd);
    let i = 0;
    while (i < n - 2 && x > pick(pieces, i).from + pick(pieces, i).h) i++;
    const piece = pick(pieces, i);
    const k = (x - piece.from) / piece.h;
    const k2 = k * k;
    const k3 = k2 * k;
    return (
      (2 * k3 - 3 * k2 + 1) * piece.start +
      (k3 - 2 * k2 + k) * piece.h * pick(m, i) +
      (3 * k2 - 2 * k3) * piece.end +
      (k3 - k2) * piece.h * pick(m, i + 1)
    );
  };
};

export type Pose = {
  /** The lens, in pixels of the plate. `z` is its height above the plate. */
  eye: readonly [x: number, y: number, z: number];
  /** The point on the plate in the middle of the picture. */
  aim: readonly [x: number, y: number];
  /** Pixels of the plate across the picture at the aim. */
  wide: number;
};

type PointShot = Shot & {
  on: readonly [number, number];
  wide: number;
  hold: number;
};

export const follow = ({
  size: [W, H],
  aspect,
  shots,
}: {
  size: readonly [number, number];
  aspect: number;
  shots: readonly PointShot[];
}) => {
  const unit = Math.sqrt(W * H) / 1265;
  const half = Math.sqrt(0.12764 / aspect);
  const sorted = [...shots].sort((a, b) => a.at - b.at);
  const views = sorted.map((shot, i) => {
    const [sx, sy] = shot.shift ?? [0, 0];
    const next = (sorted[i + 1]?.at ?? shot.at) - shot.at;
    return {
      t: shot.at,
      stay: clamp(shot.hold, 0, next * 0.8),
      x: (shot.on[0] - sx - W / 2) / unit,
      y: (H / 2 - (shot.on[1] - sy)) / unit,
      d: Math.log(shot.wide / unit / (2 * half * aspect)),
      turn: shot.turn ?? 0,
      tilt: shot.tilt ?? 0,
      roll: shot.roll ?? 0,
    };
  });
  // While it stays, the camera creeps closer and already leans towards the next shot.
  const keys = views.flatMap((v, i) => {
    const next = views[i + 1];
    if (!next || v.stay < 0.05) return [v];
    const lean = (a: number, b: number) => a + (b - a) * 0.16;
    return [
      v,
      {
        ...v,
        t: v.t + v.stay,
        d: v.d + Math.log(0.975),
        turn: lean(v.turn, next.turn),
        tilt: lean(v.tilt, next.tilt),
        roll: lean(v.roll, next.roll),
      },
    ];
  });
  type Key = (typeof keys)[number];
  const curve = (get: (k: Key) => number) =>
    track(keys.map((k) => [k.t, get(k)] as const));
  const path = {
    x: curve((k) => k.x),
    y: curve((k) => k.y),
    d: curve((k) => k.d),
    turn: curve((k) => k.turn),
    tilt: curve((k) => k.tilt),
    roll: curve((k) => k.roll),
  };
  const rad = Math.PI / 180;
  return (t: number): Pose => {
    const [x, y, d] = [path.x(t), path.y(t), Math.exp(path.d(t))];
    const [turn, tilt] = [path.turn(t) * rad, path.tilt(t) * rad];
    const eye = [
      x + d * Math.sin(turn) * Math.cos(tilt),
      y - d * Math.sin(tilt),
      d * Math.cos(turn) * Math.cos(tilt),
    ] as const;
    return {
      eye: [W / 2 + eye[0] * unit, H / 2 - eye[1] * unit, eye[2] * unit],
      aim: [W / 2 + x * unit, H / 2 - y * unit],
      wide: d * unit * 2 * half * aspect,
    };
  };
};

/** The lens of Camera Move: half of what it sees, up and across, at a distance of one. */
const lens = (aspect: number) => {
  const up = Math.sqrt(0.12764 / aspect);
  return [up * aspect, up] as const;
};

/**
 * The camera as three directions on the plate (x to the right, y down, z towards the camera), looking at
 * the point [0, 0] from a distance at which `wide` pixels of the plate lie across the picture.
 */
const stand = ({
  aspect,
  wide,
  turn,
  tilt,
}: {
  aspect: number;
  wide: number;
  turn: number;
  tilt: number;
}) => {
  const rad = Math.PI / 180;
  const [sT, cT] = [Math.sin(turn * rad), Math.cos(turn * rad)];
  const [st, ct] = [Math.sin(tilt * rad), Math.cos(tilt * rad)];
  const d = wide / (2 * lens(aspect)[0]);
  return {
    eye: [d * sT * ct, d * st, d * cT * ct] as const,
    ahead: [-sT * ct, -st, -cT * ct] as const,
    right: [cT, 0, -sT] as const,
    up: [sT * st, -ct, cT * st] as const,
  };
};

type View = {
  aspect: number;
  wide: number;
  turn: number;
  tilt: number;
  roll: number;
};

/**
 * Where the four corners of the picture meet the plate, around the point the camera looks at:
 * top left, top right, bottom right, bottom left. Seen at an angle the picture covers no rectangle
 * of the plate: more of it at the far edge, less at the near one.
 */
export const footprint = (view: View) => {
  const { eye, ahead, right, up } = stand(view);
  const [across, high] = lens(view.aspect);
  const rho = (view.roll * Math.PI) / 180;
  return (
    [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ] as const
  ).map(([sx, sy]) => {
    const [a, b] = [
      across * sx * Math.cos(rho) - high * sy * Math.sin(rho),
      across * sx * Math.sin(rho) + high * sy * Math.cos(rho),
    ];
    const ray = [0, 1, 2].map(
      (i) => (ahead[i] ?? 0) + a * (right[i] ?? 0) + b * (up[i] ?? 0),
    );
    const k = -eye[2] / (ray[2] ?? -1);
    return [eye[0] + k * (ray[0] ?? 0), eye[1] + k * (ray[1] ?? 0)] as const;
  });
};

/* ------------------------------------------------------------ Camera Move's lamp */

/** How far a shot stands back, between Camera Move's close shots (0) and its open ones (1). */
const openOf = (
  [W, H]: readonly [number, number],
  aspect: number,
  wide: number,
) => {
  const d = (wide * 1265) / Math.sqrt(W * H) / (2 * lens(aspect)[0]);
  const k = clamp(((d * 0.9527) / 1265 - 0.66) / (1.5 - 0.66));
  return k * k * (3 - 2 * k);
};

/**
 * Camera Move hangs its lamp up and to the left of what a shot is on, the further the more the shot
 * shows. This is where a shot `wide` pixels across has to be on for the lamp to hang over `at`.
 */
export const lampOver = ({
  size,
  aspect,
  wide,
  at,
}: {
  size: readonly [number, number];
  aspect: number;
  wide: number;
  at: readonly [number, number];
}) => {
  const open = openOf(size, aspect, wide);
  return [at[0] + open * 0.1 * size[0], at[1] + open * 0.19 * size[1]] as const;
};
