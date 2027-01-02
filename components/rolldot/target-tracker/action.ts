import { motionClamp, motionEase } from "@/lib/rolldot/product-motion";

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const span = (x: number, a: number, b: number) =>
  motionClamp((x - a) / Math.max(1e-4, b - a));
/** Quick at first, and then it settles. */
const arrive = (p: number) => 1 - (1 - motionClamp(p)) ** 3;

/** The share of the way that the last drop brings. On the way down it only falls back, and changes next to nothing. */
const LAST = { up: 0.07, down: 0.02 };

/** Where everything is on the glass, in lengths of its radius. */
export type Plan = {
  /** Where the liquid starts, where the goal is engraved, and where the rim ends. */
  floor: number;
  line: number;
  top: number;
  inner: number;
  /** Half the width of the print, measured along the glass. */
  arc: number;
  /** Size of the title, of the percentage and of the line below it. */
  small: number;
  big: number;
  rest: number;
  /** The line the percentage stands on. */
  base: number;
  /** So much of the picture the glass needs, from top to bottom. */
  high: number;
  aspect: number;
};

/** A wide picture gets a low glass, a tall one a tall glass. */
export function planFor(aspect: number): Plan {
  const room = 2.16 / aspect;
  const top = Math.min(2.78, Math.max(1.69, room * 0.72));
  const tall = motionClamp((top - 1.69) / 1.09);
  const line = top - 0.29;
  const big = mix(0.72, 0.86, tall);
  const rest = mix(0.15, 0.178, tall);
  return {
    floor: 0.2,
    line,
    top,
    inner: 0.875,
    arc: 0.86,
    small: mix(0.118, 0.13, tall),
    big,
    rest,
    base: (0.32 + line) / 2 - (0.72 * big - 1.3 * rest) / 2,
    high: Math.max((top + 0.2) * 1.13, room),
    aspect,
  };
}

/** The parts of the move, in frames at 30 fps: the pour, the wait for the last drop, and its landing. */
function partsOf(length: number) {
  const all = Math.max(0.001, length);
  const tail = Math.min(0.63 * all, 38);
  return {
    all,
    tail,
    k: tail / 38,
    /** Below 60 frames the stream starts and tears off faster, too. */
    brisk: Math.min(1, all / 60),
    poured: all - tail,
    hit: all - tail * 0.237,
  };
}

/** How much of the way is done at a frame, from 0 to exactly 1. */
export function wayAt(frame: number, length: number, down = false) {
  const drop = down ? LAST.down : LAST.up;
  const { all, poured, hit } = partsOf(length);
  if (frame >= all) return 1;
  if (frame <= 0) return 0;
  const p = motionClamp(frame / poured);
  return (
    (1 - drop) * (0.3 * p + 0.7 * p * p * (3 - 2 * p)) +
    drop * motionEase(span(frame, hit, all))
  );
}

/** The same moment, larger or smaller. However large, the print on the glass stays in the picture. */
export function zoomed(plan: Plan, moment: Moment, size: number): Moment {
  // Close up a smaller glass would let half of the percentage into the picture.
  const scale = size < 1 ? mix(size, 1, moment.near) : size;
  const high = Math.max(
    moment.high / scale,
    Math.min(moment.high, 1.84 / plan.aspect),
  );
  // The print is one radius nearer than the middle the picture is measured at.
  const [eye, far] = moment.eye;
  const seen = (y: number) => eye - ((eye - y) * far) / (far - 1);
  const [low, top] = [
    seen(plan.base - plan.rest * 1.75),
    seen(plan.line + 0.22),
  ];
  const held = Math.min(
    low + high / 2,
    Math.max(top - high / 2, moment.middle),
  );
  // Close up it is as large as it can be already, and nothing moves.
  const part = scale > 1 ? (1 - high / moment.high) / (1 - 1 / scale) : 0;
  const middle = mix(moment.middle, held, part);
  return { ...moment, high, middle };
}

export type Run = { angle: number; end: number; width: number; seed: number };
/** One moment: what the shader has to know to draw it. */
export type Moment = {
  /** Height and distance of the eye, and how far the glass is turned to it. */
  eye: [number, number];
  turn: number;
  /** How close the camera is, from the whole glass at 0 to the last drop at 1. */
  near: number;
  /** Height in the middle of the picture, and how much of the world it shows from top to bottom. */
  middle: number;
  high: number;
  level: number;
  ripple: [number, number];
  ring: [number, number];
  /** How far the surface climbs the wall. */
  crest: number;
  tilt: [number, number];
  /** What the drop, or the strand drawn up, does to the middle of the surface. */
  dent: [number, number];
  drop: [number, number, number, number];
  long: number;
  stream: [number, number, number];
  tip: number;
  bulge: number;
  runs: Run[];
  puddle: number;
  /** How much of what ran over has drained off the glass again. */
  dry: number;
  sheen: number;
};

/** The tracks the liquid takes when it runs over: from how much on, where, how wide. */
const TRACKS = [
  { from: 0.03, angle: 1.1, width: 0.05, seed: 1.3 },
  { from: 0.2, angle: -1.12, width: 0.058, seed: 4.1 },
  { from: 0.5, angle: 1.34, width: 0.038, seed: 7.7 },
];

/** Everything about one moment, from the frame alone. `from` and `to` are shares of the goal. */
export function momentAt(
  plan: Plan,
  from: number,
  to: number,
  frame: number,
  length: number,
): Moment {
  const { floor, line, top, aspect } = plan;
  const { all, k, brisk, poured, hit } = partsOf(length);
  const full = (top - floor) / (line - floor);
  const up = to > from;
  const down = to < from;
  const shareAt = (at: number) => mix(from, to, wayAt(at, length, down));
  const part = shareAt(frame);
  const heightOf = (share: number) =>
    floor + (line - floor) * Math.min(full, share);
  const level = heightOf(part);
  const last = heightOf(to);
  const since = frame - hit;
  const after = frame - all;
  const rest = top + 0.3;

  // The liquid keeps trembling while something runs in, and for a while after.
  const moves = up || down ? 1 : 0;
  const pouring =
    moves *
    span(frame, 0, 3) *
    (1 - span(frame, poured - 2 * brisk, poured + 9 * brisk));
  // The wave of the last drop is as high as it is. Close to the goal it just touches the line.
  const TOP = 7.5;
  const gap = line - heightOf(shareAt(hit + TOP));
  const reach =
    moves * (to < 1 ? Math.min(0.056, Math.max(0.008, gap + 0.003)) : 0.03);
  let crest = 0;
  let ring: Moment["ring"] = [0, 0];
  let dent: Moment["dent"] = [0, 0.1];
  const tilt: Moment["tilt"] = [
    pouring * 0.008 * Math.sin(frame * 0.62),
    pouring * 0.005 * Math.cos(frame * 0.47),
  ];
  if (moves && since > 0) {
    crest =
      since < TOP
        ? reach * motionEase(span(since, 3, TOP))
        : reach *
          Math.exp(-(since - TOP) / 11) *
          Math.cos((since - TOP) * 0.46);
    const calm = Math.exp(-since / 24) * span(since, 4, 16);
    ring = [0.015 * (1 - since / 9), mix(0.08, 0.9, since / TOP)];
    if (since > 9) ring = [0, 0];
    tilt[0] += reach * 0.55 * calm * Math.sin(since * 0.3);
    tilt[1] += reach * 0.3 * calm * Math.sin(since * 0.24 + 0.6);
    dent =
      since < 2.6
        ? [-0.075 * Math.sin((since / 2.6) * Math.PI), 0.13]
        : [0.13 * Math.sin(span(since, 2.6, 10) * Math.PI), 0.06];
  }

  // The stream: it falls out of the pipe, runs, and tears off. On the way down it is drawn up out of the glass.
  // Either way the tip stays above the rim, where the last drop can be seen.
  let stream: Moment["stream"] = [0, 0, 0];
  let drop: Moment["drop"] = [0, 0, 0, 0];
  let long = 1;
  const torn = poured - 1;
  if (moves && frame > 0 && frame < torn + 5 * brisk) {
    const head = span(frame, 0, 3.2 * Math.min(1, k * 2)) ** 1.6;
    const tail = span(frame, torn, torn + 5 * brisk) ** 1.6;
    const wide = 0.052 * (1 - 0.45 * span(frame, poured - 8 * k, torn));
    const [pipe, foot] = [rest + 0.1, level - 0.1];
    stream = [
      wide * (1 - 0.5 * tail),
      up ? mix(rest, foot, head) : mix(foot, rest, tail),
      up ? mix(pipe, level, tail) : mix(foot, pipe, head),
    ];
    if (down) dent = [0.05 * head * (1 - tail), 0.12];
  }
  // In a moment that short there is no time for a last drop.
  if (moves && k > 0.3) {
    // The last drop fills, hangs, grows a neck, and lets go.
    const fall =
      Math.min(9, 5 * Math.sqrt(Math.max(0.2, rest - level) / 0.6)) * k;
    const leave = hit - fall;
    const grown = motionEase(span(frame, torn + 1, leave - 7 * k));
    const neck = motionEase(span(frame, leave - 5 * k, leave));
    const shiver = 0.005 * Math.sin(frame * 1.1) * grown * (1 - neck);
    const hang = 0.02 + 0.095 * grown + 0.085 * neck + shiver;
    if (frame > torn + 1 && frame < leave) {
      drop = [
        rest - hang,
        0.03 + 0.05 * grown,
        rest + 0.01,
        0.046 * (1 - 0.62 * neck),
      ];
      long = 1 + 0.12 * neck;
    } else if (frame >= leave && since < 0.6) {
      const t = span(frame, leave, hit);
      drop = [mix(rest - 0.2, level, 0.25 * t + 0.75 * t * t), 0.08, 0, 0];
      long = 1 + 0.16 * Math.cos(t * 7);
    } else if (since > 6 && since < 14) {
      // A small one jumps out of the splash and falls back.
      const t = (since - 6) / 8;
      drop = [level + 0.1 + 0.62 * t * (1 - t) - 0.14 * t, 0.026, 0, 0];
    }
  }
  // What is more than the glass holds stands above the rim, and then it runs.
  const most = Math.max(from, part) - full;
  const over = part - full;
  const bulge =
    span(over, -0.035, 0.03) *
    (0.05 +
      0.012 *
        Math.sin(frame * 0.5) *
        (pouring + Math.exp(-Math.max(0, since) / 12) * moves));
  /** The frame at which the amount gets across a share. */
  const when = (share: number) => {
    let [a, b] = [0, all];
    for (let i = 0; i < 24; i++) {
      const m = (a + b) / 2;
      if (shareAt(m) < share === up) a = m;
      else b = m;
    }
    return b;
  };
  const runs: Run[] = [];
  let puddle = 0;
  for (const track of TRACKS) {
    if (most < track.from) continue;
    const share = full + track.from;
    const age = from >= share ? 1000 : frame - when(share);
    const fallen = span(age, 0, 15 * Math.sqrt(top / 1.7)) ** 1.7;
    runs.push({ ...track, end: mix(top - 0.02, -0.05, fallen) });
    if (track === TRACKS[0])
      puddle =
        arrive(span(age, 12, 44)) *
        Math.sqrt(motionClamp((most - 0.02) / 0.95));
  }

  // Once the level is below the rim nothing follows, and what hangs on the glass drains off.
  const dry =
    down && from > full && to < full
      ? motionEase(span(frame - when(full), 0, 24))
      : 0;

  // The camera: the whole glass, down to the level of the line for the wait, and back.
  const close =
    motionEase(span(frame, poured - 5 * k, poured + 8 * k)) *
    span(length, 22, 44) *
    moves;
  const back = arrive(span(after, -1.5, 12) ** 1.6);
  const empty = (1 - motionClamp(to)) ** 2;
  const spread = puddle * 0.5;
  const first = {
    // Here the title stands clear of the lights on both sides of the glass.
    turn: -0.03,
    y: line + 1.25,
    z: 7.4,
    low: -0.44,
    high: rest + 0.12,
  };
  const wide = 1.84 / aspect;
  // The percentage is in the picture as a whole, or not at all.
  const near = {
    turn: 0.05,
    y: line + 0.05 + 0.4 * motionClamp((line - last - 0.15) * 1.5),
    z: 6.5,
  };
  // The print is on the front of the glass, so it is nearer than the middle the picture is measured at.
  const seen = (y: number) => near.y - ((near.y - y) * near.z) / (near.z - 1);
  const above = seen(plan.base + plan.big * 0.73) + 0.015;
  const whole = wide > 1.3 || seen(last - 0.04) < above;
  const low = whole
    ? Math.min(seen(plan.base - plan.rest * 1.75), seen(last - 0.1))
    : above;
  const nearHigh = Math.max(rest + 0.17 - low, wide);
  const firstHigh = Math.max(first.high - first.low, plan.high);
  const end = {
    turn: 0,
    y: line + 0.03 + 0.95 * empty,
    z: 8,
    middle: (top - 0.2) / 2 - 0.07 * empty - 0.1 * spread,
    high: plan.high * (1 + 0.05 * empty + 0.2 * spread),
  };
  const start = {
    ...first,
    middle: first.high - firstHigh / 2,
    high: firstHigh,
  };
  const there = { ...near, middle: low + nearHigh / 2, high: nearHigh };
  // Where nothing changes there is nothing to lean in for.
  const goal = moves ? back : 1;
  const blend = (key: "turn" | "y" | "z" | "middle") =>
    mix(mix(start[key], there[key], close), end[key], goal);
  const zoom = Math.exp(
    mix(
      mix(Math.log(start.high), Math.log(there.high), close),
      Math.log(end.high),
      goal,
    ),
  );
  return {
    eye: [blend("y"), blend("z")],
    turn: blend("turn"),
    near: close * (1 - goal),
    middle: blend("middle"),
    high: zoom,
    level,
    ripple: [0.011 * pouring, frame * (up ? 1.25 : -1.25)],
    ring,
    crest,
    tilt,
    dent,
    drop,
    long,
    stream,
    tip: rest,
    bulge,
    runs,
    puddle,
    dry,
    sheen: mix(-5, 5, span(after, moves ? 6 : -40, moves ? 62 : 30)),
  };
}
