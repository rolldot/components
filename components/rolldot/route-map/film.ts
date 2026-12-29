/**
 * What happens when: the cord winds, runs and tightens, the plates come down, the camera follows its end
 * and rises to the whole route. Every value follows from the time alone.
 */
import {
  cornersOf,
  type Layout,
  type Leg,
  PITCH,
  PLATE,
  type Plate,
  REEL,
} from "./layout";
import { runOf, secondsOf, WIND } from "./sample";
import {
  type Camera,
  clamp,
  depthOf,
  eyeOf,
  gapToLine,
  gapToShape,
  lensOf,
  mix,
  mix3,
  type P3,
  RAD,
  TAU,
} from "./view";

/** Starts and ends at rest, without a jolt. */
const glide = (x: number) => {
  const k = clamp(x);
  return k * k * k * (10 + k * (6 * k - 15));
};
const smooth = (x: number) => {
  const k = clamp(x);
  return k * k * (3 - 2 * k);
};

/* -------------------------------------------------------------------- times */

export type Beat = {
  /** The cord leaves, reaches the next pin, and is wound around it. */
  leave: number;
  reach: number;
  done: number;
};
export type Plan = {
  layout: Layout;
  seconds: number;
  beats: Beat[];
  /** When the plate of each pin comes down. */
  lands: number[];
  start: Camera;
  /** When the camera begins to rise and when it is up, but for a last share it takes until the end. */
  rise: readonly [number, number];
  rest: number;
  /** Where the end of the cord is, sampled for the calm path the camera follows. */
  trail: P3[];
  /** The same way, less calm: what the lens is sharp on. */
  sharp: P3[];
  /** How far the camera steps back so that the end of the cord stays in the picture. */
  room: number[];
  /** Where each plate comes from, seen from its place. */
  from: P3[];
};

const EVERY = 1 / 60;
/** Around a pin the cord runs this much faster. */
const FLY = 0.42;

/** Way of the end of the cord along one leg and around the pin after it, from 0 to 1. */
const shareOf = (leg: readonly Leg[], angle: number) => {
  const l = leg.reduce((s, r) => s + r.length, 0);
  return l / (l + angle * REEL * FLY);
};

export const planOf = (layout: Layout): Plan => {
  const { legs, reels, pins } = layout;
  const n = legs.length;
  const run = runOf(n);
  const weights = legs.map(
    (l) => 0.5 + Math.sqrt(l.reduce((s, r) => s + r.length, 0)),
  );
  const sum = weights.reduce((s, w) => s + w, 0);
  let t = WIND;
  const beats = legs.map((leg, i): Beat => {
    const leave = t;
    t += (run * weights[i]) / sum;
    const share = shareOf(leg, reels[i + 1].angle);
    // Where the glide has covered the straight part.
    let [a, b] = [0, 1];
    for (let k = 0; k < 24; k++) {
      const m = (a + b) / 2;
      if (glide(m) < share) a = m;
      else b = m;
    }
    return { leave, reach: leave + (t - leave) * a, done: t };
  });
  const lands = pins.map((_, p) => {
    const i = reels.findIndex((r) => r.pin === p);
    // The plate comes down when the cord has been wound and leaves again.
    return i <= 0 ? WIND * 0.62 : beats[i - 1].done - 0.12;
  });
  const seconds = secondsOf(n);

  // The first picture: low beside the first pin, looking along the cord at an angle.
  const { camera, format } = layout;
  const dir = legs[0][0].dir;
  const heading = Math.atan2(dir[1], dir[0]) / RAD;
  const options = [heading - 90 - 46, heading - 90 + 46].map((a) => {
    let v = a;
    while (v > 180) v -= 360;
    while (v < -180) v += 360;
    return clamp(v, -58, 46);
  });
  const turn =
    Math.abs(options[0] - camera.turn) < Math.abs(options[1] - camera.turn)
      ? options[0]
      : options[1];
  const first = reels[0];
  const tall = format.height > format.width * 1.2;
  // The first plate comes down beside the pin. The camera leans over far enough to catch its name.
  const plate = layout.plates[first.pin];
  const [px, py] = [plate.x - first.at[0], plate.y - first.at[1]];
  const lean = Math.min(0.36, (tall ? 0.09 : 0.14) / Math.hypot(px, py));
  const start: Camera = {
    on: [
      first.at[0] + dir[0] * 0.035 + px * lean,
      first.at[1] + dir[1] * 0.035 + py * lean,
      first.z + PITCH * 0.6,
    ],
    wide: tall ? 0.36 : format.width > format.height * 1.2 ? 0.5 : 0.4,
    turn,
    tilt: 69,
    fov: camera.fov,
  };
  // A plate in front of the first pin would hide the cord. It waits until the camera has left.
  const eye = eyeOf(start);
  const look = lensOf(eye, format.width);
  const foot: P3 = [first.at[0], first.at[1], 0];
  const head: P3 = [first.at[0], first.at[1], pins[first.pin].top];
  if (
    [0, 0.1, 0.2, 0.3].some((up) => {
      const shape = cornersOf(plate, layout.yaw, PLATE.z + up);
      return (
        gapToLine(shape.map(look), look(foot), look(head)) < 40 &&
        shape.some((p) => depthOf(eye, p) < depthOf(eye, foot))
      );
    })
  )
    lands[first.pin] = beats[0].reach + 0.1;
  // A cord that leaves the map on one side and comes back on the other needs the whole map in the picture.
  const over = legs.findIndex((l) => l.length > 1);
  const up = beats[n - 1].reach + 0.45;
  const rise = [
    0.5,
    over >= 0 ? Math.max(1.6, Math.min(up, beats[over].reach)) : up,
  ] as const;
  const plan: Plan = {
    layout,
    seconds,
    beats,
    lands,
    start,
    rise,
    rest: over >= 0 ? 0.06 : 0.035,
    trail: [],
    sharp: [],
    room: [1],
    from: [],
  };
  const count = Math.ceil(seconds / EVERY) + 1;
  const raw = Array.from(
    { length: count },
    (_, i) => tipOf(plan, i * EVERY).at,
  );
  // The camera does not twitch with every pin: it follows the way of the last and the next half second.
  const calm = (span: number) =>
    raw.map((_, i): P3 => {
      let [x, y, z, w] = [0, 0, 0, 0];
      for (let j = -span; j <= span; j++) {
        const p = raw[clamp(i + j, 0, count - 1)];
        const g = Math.exp(-((j / span) ** 2) * 3.2);
        x += p[0] * g;
        y += p[1] * g;
        z += p[2] * g;
        w += g;
      }
      return [x / w, y / w, z / w];
    });
  plan.trail = calm(34);
  plan.sharp = calm(9);
  const short = raw.map((_, i) => {
    const [x, y] = tipInPicture(plan, i * EVERY);
    return Math.max(0, Math.max(Math.abs(x), Math.abs(y)) / 0.9 - 1);
  });
  if (short.some((v) => v > 0)) {
    const wide = short.map((_, i) => {
      let most = 0;
      for (let j = -50; j <= 50; j++)
        most = Math.max(most, (short[i + j] ?? 0) * Math.exp(-((j / 26) ** 2)));
      return most;
    });
    plan.room = wide.map((_, i) => {
      let [sum, w] = [0, 0];
      for (let j = -12; j <= 12; j++) {
        const g = Math.exp(-((j / 7) ** 2));
        sum += (wide[i + j] ?? 0) * g;
        w += g;
      }
      return 1 + (1.12 * sum) / w;
    });
  }
  plan.from = layout.plates.map((p) => entryOf(plan, p));
  return plan;
};

/** The shortest way for a plate to come in from outside the picture, in the direction of one of its four edges. */
const entryOf = (plan: Plan, p: Plate): P3 => {
  const { format, yaw } = plan.layout;
  const { camera } = cameraAt(plan, plan.lands[p.pin]);
  const look = lensOf(eyeOf(camera), format.width);
  const [c, s] = [Math.cos(camera.turn * RAD), Math.sin(camera.turn * RAD)];
  const seenAt = ([x, y, z]: P3, far: number) =>
    cornersOf(
      { ...p, x: p.x + x * far, y: p.y + y * far },
      yaw,
      PLATE.z + HIGH + z * far,
    ).map(look);
  const outside = (way: P3, far: number) => {
    const seen = seenAt(way, far);
    const [w, h] = [format.width / 2 + 24, format.height / 2 + 24];
    return (
      seen.every((q) => q[0] > w) ||
      seen.every((q) => q[0] < -w) ||
      seen.every((q) => q[1] > h) ||
      seen.every((q) => q[1] < -h)
    );
  };
  const ways: P3[] = [
    [0, 0, 1.3],
    [-s, c, 0],
    [s, -c, 0],
    [c, s, 0],
    [-c, -s, 0],
  ];
  // Not across a plate that lies there already, if there is another way.
  const lying = plan.layout.plates
    .filter((o) => plan.lands[o.pin] < plan.lands[p.pin])
    .map((o) => cornersOf(o, yaw).map(look));
  let best: P3 = [0, 0, 0];
  let least = Number.POSITIVE_INFINITY;
  for (const way of ways) {
    let far = 0;
    while (far < 3 && !outside(way, far)) far += 0.04;
    const crosses = [0.2, 0.4, 0.6, 0.8, 1].some((k) =>
      lying.some((o) => gapToShape(o, seenAt(way, far * k)) < 4),
    );
    const cost = far + (crosses ? 1 : 0);
    if (far < 3 && cost < least) {
      least = cost;
      best = [way[0] * far, way[1] * far, way[2] * far];
    }
  }
  return best;
};

/* --------------------------------------------------------------------- cord */

/** A piece of cord as it is drawn: a line that may hang or swing by `bow` in its middle. */
export type Rod = {
  from: P3;
  to: P3;
  bow: P3;
  /** Length of cord before it, which carries the twist on. */
  before: number;
};
export type Tip = { at: P3; dir: P3; leg: number; k: number; angle: number };

/** The end of the cord at a time. */
const tipOf = (plan: Plan, t: number): Tip => {
  const { reels, legs } = plan.layout;
  const around = (i: number, angle: number): Tip => {
    const r = reels[i];
    const a = r.start - angle;
    return {
      at: [
        r.at[0] + Math.cos(a) * REEL,
        r.at[1] + Math.sin(a) * REEL,
        r.z + (angle / TAU) * PITCH,
      ],
      dir: [Math.sin(a), -Math.cos(a), PITCH / TAU / REEL],
      leg: i,
      k: 0,
      angle,
    };
  };
  if (t < plan.beats[0].leave)
    // It is already being wound when the scene begins.
    return around(0, reels[0].angle * mix(0.3, 1, smooth(t / (WIND * 0.92))));
  let i = 0;
  while (i < plan.beats.length - 1 && t >= plan.beats[i + 1].leave) i++;
  const { leave, done } = plan.beats[i];
  const share = shareOf(legs[i], reels[i + 1].angle);
  const p = glide((t - leave) / (done - leave));
  if (p < share) {
    const k = p / share;
    const all = legs[i].reduce((s, l) => s + l.length, 0);
    let way = k * all;
    let run = legs[i][0];
    for (const l of legs[i]) {
      run = l;
      if (way <= l.length) break;
      if (l !== legs[i][legs[i].length - 1]) way -= l.length;
    }
    return {
      at: mix3(run.from, run.to, clamp(way / run.length)),
      dir: [run.dir[0], run.dir[1], (run.to[2] - run.from[2]) / run.length],
      leg: i,
      k,
      angle: 0,
    };
  }
  return around(i + 1, (reels[i + 1].angle * (p - share)) / (1 - share));
};

export type Strings = {
  rods: Rod[];
  /** Per reel: how far it is wound, in radians. Below 0 it is not there yet. */
  wound: number[];
  /** Steel ends of the cord: from, to. */
  ends: { from: P3; to: P3 }[];
};

const END = 0.034;
const LAP = 0.004;
const along = (l: Leg, way: number): P3 => {
  const [x, y, z] = l.from;
  const rise = (l.to[2] - z) / l.length;
  return [
    x + l.dir[0] * way,
    y + l.dir[1] * way,
    z + rise * Math.max(0, Math.min(way, l.length)),
  ];
};

export const stringsAt = (plan: Plan, t: number): Strings => {
  const { reels, legs, tails } = plan.layout;
  const tip = tipOf(plan, t);
  const rods: Rod[] = [];
  const wound = reels.map(() => -1);
  let before = 0;
  const started = t >= plan.beats[0].leave;
  wound[0] = started ? reels[0].angle : tip.angle;
  before += reels[0].angle * REEL;
  legs.forEach((leg, i) => {
    const { leave, reach, done } = plan.beats[i];
    if (t < leave) return;
    const all = leg.reduce((s, l) => s + l.length, 0);
    const k = tip.leg === i && t < reach ? tip.k : 1;
    let way = k * all;
    // Slack while it runs, a short swing when it tightens.
    const late = t - reach;
    const slack = 0.02 * Math.min(1.4, all);
    const swing =
      late < 0
        ? smooth(k * 3)
        : Math.exp(-late / 0.15) * Math.cos(late * TAU * 7.5);
    const sway =
      late < 0 ? 0 : Math.exp(-late / 0.17) * Math.sin(late * TAU * 7.5);
    for (const l of leg) {
      if (way <= 1e-4) break;
      const part = Math.min(1, way / l.length);
      const share = (part * l.length) / all;
      // A little longer than its way, so that it runs into the reels without a gap.
      const first = l === leg[0];
      const full = part === 1 && l === leg[leg.length - 1];
      rods.push({
        from: first ? along(l, -LAP) : l.from,
        to: full ? along(l, l.length + LAP) : mix3(l.from, l.to, part),
        bow: [
          -l.dir[1] * 0.011 * sway * share,
          l.dir[0] * 0.011 * sway * share,
          -slack * swing * share,
        ],
        before: before - (first ? LAP : 0),
      });
      way -= l.length;
      before += l.length;
    }
    if (t >= reach) wound[i + 1] = t >= done ? reels[i + 1].angle : tip.angle;
    before += reels[i + 1].angle * REEL;
  });
  const ends: Strings["ends"] = [];
  const cap = (at: P3, dir: P3) => {
    const l = Math.hypot(...dir) || 1;
    const d: P3 = [dir[0] / l, dir[1] / l, dir[2] / l];
    ends.push({
      from: [at[0] - d[0] * 0.006, at[1] - d[1] * 0.006, at[2] - d[2] * 0.006],
      to: [at[0] + d[0] * END, at[1] + d[1] * END, at[2] + d[2] * END],
    });
  };
  const tailTo = (l: Leg, k: number, at: number) => {
    const to = mix3(l.from, l.to, k);
    rods.push({ from: along(l, -LAP), to, bow: [0, 0, 0], before: at - LAP });
    cap(to, [l.dir[0], l.dir[1], (l.to[2] - l.from[2]) / l.length]);
  };
  tailTo(tails[0], 1, 0);
  // At the last pin the end comes off the reel and stands still.
  const last = plan.beats[plan.beats.length - 1].done;
  if (t >= last)
    tailTo(tails[1], glide((t - last) / 0.3) * 0.98 + 0.02, before);
  else cap(tip.at, tip.dir);
  return { rods, wound, ends };
};

/* ------------------------------------------------------------------- plates */

export type Pose = {
  at: P3;
  /** Its two directions on the plate. */
  x: P3;
  y: P3;
  /** Its shadow comes up while it flies in, from 0 to 1. */
  shade: number;
};
const FALL = 0.5;
const HIGH = 0.38;
export const poseAt = (plan: Plan, i: number, t: number): Pose | null => {
  const p = plan.layout.plates[i];
  const s = (t - plan.lands[i]) / FALL;
  if (s <= 0) return null;
  const { yaw } = plan.layout;
  const late = Math.max(0, t - plan.lands[i] - FALL);
  const fall = s < 1 ? 1 - s ** 2.1 * (1.55 - 0.55 * s) : 0;
  const ring = s < 1 ? 0 : Math.exp(-late / 0.075);
  // It comes down a little askew and rocks once before it lies.
  const lean = 0.16 * fall + 0.035 * ring * Math.sin(late * TAU * 6.5);
  const z =
    PLATE.z +
    fall * (HIGH + plan.from[i][2]) +
    0.006 * ring * Math.abs(Math.sin(late * TAU * 6.5));
  const [c, sn] = [Math.cos(yaw), Math.sin(yaw)];
  const [cl, sl] = [Math.cos(lean), Math.sin(lean)];
  const [cr, sr] = [Math.cos(lean * 0.6), Math.sin(lean * 0.6)];
  // Turned around its long side first, then around the short one.
  const x: P3 = [c * cr, sn * cr, -sr];
  const y: P3 = [-sn * cl + c * sr * sl, c * cl + sn * sr * sl, cr * sl];
  const away = Math.max(0, 1 - s) ** 2;
  const [ox, oy] = plan.from[i];
  return {
    at: [p.x + ox * away, p.y + oy * away, z],
    x,
    y,
    // The shadow falls in from the other side. It waits for the plate, or it would be a stain for some frames.
    shade: smooth((s - 0.45) / 0.4),
  };
};

/* ------------------------------------------------------------------- camera */

export type View = Camera & {
  /** Distance of the sharp plane and radius of the lens, in plate units. */
  focus: number;
  lens: number;
};

/** Where the camera stands, and how far it has come on its way from the first picture to the last. */
const cameraAt = (plan: Plan, time: number) => {
  const { layout, start, rise, seconds } = plan;
  const end = layout.camera;
  const t = clamp(time, 0, seconds);
  // Nearly all of the way with the cord, the last of it slowly to the end of the scene.
  const main = glide(clamp((t - rise[0]) / (rise[1] - rise[0])) ** 1.22);
  const slow = smooth((t - rise[0]) / (seconds + 0.25 - rise[0]));
  const rest = plan.rest;
  const k = (1 - rest) * main + rest * slow;
  const push = 1 - 0.1 * smooth(t / 1.6) * (1 - main);
  const step = Math.min(plan.trail.length - 1.001, t / EVERY);
  const i = Math.floor(step);
  const room = mix(plan.room[i] ?? 1, plan.room[i + 1] ?? 1, step - i);
  const wide =
    Math.exp(mix(Math.log(start.wide), Math.log(end.wide), k)) * push * room;
  const at = mix3(plan.trail[i], plan.trail[i + 1], step - i);
  // It leaves the pin for the end of the cord, and the end of the cord for the whole.
  const follow = smooth((t - 0.35) / 1.1);
  const whole = smooth((k - 0.42) / 0.56);
  const on = mix3(mix3(start.on, at, follow), end.on, whole);
  const camera: Camera = {
    on,
    wide,
    turn: mix(start.turn + 5 * smooth(t / 1.8), end.turn, k),
    tilt: mix(start.tilt, end.tilt, k ** 1.25),
    fov: end.fov,
  };
  return { camera, k, t, i, between: step - i };
};

export const viewAt = (
  plan: Plan,
  time: number,
  depths: readonly [number, number],
): View => {
  const { layout } = plan;
  const { camera, k, t, i, between } = cameraAt(plan, time);
  const eye = eyeOf(camera);
  // Sharp is the reel at first, then the end of the cord.
  const reel = layout.reels[0];
  const tip = mix3(plan.sharp[i], plan.sharp[i + 1], between);
  const near = mix(
    depthOf(eye, [reel.at[0], reel.at[1], reel.z + PITCH]) - 0.012,
    depthOf(eye, tip),
    smooth((t - WIND * 0.9) / 0.6),
  );
  const final = (2 * depths[0] * depths[1]) / (depths[0] + depths[1]);
  const focus = mix(near, final, smooth((k - 0.7) / 0.3));
  // Half a pixel of blur on the nearest and the farthest plate at the end, a deep blur up close.
  const px = layout.format.width / 2 / eye.tan;
  const most = 1.15 / px / Math.max(1e-6, 1 / depths[0] - 1 / final);
  const lens = mix(0.0165, Math.min(0.03, most), smooth(k * 1.1));
  return { ...camera, focus, lens };
};

/** Where the end of the cord is in the picture, from -1 to 1. */
export const tipInPicture = (plan: Plan, t: number) => {
  const { format } = plan.layout;
  const p = lensOf(
    eyeOf(cameraAt(plan, t).camera),
    format.width,
  )(tipOf(plan, t).at);
  return [p[0] / (format.width / 2), p[1] / (format.height / 2)] as const;
};
