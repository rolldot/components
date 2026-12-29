import {
  add,
  basis,
  clamp,
  dot,
  mix,
  mul,
  norm,
  ramp,
  sub,
  type V3,
} from "./math";

/* Centimeters and seconds. The strip runs along x, its upper edge points to -z, the glass is at y = 0. */

/** 35 mm film: how wide it is, how long one picture with its four holes is, how many blank pictures it has at each end. */
export const ACROSS = 3.5;
export const PITCH = 1.9;
export const LEAD = 2;
/** The table: how far its glass reaches past the strip, and how wide its frame is. */
export const TABLE = { past: 1.6, rim: 0.85 };
export const TAPE = 0.4;
/** Half the picture the light is shot through. */
export const GATE: readonly [number, number] = [0.9, 1.19];

export type FilmFrame = {
  kind: "blank" | "past" | "now" | "ahead";
  /** Which of the stops it shows. */
  stop: number;
  /** The number printed on its edge. */
  number: number;
};

export type Plan = {
  count: number;
  now: number;
  past: number;
  /** The pictures of the three pieces of film one after the other, and where each piece begins. */
  frames: FilmFrame[];
  first: readonly [number, number, number];
  length: readonly [number, number, number];
  /** Moments: the light is on, each picture is shot, the color picture comes, the rest of the film, the camera steps back. */
  on: number;
  step: number;
  shots: number[];
  piece: number;
  rest: number;
  open: number;
  end: number;
  seconds: number;
};

const FALL = 0.68;
const LAY = 0.26;
const PRESS = 0.3;
const SLIDE = 0.62;

/** What happens when, for this many stops of which `now` is today (-1: none of them). */
export const planFor = (count: number, now: number): Plan => {
  const past = now < 0 ? count : now;
  const frames: FilmFrame[] = [];
  const put = (kind: FilmFrame["kind"], stop = -1) =>
    frames.push({ kind, stop, number: frames.length + 1 });
  for (let i = 0; i < LEAD; i++) put("blank");
  for (let i = 0; i < past; i++) put("past", i);
  if (now < 0) for (let i = 0; i < LEAD; i++) put("blank");
  const a = frames.length;
  if (now >= 0) {
    put("now", now);
    for (let i = now + 1; i < count; i++) put("ahead", i);
    for (let i = 0; i < LEAD; i++) put("blank");
  }
  const on = 0.56;
  // Never more than three flashes within a second.
  const step = clamp(2.5 / Math.max(1, past), 0.36, 0.8);
  const shots = Array.from({ length: past }, (_, i) => on + 0.26 + i * step);
  const last = shots[past - 1];
  const piece = last === undefined ? on - 0.1 : last + 0.14;
  const down = piece + FALL + LAY;
  const rest = down - 0.12;
  const open = now < 0 ? (last ?? on) + 0.36 : piece + FALL + 0.42;
  const end =
    now < 0 ? open + 1.85 : Math.max(open + 1.85, rest + SLIDE + PRESS + 0.1);
  return {
    count,
    now,
    past,
    frames,
    first: [0, a, a + 1],
    length: [a, now < 0 ? 0 : 1, now < 0 ? 0 : frames.length - a - 1],
    on,
    step,
    shots,
    piece,
    rest,
    open,
    end,
    seconds: end + 0.6,
  };
};

/** One piece of film, or of tape, as it lies or flies. */
export type Body = {
  /** Where its left end is, how long it is, and how far it is off the line. */
  at: number;
  length: number;
  aside: number;
  /** The first of its pictures. -1 is splicing tape. */
  first: number;
  /** Height over the glass, how much the edges rise, how much the left and the right end curl up. */
  lift: number;
  cup: number;
  left: number;
  right: number;
  /** How far the far end is still up, how much it hangs to a side, how it is turned. */
  fold: number;
  hang: number;
  turn: number;
  /** For tape: how far across it has been pressed down. */
  pressed: number;
};

export type Lens = {
  eye: V3;
  to: V3;
  up: V3;
  roll: number;
  angle: number;
  focus: number;
  open: number;
};

export type Pose = {
  /** The light in the table, and the flash under the gate. */
  power: number;
  flash: number;
  /** For each picture on the film how far it has turned dark. */
  dark: Float32Array;
  films: Body[];
  tapes: Body[];
  /** The film bulges while it is pushed. */
  bow: number;
  /** The claw that pulls the film: where it is and how high it stands. */
  claw: readonly [number, number];
  lens: Lens;
};

/** A tube that has to start: two tries, then it stays on. */
const lightAt = (t: number, on: number) => {
  const k = t / on;
  const keys = [
    [0, 0],
    [0.12, 0],
    [0.18, 0.5],
    [0.3, 0.1],
    [0.46, 0.12],
    [0.56, 0.82],
    [0.68, 0.5],
    [0.9, 1.03],
    [1.25, 1],
  ] as const;
  for (let i = 1; i < keys.length; i++) {
    const [a, b] = [
      keys[i - 1] as readonly [number, number],
      keys[i] as readonly [number, number],
    ];
    if (k < b[0]) return mix(a[1], b[1], clamp((k - a[0]) / (b[0] - a[0])));
  }
  return 1;
};

/** Slow start, quick middle, hard stop: how a claw takes the film with it. */
const pullOf = (k: number) => {
  const x = clamp(k);
  return x < 0.62
    ? 0.62 * (x / 0.62) ** 2.1 * 0.98
    : 0.6076 + 0.3924 * (1 - (1 - (x - 0.62) / 0.38) ** 2.05);
};
/** What is left of a movement after it has been stopped. */
const settle = (t: number, size: number, beat: number, calm: number) =>
  t <= 0 ? 0 : size * Math.exp(-t / calm) * Math.sin(t * beat * Math.PI * 2);

type Key = {
  t: number;
  to: V3;
  yaw: number;
  pitch: number;
  far: number;
  angle: number;
  roll: number;
};

/** From the strip to the eye of someone who sits at the table: for an upright picture the strip runs down instead of across. */
const seat = (v: V3, upright: boolean): V3 =>
  upright ? [v[2], v[1], -v[0]] : v;

const eyeOf = (k: Key, upright: boolean): V3 => {
  const [a, b] = [(k.yaw * Math.PI) / 180, (k.pitch * Math.PI) / 180];
  return add(
    k.to,
    mul(
      seat(
        [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)],
        upright,
      ),
      k.far,
    ),
  );
};

/** A smooth way through all keys, at rest at the last one. */
const along = (keys: readonly Key[], t: number): Key => {
  const n = keys.length;
  const at = (i: number) => keys[clamp(i, 0, n - 1)] as Key;
  let i = 0;
  while (i < n - 2 && t > at(i + 1).t) i++;
  const [p, a, b, q] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  const d = b.t - a.t;
  const k = clamp((t - a.t) / d);
  const one = (get: (k: Key) => number) => {
    const slope = (l: Key, m: Key, r: Key, edge: boolean) => {
      if (edge) return 0;
      const [s1, s2] = [
        (get(m) - get(l)) / (m.t - l.t || 1),
        (get(r) - get(m)) / (r.t - m.t || 1),
      ];
      // No swinging past a key.
      if (s1 * s2 <= 0) return 0;
      const w = (r.t - m.t) / (r.t - l.t);
      const s = s1 * w + s2 * (1 - w);
      return (
        Math.sign(s) *
        Math.min(Math.abs(s), 3 * Math.min(Math.abs(s1), Math.abs(s2)))
      );
    };
    const [m0, m1] = [
      i === 0 ? ((get(b) - get(a)) / d) * 0.6 : slope(p, a, b, false),
      slope(a, b, q, i + 2 > n - 1),
    ];
    const [k2, k3] = [k * k, k * k * k];
    return (
      (2 * k3 - 3 * k2 + 1) * get(a) +
      (k3 - 2 * k2 + k) * d * m0 +
      (3 * k2 - 2 * k3) * get(b) +
      (k3 - k2) * d * m1
    );
  };
  return {
    t,
    to: [one((k) => k.to[0]), one((k) => k.to[1]), one((k) => k.to[2])],
    yaw: one((k) => k.yaw),
    pitch: one((k) => k.pitch),
    far: one((k) => k.far),
    angle: one((k) => k.angle),
    roll: one((k) => k.roll),
  };
};

/** Where a point of the table is in the picture: -1 to 1 across and up. */
export const project = (
  lens: Lens,
  aspect: number,
  p: V3,
): readonly [number, number] => {
  const b = basis(lens.eye, lens.to, lens.up, lens.roll);
  const v = sub(p, lens.eye);
  const deep = -dot(v, b.back) * Math.tan((lens.angle * Math.PI) / 360);
  return [dot(v, b.right) / deep / aspect, dot(v, b.up) / deep];
};

const lensOf = (k: Key, upright: boolean, focus: V3, open: number): Lens => {
  const eye = eyeOf(k, upright);
  return {
    eye,
    to: k.to,
    up: [0, 1, 0],
    roll: (k.roll * Math.PI) / 180,
    angle: k.angle,
    focus: dot(
      sub(eye, focus),
      mul(sub(eye, k.to), 1 / Math.hypot(...sub(eye, k.to))),
    ),
    open,
  };
};

/** The closing picture: as near as it gets with every stop in it. */
const closing = (
  plan: Plan,
  aspect: number,
  upright: boolean,
  scale: number,
  t: number,
): Key => {
  const [from, till] = [
    (0 - plan.past + 0.5) * PITCH,
    (plan.count - plan.past + 0.5) * PITCH,
  ];
  const square = !upright && aspect < 1.3;
  const key: Key = upright
    ? {
        t,
        to: [(from + till) / 2, 0, 0],
        yaw: -12,
        pitch: 64,
        far: 20,
        angle: 24,
        roll: 0,
      }
    : square
      ? {
          t,
          to: [(from + till) / 2, 0, 0],
          yaw: -36,
          pitch: 63,
          far: 20,
          angle: 24,
          roll: 0,
        }
      : {
          t,
          to: [(from + till) / 2, 0, 0],
          yaw: -16,
          pitch: 64,
          far: 20,
          angle: 22,
          roll: 1,
        };
  // The four corners of what has to be seen. The blank film beyond it may leave the picture.
  const corners = [from, till].flatMap((x) =>
    [-ACROSS / 2, ACROSS / 2].map((z): V3 => [x, 0, z]),
  );
  let k = key;
  for (let i = 0; i < 24; i++) {
    const at = corners.map((c) =>
      project(lensOf(k, upright, k.to, 0), aspect, c),
    );
    const [xs, ys] = [at.map((p) => p[0]), at.map((p) => p[1])];
    const [x0, x1, y0, y1] = [
      Math.min(...xs),
      Math.max(...xs),
      Math.min(...ys),
      Math.max(...ys),
    ];
    const over = Math.max(
      (x1 - x0) / 2 / (upright ? 0.9 : 0.985),
      (y1 - y0) / 2 / (upright ? 0.9 : 0.94),
    );
    const half = Math.tan((k.angle * Math.PI) / 360) * k.far;
    const b = basis(
      eyeOf(k, upright),
      k.to,
      [0, 1, 0],
      (k.roll * Math.PI) / 180,
    );
    // Sideways on the glass, to bring the middle of it to the middle of the picture.
    const [dx, dy] = [((x0 + x1) / 2) * half * aspect, ((y0 + y1) / 2) * half];
    const s = Math.sin((k.pitch * Math.PI) / 180);
    const flat = add(
      mul(b.right, dx),
      mul(norm([b.up[0], 0, b.up[2]]), dy / s),
    );
    k = {
      ...k,
      to: [k.to[0] + flat[0] * 0.8, 0, k.to[2] + flat[2] * 0.8],
      far: k.far * mix(1, over, 0.8),
    };
  }
  return { ...k, far: k.far / scale };
};

/** Everything that moves, at a moment in seconds, and half the depth of a table that suits the closing picture. */
export const sceneFor = (
  plan: Plan,
  aspect: number,
  scale: number,
): { half: number; at: (t: number) => Pose } => {
  const upright = aspect < 0.8;
  const { past, now, shots, step, piece, rest, open, end } = plan;
  const last = shots[past - 1] ?? plan.on;
  const pulls = shots.map((s) => ({ from: s - step * 0.5, long: step * 0.42 }));
  const touch = piece + FALL;
  const [press1, press2] = [touch + 0.1, rest + SLIDE - 0.02];

  // A narrow picture needs more distance for one picture of the film to fit.
  const far = upright
    ? Math.max(8.4, 7.3 / aspect)
    : 8.4 * Math.max(1, 1.6 / aspect) ** 0.35;
  const near = (
    t: number,
    x: number,
    z: number,
    yaw: number,
    pitch: number,
    k: number,
    roll: number,
  ): Key => ({
    t,
    to: [x, 0, z],
    yaw,
    pitch,
    far: far * k,
    angle: 24,
    roll,
  });
  const keys: Key[] = upright
    ? [
        near(0, 0.6, 0.3, 24, 33, 0.7, 0),
        ...(past > 0
          ? [near(Math.max(last, plan.on + 0.3), 0.2, 0, 12, 45, 1.02, 0)]
          : []),
        ...(now >= 0
          ? [near(touch + 0.12, PITCH * 0.75, 0, 1, 67, 1.02, 0)]
          : []),
      ]
    : [
        near(0, 0.62, 0.62, 44, 27, 0.66, 0),
        ...(past > 0
          ? [near(Math.max(last, plan.on + 0.3), -0.3, 0, 24, 41, 0.92, 0)]
          : []),
        ...(now >= 0
          ? [near(touch + 0.12, PITCH * 0.62, 0, 4, 66, 0.98, -3)]
          : []),
      ];
  const closed = closing(plan, aspect, upright, scale, end);
  keys.push(closed);
  const seen =
    Math.tan((closed.angle * Math.PI) / 360) *
    closed.far *
    (upright ? aspect : 1 / Math.sin((closed.pitch * Math.PI) / 180));
  const half = Math.max(upright ? 2.9 : 3.2, seen * (upright ? 0.86 : 0.74));
  // Before it steps back the camera stays with what is being done.
  const before = keys[keys.length - 2] as Key;
  if (open - before.t > 0.2)
    keys.splice(keys.length - 1, 0, {
      ...before,
      t: open,
      far: before.far * 0.985,
      yaw: before.yaw - 0.8,
    });

  const lastX = (now >= 0 ? 1 : 0) * PITCH;
  const at = (t: number): Pose => {
    // How many pictures the film still has to go.
    let left = past;
    let speed = 0;
    let bow = 0;
    let claw: readonly [number, number] = [0, -1];
    for (const p of pulls) {
      const u = (t - p.from) / p.long;
      const done = pullOf(u - 0.03);
      const stop = t - p.from - p.long * 1.01;
      left -= done + settle(stop, 0.021, 13, 0.05);
      speed = Math.max(speed, u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0);
      bow +=
        u > 0
          ? 0.2 *
              Math.sin(Math.PI * clamp(u * 0.8)) ** 1.4 *
              (u < 1.25 ? 1 : 0) +
            settle(stop, -0.05, 9, 0.07)
          : 0;
      const stand =
        ramp(t, p.from - 0.075, p.from - 0.01) -
        ramp(t, p.from + p.long + 0.015, p.from + p.long + 0.075);
      if (stand > 0) claw = [-pullOf(u) * PITCH, mix(-0.3, 0.1, stand)];
    }
    const power = lightAt(t, plan.on);
    let flash = 0;
    const dark = new Float32Array(plan.frames.length).fill(1);
    shots.forEach((s, i) => {
      const since = t - s;
      flash += since < 0 ? 0 : Math.exp(-since / 0.045);
      dark[LEAD + i] =
        since < 0.012 ? 0 : 1 - Math.exp(-(since - 0.012) / 0.06);
    });

    const flat = {
      aside: 0,
      lift: 0,
      cup: 0.075,
      left: 0,
      right: 0,
      fold: 0,
      hang: 0,
      turn: 0,
      pressed: 0,
    };
    const films: Body[] = [];
    const joined = ramp(t, press1, press1 + PRESS * 0.6);
    // The piece that arrives gives what lies there a push.
    const nudge =
      now < 0
        ? 0
        : settle(t - touch, -0.03, 9, 0.06) +
          settle(t - rest - SLIDE * 0.93, -0.028, 9, 0.07);
    films.push({
      ...flat,
      first: 0,
      length: plan.length[0] * PITCH,
      at: (left - past + 0.5 - LEAD) * PITCH + nudge,
      left: 0.55,
      right: now < 0 ? 0.55 : 0.34 * (1 - joined),
    });
    const tapes: Body[] = [];
    if (now >= 0) {
      const k = clamp((t - piece) / FALL);
      // It drops, and the air under it slows it down.
      const high = (1 - k) ** 1.9;
      const lay = clamp((t - touch) / LAY);
      const fold =
        (1 - lay) ** 1.6 * mix(1.5, 1.05, ramp(k, 0.4, 1)) +
        settle(t - touch - LAY, 0.05, 8, 0.07);
      if (t > piece)
        films.push({
          ...flat,
          first: plan.first[1],
          length: PITCH,
          at: PITCH / 2 + 0.012 + high * (upright ? 5.4 : 1.9) + nudge * 0.6,
          aside: high * (upright ? -0.9 : 2.4),
          lift: (upright ? 2.4 : 5.4) * high,
          turn: -0.62 * (1 - k) ** 1.5,
          hang: 0.34 * (1 - k) * Math.cos(k * 5),
          fold,
          left: 0.1 * (1 - joined),
          right: 0.12 * (1 - ramp(t, press2, press2 + PRESS)),
          cup: mix(0.28, 0.07, ramp(t, touch, touch + LAY)),
        });
      // The rest of the film is pushed up to it.
      const s = clamp((t - rest) / SLIDE);
      const way = (1 - s) ** 2.6 * 13;
      films.push({
        ...flat,
        first: plan.first[2],
        length: plan.length[2] * PITCH,
        at: PITCH * 1.5 + 0.024 + way + nudge * 0.4,
        aside: 0.3 * (1 - s) ** 1.5,
        turn: -0.03 * (1 - s),
        left: mix(0.3, 0.16, s) * (1 - ramp(t, press2, press2 + PRESS)),
        right: 0.6,
      });
      for (const [i, from] of [press1, press2].entries()) {
        const drop = clamp((t - from + 0.24) / 0.24);
        const run = clamp((t - from) / PRESS);
        if (drop > 0)
          tapes.push({
            ...flat,
            first: -1,
            length: TAPE,
            at: PITCH * (i + 0.5) + 0.006 + i * 0.012 - TAPE / 2,
            aside: -1.6 * (1 - drop) ** 2,
            lift: (1 - drop) ** 1.8 * 3.4,
            pressed:
              ACROSS * 1.12 * (run * run * (3 - 2 * run) * 0.6 + run * 0.4),
            turn: 0.05 * (1 - drop),
          });
      }
    }

    const cam = along(keys, t);
    // It never stands quite still.
    const late = Math.max(0, t - end);
    const drift = Math.max(0, t - open);
    const k: Key = {
      ...cam,
      yaw: cam.yaw - 0.55 * late - 0.25 * drift,
      far: cam.far * (1 - 0.004 * late),
    };
    // Sharp is first the claw in front, then the picture that is shot.
    const front =
      past > 0 ? 1.1 * (1 - ramp(t, (shots[0] ?? 0) - 0.3, shots[0] ?? 0)) : 0;
    const sharp: V3 = add(
      [mix(clamp(k.to[0], -0.4, lastX), k.to[0], ramp(t, open, end)), 0.1, 0],
      seat([0, 0, upright ? 0 : front], upright),
    );
    return {
      power,
      flash,
      dark,
      films,
      tapes,
      bow,
      claw,
      lens: lensOf(k, upright, sharp, mix(0.13, 0.1, ramp(t, open, end))),
    };
  };
  return { half, at };
};
