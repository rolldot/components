import {
  add,
  basis,
  clamp,
  dot,
  mix,
  mix3,
  mul,
  nudge,
  scatter,
  settle,
  smooth,
  sub,
  type V3,
} from "./math";
import {
  type Balloon,
  type BalloonMessage,
  type Pen,
  type Plan,
  PRESSED,
  planning,
} from "./plan";
import type { Work } from "./work";

/** When every balloon is filled, and in how many breaths. */
export type Timing = {
  starts: number[];
  breaths: number;
  /** Seconds between two breaths. */
  gap: number;
  end: number;
};

export const timingOf = (count: number): Timing => {
  const few = count <= 2;
  const many = count > 4;
  const beat = few ? 1.6 : many ? Math.max(0.55, 4.1 / (count - 1)) : 1.16;
  const pause = few ? 1.25 : 1;
  const starts: number[] = [];
  for (let i = 0; i < count; i++)
    starts.push(0.34 + i * beat + (i > 0 && i === count - 1 ? pause : 0));
  return {
    starts,
    breaths: many ? 2 : 3,
    gap: many ? 0.2 : 0.23,
    end: Math.max(few ? 6 : 0, (starts[count - 1] ?? 0) + 2.45),
  };
};

export type Pose = {
  /** 0 is limp, 1 is taut. */
  air: number;
  /** Where the mouth piece is. */
  tip: V3;
  /** How far the balloon leans back at its mouth piece, and how much less per unit further up. 90 degrees is flat on the floor. */
  lean: number;
  bend: number;
  roll: number;
  yaw: number;
  /** How thick the front and the back may be: 1 is free, less is pressed by the floor or by those on top. */
  thick: readonly [number, number];
};

const HANG = 1.15;
/** How high the group hangs above the floor once everything is said. */
const HIGH = 3.4;

const heightOf = (b: Balloon) => b.box.top - b.tip[1];

/** How high the floor of the group is while this one is the lowest. */
const groundOf = (b: Balloon, last: boolean) =>
  (last ? HIGH : HANG) - b.seat[1] - b.tip[1];

/** How far a new balloon pushes the ones above it up. */
const climb = ({ balloons }: Plan, k: number) => {
  const [before, b] = [balloons[k - 1], balloons[k]];
  return before && b
    ? groundOf(b, k === balloons.length - 1) - groundOf(before, false)
    : 0;
};

/** Everything about a balloon at a moment, from nothing but the time. */
export const poseOf = (
  plan: Plan,
  timing: Timing,
  i: number,
  t: number,
): Pose => {
  const { balloons } = plan;
  const b = balloons[i];
  if (!b)
    return {
      air: 0,
      tip: [0, 0, 0],
      lean: 0,
      bend: 0,
      roll: 0,
      yaw: 0,
      thick: [1, 1],
    };
  const last = balloons.length - 1;
  const start = timing.starts[i] ?? 0;
  const punch = i === last;
  // The last one is filled in a single breath.
  const breaths = punch ? 1 : timing.breaths;
  let air = 0;
  let shake = 0;
  for (let k = 0; k < breaths; k++) {
    const since = t - start - k * timing.gap;
    air += settle(since, punch ? 13 : 19, punch ? 0.62 : 0.6) / breaths;
    shake += nudge(since, 17, 0.28) * (punch ? 1.4 : 1);
  }
  const rise = start + (punch ? 0.1 : 0.14);
  const up = settle(t - rise, punch ? 9.5 : 8, 0.72);
  const off = start + (punch ? 0.34 : 0.42);
  const lift = settle(t - off, punch ? 5.4 : 5.8, 0.8);

  // Every new balloon pushes the ones above it further up.
  let above = 0;
  for (let k = i; k <= last; k++) {
    const n = balloons[k];
    const before = k > i ? balloons[k - 1] : undefined;
    if (!n) continue;
    const goal = k > i && before ? climb(plan, k) : groundOf(n, k === last);
    const when =
      (timing.starts[k] ?? 0) + (k === last ? 0.06 : 0.16) + 0.045 * (k - i);
    if (k === last && k > i) above += b.leave * settle(t - when, 4.2, 0.9);
    const early =
      k === i ? 0 : k === last ? -b.early : k === last - 1 ? b.early : 0;
    above += (goal + early) * (k === i ? 1 : settle(t - when, 6.4, 0.7));
  }
  let [side, roll] = [0, 0];
  for (let k = i + 1; k <= last; k++) {
    // The one that comes up bumps into them.
    const hit = t - (timing.starts[k] ?? 0) - 0.62 - 0.04 * (k - i);
    const force = 1 / (k - i) ** 1.3;
    const away = -(balloons[k]?.side ?? 1);
    side += nudge(hit, 6.5, 0.3) * 0.13 * force * away;
    roll -= nudge(hit, 7, 0.26) * 0.04 * force * away;
  }
  const loose = clamp(lift);
  const calm = 1 - Math.exp(-Math.max(0, t - off) * 1.2);
  const breath = Math.sin(t * 1.25 + i * 2.1) * loose * calm;
  roll +=
    scatter(i, 3) * 0.024 * loose +
    breath * 0.004 +
    shake * 0.012 * b.side * clamp(up);
  // Until the next one comes it hangs near the middle, then it is pushed over to its side.
  const over = punch
    ? 1
    : mix(
        i === 0 ? 0.12 : 0.68,
        1,
        settle(t - (timing.starts[i + 1] ?? 0) - 0.12, 5.6, 0.72),
      );
  const hang: V3 = [
    b.seat[0] * over + b.tip[0] + side,
    b.seat[1] + b.tip[1] + above + breath * 0.022,
    b.seat[2] + plan.wall + 3,
  ];
  const ground: V3 = [
    b.floor[0],
    b.floor[1] + 0.03 * Math.max(0, shake),
    b.floor[2],
  ];
  const flat = Math.PI / 2;
  const under = mix(PRESSED, 1, smooth(up * 1.2));
  // It swells a little as soon as the one on top of it is gone.
  const upper =
    i === 0
      ? 1
      : mix(PRESSED, 1, settle(t - (timing.starts[i - 1] ?? 0) - 0.3, 7, 0.7));
  // The gas gathers at the top: that end comes up first, the tail follows.
  const tail =
    flat * (1 - smooth(up * 0.72 + loose * 0.5)) * (up < 1 ? 1 : 0.999);
  const crown = flat * (1 - up);
  const lean = Math.max(0, tail) * (1 - loose) + (1 - up) * 0.02;
  return {
    air: air + breath * 0.004,
    tip: add(mix3(ground, hang, lift), [0, (1 - loose) * up * 0.02, 0]),
    lean: lean * b.lies,
    bend: ((crown - lean) / heightOf(b)) * b.lies,
    roll,
    yaw: mix(scatter(i, 8) * 0.09, scatter(i, 4) * 0.05 - b.side * 0.03, loose),
    thick: b.lies > 0 ? [upper, under] : [under, upper],
  };
};

/** A point of the foil in the room. The card does the same. */
export const placed = (b: Balloon, p: Pose, [x, y, z]: V3): V3 => {
  const h = y - b.tip[1];
  const a = p.lean + p.bend * h;
  const straight = Math.abs(p.bend) < 1e-3;
  const up = straight
    ? h * Math.cos(p.lean)
    : (Math.sin(a) - Math.sin(p.lean)) / p.bend;
  const back = straight
    ? -h * Math.sin(p.lean)
    : (Math.cos(a) - Math.cos(p.lean)) / p.bend;
  const thick = z * p.thick[z < 0 ? 1 : 0];
  return add(
    p.tip,
    turned(p, [
      x - b.tip[0],
      up + thick * Math.sin(a),
      back + thick * Math.cos(a),
    ]),
  );
};
export const turned = (p: Pose, [x, y, z]: V3): V3 => {
  const [cr, sr, cy, sy] = [
    Math.cos(p.roll),
    Math.sin(p.roll),
    Math.cos(p.yaw),
    Math.sin(p.yaw),
  ];
  const [rx, ry] = [x * cr - y * sr, x * sr + y * cr];
  return [rx * cy + z * sy, ry, -rx * sy + z * cy];
};

export type View = {
  to: V3;
  away: number;
  yaw: number;
  pitch: number;
  roll: number;
  /** The balloon that is sharp, and the radius of the opening as a share of the distance. */
  who: number;
  open: number;
};
export type Key = View & {
  at: number;
};

export const eyeOf = (v: View): V3 =>
  add(v.to, mul(towards(v.yaw, v.pitch), v.away));
const towards = (yaw: number, pitch: number): V3 => [
  Math.sin(yaw) * Math.cos(pitch),
  Math.sin(pitch),
  Math.cos(yaw) * Math.cos(pitch),
];

/** Half the height of the picture at a distance of 1. */
export const halfOf = (aspect: number) => 0.22 * Math.sqrt(16 / 9 / aspect);

/** Stands so that all these points are in the picture, with the largest share of it filled. */
export const fit = (
  points: readonly V3[],
  yaw: number,
  pitch: number,
  aspect: number,
  share: readonly [number, number],
  ground = false,
): { to: V3; away: number } => {
  const back = towards(yaw, pitch);
  const right: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up: V3 = [
    -Math.sin(yaw) * Math.sin(pitch),
    Math.cos(pitch),
    -Math.cos(yaw) * Math.sin(pitch),
  ];
  const half = halfOf(aspect);
  let to: V3 = points[0] ?? [0, 0, 0];
  let away = 20;
  for (let k = 0; k < 9; k++) {
    let [l, r, b, t] = [1e9, -1e9, 1e9, -1e9];
    for (const p of points) {
      const d = sub(p, to);
      const deep = Math.max(
        0.5,
        away - (d[0] * back[0] + d[1] * back[1] + d[2] * back[2]),
      );
      const x = (d[0] * right[0] + d[2] * right[2]) / deep;
      const y = (d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / deep;
      [l, r] = [Math.min(l, x), Math.max(r, x)];
      [b, t] = [Math.min(b, y), Math.max(t, y)];
    }
    to = add(
      to,
      add(
        mul(right, ((l + r) / 2) * away),
        // Either in the middle, or standing on the lower edge.
        mul(up, (ground ? b + half * share[1] : (b + t) / 2) * away),
      ),
    );
    away *= Math.max(
      (r - l) / (2 * half * aspect * share[0]),
      (t - b) / (2 * half * share[1]),
    );
  }
  return { to, away };
};

const marksAt = (plan: Plan, timing: Timing, i: number, t: number): V3[] => {
  const b = plan.balloons[i];
  if (!b) return [];
  const pose = poseOf(plan, timing, i, t);
  return b.marks.map((m) => placed(b, pose, m));
};
/** The corners of what is written on a balloon. */
const wordsAt = (plan: Plan, timing: Timing, i: number, t: number): V3[] => {
  const b = plan.balloons[i];
  const [first, end] = [b?.lines[0], b?.lines[b.lines.length - 1]];
  if (!b || !first || !end) return [];
  const pose = poseOf(plan, timing, i, t);
  const x = Math.max(-first.x, 0.5);
  const top = b.name ? b.name.y + 0.36 : first.y + b.size * 0.8;
  return [-x, x].flatMap((side) =>
    [end.y - b.size * 0.25, top].map((y) =>
      placed(b, pose, [side * 0.95, y * 0.95, b.thick]),
    ),
  );
};
const middle = (points: readonly V3[]): V3 =>
  mul(
    points.reduce<V3>((a, b) => add(a, b), [0, 0, 0]),
    1 / Math.max(1, points.length),
  );

/** These points, moved towards the middle of others. */
const drawn = (points: readonly V3[], to: readonly V3[], k: number) => {
  const m = middle(to);
  return points.map((p) => mix3(p, m, k));
};

const DEG = Math.PI / 180;

/** Where the camera stands and when: it comes up with the balloons, waits below for the last one and rises with it. */
export const keysOf = (plan: Plan, timing: Timing): Key[] => {
  const last = plan.balloons.length - 1;
  const go = timing.starts[last] ?? 0;
  for (const b of plan.balloons) b.early = 0;
  // While the last one is waited for the picture rests, and half a word at its edge would catch the eye.
  // Whoever fits in with a small step back stays. All the others go up by then, but never further than they go anyway.
  const most = 0.95 * climb(plan, last);
  const early = (path: readonly Key[], i: number) =>
    Math.max(0, ...waits(timing).map((t) => over(plan, timing, path, i, t)));
  let [keys, from] = [pathOf(plan, timing, last - 1), last - 1];
  for (let i = last - 2; i >= 0; i--) {
    const wider = pathOf(plan, timing, i);
    const far = keys.some(
      (k, n) =>
        (wider[n]?.away ?? 0) > k.away * (k.at < go - 0.5 ? STEP[0] : STEP[1]),
    );
    if (far && early(keys, i) < most) break;
    [keys, from] = [wider, i];
  }
  const rise = from > 0 ? early(keys, from - 1) : 0;
  plan.balloons.forEach((b, i) => {
    b.early = i < from ? rise : 0;
  });
  return keys;
};

/** How far the camera may step back for one more balloon: while the one before the last is filled, and at the last one. */
const STEP = [1.9, 1.15] as const;

/** The moments before the last breath at which the camera is at rest. */
const waits = ({ starts }: Timing) => {
  const [before = 0, go = 0] = starts.slice(-2);
  const from = Math.min(before + 0.85, go - 0.95);
  return Array.from({ length: 9 }, (_, k) => mix(from, go + 0.14, k / 8));
};

/** How far a balloon has to rise until nothing written on it is in the picture any more. */
const over = (
  plan: Plan,
  timing: Timing,
  keys: readonly Key[],
  i: number,
  t: number,
) => {
  const view = viewAt(keys, t);
  const { up, back } = basis(eyeOf(view), view.to);
  const edge = halfOf(plan.aspect) * 1.02;
  return Math.max(
    0,
    ...wordsAt(plan, timing, i, t).map((p) => {
      const d = sub(p, eyeOf(view));
      return (-edge * dot(d, back) - dot(d, up)) / (up[1] + edge * back[1]);
    }),
  );
};

/** Where the camera starts: close to the welded seam, low over the floor. `spot` is where the first mouth piece lies. */
const startAt = ([x, y, z]: V3, side: -1 | 1, aspect: number): Key => ({
  at: 0,
  to: [x - side * 2.1, y + 0.1, z - 1.05],
  away: (aspect < 0.8 ? 2.3 : 3.5) / 2 / (halfOf(aspect) * aspect),
  yaw: side * -26 * DEG,
  pitch: 25 * DEG,
  roll: 0,
  who: 0,
  open: 0.013,
});

/** Everything a picture is made from, apart from its moment and its colors. */
export type Scene = { plan: Plan; timing: Timing; keys: readonly Key[] };

/** Cuts and fills the balloons and finds the way of the camera. */
export function* staging(
  messages: readonly BalloonMessage[],
  aspect: number,
  pen: Pen,
): Work<Scene> {
  const plan = yield* planning(messages, aspect, pen);
  const timing = timingOf(messages.length);
  return { plan, timing, keys: keysOf(plan, timing) };
}

/** The room before anybody is in it, seen from about where the first picture is taken. */
export const emptyRoom = (aspect: number): Scene => {
  const start = startAt([-5.5, 0.35, 2], -1, aspect);
  return {
    plan: { balloons: [], shown: 0, wall: -4, aspect },
    timing: { starts: [], breaths: 1, gap: 1, end: 1 },
    // The lamps stand as far off as for a whole conversation.
    keys: [start, { ...start, at: 1, away: 24 }],
  };
};

export const pathOf = (plan: Plan, timing: Timing, kept: number): Key[] => {
  const { balloons, aspect } = plan;
  const last = balloons.length - 1;
  const first = balloons[0];
  if (!first) return [];
  const { starts, end } = timing;
  const keys = [startAt(first.floor, first.side, aspect)];
  const see = (
    at: number,
    points: V3[],
    share: readonly [number, number],
    [yaw, pitch]: readonly [number, number],
    open: number,
    who: number,
    ground = false,
  ) =>
    keys.push({
      at,
      ...fit(points, yaw * DEG, pitch * DEG, aspect, share, ground),
      yaw: yaw * DEG,
      pitch: pitch * DEG,
      roll: 0,
      who,
      open,
    });
  const olderAt = (t: number) =>
    balloons
      .slice(kept, Math.max(kept, last - 1))
      .flatMap((_, k) => wordsAt(plan, timing, kept + k, t));
  for (let i = 0; i < last; i++) {
    // It is there before the balloon is full and stays until the next one has begun: time enough to read.
    const from = (starts[i] ?? 0) + (i === 0 ? 0.8 : 0.5);
    const till = (starts[i + 1] ?? 0) + (i === last - 1 ? -0.95 : 0.08);
    const rest = Math.max(from + 0.2, till);
    // With many messages the breaths follow closely. Two stops right behind each other would jerk the camera.
    const next = i < last - 1 ? (starts[i + 1] ?? 0) + 0.5 : 1e9;
    const stops: (readonly [number, number])[] = [
      [from, from + 0.35],
      [rest, rest],
    ];
    if (next < rest + 0.22) stops.pop();
    if (i === last - 1 && i > 0 && till < from + 0.35)
      stops.splice(0, 2, [till, till + 0.2]);
    for (const [at, then] of stops) {
      const own = marksAt(plan, timing, i, then);
      // The one before stays in the picture, though not all of it has to.
      const before =
        i === last - 1
          ? olderAt(then)
          : i > 0
            ? drawn(marksAt(plan, timing, i - 1, then), own, 0.3)
            : [];
      see(
        at,
        // The heap they come out of belongs to it.
        [
          ...own,
          // Close up its way from the floor to its place counts as well.
          ...(i === last - 1 && i > 0 ? marksAt(plan, timing, i, at) : []),
          ...before,
          [0, 0, 1.1],
        ],
        i === 0 ? (aspect < 1 ? [0.94, 0.8] : [0.8, 0.72]) : [0.93, 0.9],
        [i === 0 ? 11 : -3 - i * 1.5, i === 0 ? 7 : 4],
        i === 0 ? 0.008 : 0.006,
        i,
      );
    }
  }
  const go = starts[last] ?? 0;
  if (last > 0) {
    // Down again to the one that is still lying there.
    const lying = marksAt(plan, timing, last, go - 0.1);
    const standing = marksAt(plan, timing, last, go + 0.42);
    // What was said before it stays in the picture with it: the answer is an answer to that.
    const before = drawn(marksAt(plan, timing, last - 1, go), lying, 0.1);
    for (const [at, share] of [
      [go - 0.45, 0.9],
      [go + 0.14, 0.94],
    ] as const)
      see(
        at,
        [...lying, ...standing, ...before, ...olderAt(at)],
        [share, share * 0.88],
        [6, 6],
        0.007,
        last,
        true,
      );
  }
  // It is read while it still rises, so the camera stays with it for a moment.
  if (last > 0) {
    const own = marksAt(plan, timing, last, go + 0.85);
    see(
      go + 0.72,
      [...own, ...drawn(marksAt(plan, timing, last - 1, go + 0.85), own, 0.12)],
      [0.92, 0.84],
      [1, 2],
      0.005,
      last,
    );
  }
  const all = balloons.flatMap((_, i) =>
    i >= plan.shown ? marksAt(plan, timing, i, end) : [],
  );
  see(go + 1.75, all, [0.935, 0.93], [-6, -3], 0.0025, last);
  see(end + 0.3, all, [0.95, 0.945], [-5, -3], 0.0025, last);
  return keys;
};

/** The camera at a moment: one smooth path through all its places. */
export const viewAt = (
  keys: readonly Key[],
  t: number,
): View & { next: number; turn: number } => {
  const first = keys[0];
  if (!first) throw new Error("There is nothing to look at.");
  const n = keys.length;
  let k = 0;
  while (k < n - 2 && t > (keys[k + 1]?.at ?? 0)) k++;
  const at = (i: number) => keys[clamp(i, 0, n - 1)] ?? first;
  const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
  const span = c.at - b.at;
  const f = clamp((t - b.at) / span);
  const [f2, f3] = [f * f, f * f * f];
  const by = (get: (v: Key) => number) => {
    const [p0, p1, p2, p3] = [get(a), get(b), get(c), get(d)];
    const into = k === 0 ? 0 : ((p2 - p0) / (c.at - a.at)) * span;
    const out = k + 2 > n - 1 ? 0 : ((p3 - p1) / (d.at - b.at)) * span;
    return (
      p1 * (2 * f3 - 3 * f2 + 1) +
      into * (f3 - 2 * f2 + f) +
      p2 * (3 * f2 - 2 * f3) +
      out * (f3 - f2)
    );
  };
  return {
    to: [by((v) => v.to[0]), by((v) => v.to[1]), by((v) => v.to[2])],
    away: Math.exp(by((v) => Math.log(v.away))),
    yaw: by((v) => v.yaw),
    pitch: by((v) => v.pitch),
    roll: by((v) => v.roll),
    open: Math.max(
      0,
      by((v) => v.open),
    ),
    who: b.who,
    next: c.who,
    turn: smooth(f),
  };
};
