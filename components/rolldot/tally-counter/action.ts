import { clamp, ease, mix } from "./math";

/**
 * The film in seconds: a few single clicks, then faster than anybody can press, a hard stop one short of the goal,
 * silence, a lever that does not quite dare, and the one click everybody waited for.
 */
export type Times = {
  from: number;
  to: number;
  /** The single clicks. */
  clicks: number[];
  /** From where to where it races, if there is enough to count. */
  race: readonly [number, number] | null;
  /** It stands one short of the goal. */
  stop: number;
  /** The lever goes half way down, and up again. */
  dare: number;
  /** The last click begins. */
  last: number;
  /** For every ring from the right: when it is taken along, and how long it needs. */
  carry: { at: number; long: number }[];
  /** The first figure hangs between two places, and lets go. */
  hang: number;
  drop: number;
  /** It falls into place. */
  home: number;
  end: number;
  /** How much of a race it is, from 0 to 1. It shakes that hard. */
  wild: number;
};

const FIRST = [0.24, 0.66, 1.0, 1.26, 1.46];
/** With so few to count every single one is a click. */
const FEW = 14;
const DARE = 0.8;
/** So long the number stands there at the end: it has come to rest after a quarter of a second, and then there is time to read it. */
const REST = 1.9;

export const timesFor = (from: number, to: number): Times => {
  const all = to - 1 - from;
  const clicks: number[] = [];
  if (all <= FEW) {
    let t = 0.24;
    for (let k = 0; k < all; k++) {
      clicks.push(t);
      t += Math.max(0.1, 0.42 * 0.83 ** k);
    }
  } else clicks.push(...FIRST);
  const resting = clicks[clicks.length - 1] ?? 0;
  const left = all - clicks.length;
  const race =
    left > 0
      ? ([
          resting + 0.13,
          resting + 0.13 + 0.55 + 0.155 * Math.log10(left),
        ] as const)
      : null;
  const stop = race ? race[1] : resting + 0.12;
  const dare = stop + (all ? 0.78 : 0.3);
  const last = dare + DARE + 0.34;
  const figures = String(to).length;
  const tougher = figures > 5 ? 1.17 : 1.28;
  let at = last + 0.1;
  const carry = Array.from({ length: figures }, (_, k) => {
    const long = 0.15 * tougher ** k;
    const own = { at, long };
    at += long * 0.6;
    return own;
  });
  const front = carry[figures - 1] ?? { at, long: 0.2 };
  const hang = front.at + 0.24;
  const drop = hang + 0.42;
  const home = drop + 0.085;
  return {
    from,
    to,
    clicks,
    race,
    stop,
    dare,
    last,
    carry,
    hang,
    drop,
    home,
    end: home + REST,
    wild: clamp(Math.log10(all + 1) / 3.6),
  };
};

/** A knock that dies away: `x` seconds after it. */
const knock = (x: number, fast: number, soon: number) =>
  x > 0 ? Math.exp(-x * soon) * Math.sin(x * fast) : 0;

/** The number the counter stands at. It lies between two of them while the ones turn. */
export const countAt = (p: Times, t: number): number => {
  const goal = p.to - 1;
  if (t >= p.stop) return goal;
  if (!p.race || t < p.race[0]) {
    const done = p.clicks.reduce((n, c) => n + ease((t - c + 0.02) / 0.1), 0);
    return Math.min(goal, p.from + done);
  }
  const k = (t - p.race[0]) / (p.race[1] - p.race[0]);
  const base = p.from + p.clicks.length;
  return base + (goal - base) * k ** 3.1;
};

/** How far the ring `k`, counted from the right, has turned onto the painted row. */
export const carryAt = (p: Times, k: number, t: number): number => {
  const own = p.carry[k];
  if (!own) return 0;
  // A half-hearted push moves the ones, and only what play there is in the others.
  const tried = dareAt(p, t) * ([0.42, 0.1, 0.035][Math.min(k, 2)] ?? 0);
  if (t < own.at) return tried;
  if (k === p.carry.length - 1) {
    if (t >= p.home) return 1 + 0.085 * knock(t - p.home, 44, 13);
    const push = 0.5 * ease((t - own.at) / (p.hang - own.at)) ** 0.8;
    if (t < p.hang) return push;
    // It hangs, trembles, and gives way a hair at a time.
    const x = (t - p.hang) / (p.drop - p.hang);
    const stuck =
      0.5 + 0.07 * clamp(x) ** 3 + 0.008 * Math.sin(t * 118) * clamp(x * 1.6);
    if (t < p.drop) return stuck;
    return mix(stuck, 1, clamp((t - p.drop) / (p.home - p.drop)) ** 1.9);
  }
  const x = (t - own.at) / own.long;
  // Slow to start, quick to arrive: it is taken along by a tooth.
  if (x < 1) return 0.5 - 0.5 * Math.cos(Math.PI * x ** 1.35);
  return 1 + 0.05 * knock(t - own.at - own.long, 52, 17);
};

/** The try that comes to nothing, from 0 to 1 and back. */
export const dareAt = (p: Times, t: number): number => {
  const x = (t - p.dare) / DARE;
  if (x <= 0 || x >= 1) return 0;
  return x < 0.55 ? ease(x / 0.5) : 1 - ease((x - 0.55) / 0.36);
};

/** How far the last click has pushed it down. */
const pushAt = (p: Times, t: number): number => {
  const press = 0.6 * ease((t - p.last) / 0.2);
  const strain = 0.28 * clamp((t - p.last - 0.15) / (p.hang - p.last - 0.15));
  const tremble =
    t > p.hang
      ? 0.04 * clamp((t - p.hang) / 0.3) * (1 + 0.5 * Math.sin(t * 118))
      : 0;
  return press + strain + tremble + 0.08 * ease((t - p.drop) / 0.08);
};
/** Up and down while it races, faster and faster. */
const beatAt = ([from]: readonly [number, number], t: number) =>
  0.5 - 0.5 * Math.cos((t - from) * 2 * Math.PI * (6 + 8 * (t - from)));
/** How far the lever is down, from 0 to 1. Every part takes over where the one before it has left off. */
export const leverAt = (p: Times, t: number): number => {
  if (t >= p.home + 0.03) {
    // It snaps back and quivers.
    const x = t - p.home - 0.03;
    return (
      pushAt(p, p.home + 0.03) * (1 - ease(x / 0.13)) -
      0.16 * knock(x - 0.1, 38, 8)
    );
  }
  if (t >= p.last) return pushAt(p, t);
  if (t >= p.dare) return 0.52 * dareAt(p, t);
  let down = 0;
  for (const c of p.clicks) {
    const x = t - c;
    down = Math.max(down, x < 0 ? ease(1 + x / 0.13) : 1 - ease(x / 0.19));
  }
  if (!p.race || t < p.race[0]) return down;
  // Nobody holds it any more once it has stopped.
  const beat =
    beatAt(p.race, Math.min(t, p.race[1])) * (1 - ease((t - p.race[1]) / 0.07));
  return Math.max(down, beat);
};

/** How hard it shakes. */
export const shakeAt = (p: Times, t: number): number => {
  if (!p.race) return 0;
  if (t < p.race[0]) return 0;
  if (t < p.race[1])
    return p.wild * ((t - p.race[0]) / (p.race[1] - p.race[0])) ** 1.3;
  return p.wild * Math.exp(-(t - p.race[1]) * 9);
};

/** The rings come to a hard stop and bounce, the quick ones more. */
export const bounceAt = (p: Times, k: number, t: number): number =>
  p.race
    ? p.wild *
      ([0.13, 0.08, 0.045, 0.02][Math.min(k, 3)] ?? 0) *
      knock(t - p.stop, 46 - k * 5, 12)
    : 0;

export type Pose = {
  roll: number;
  tip: number;
  yaw: number;
  x: number;
  hop: number;
  swing: number;
};
/** How the counter stands on its round belly: it rocks, rattles, holds its breath and gives way. */
export const poseAt = (p: Times, t: number): Pose => {
  const s = shakeAt(p, t);
  const down = leverAt(p, t);
  const wave = (fast: number, from: number) => Math.sin(t * fast + from);
  const still = p.race ? p.wild * knock(t - p.stop, 15, 5) : 0;
  // What has built up is let go of at once, but not from one moment to the next.
  const held = 1 - ease((t - p.home) / 0.085);
  const pressed = held * ease((t - p.last) / 0.3);
  const strain = held * clamp((t - p.hang) / (p.drop - p.hang));
  // Every ring that arrives gives it a small knock, and each is a little harder than the one before.
  const steps = p.carry.reduce(
    (sum, c, k) =>
      k < p.carry.length - 1
        ? sum + 0.006 * 1.25 ** k * knock(t - c.at - c.long, 60, 20)
        : sum,
    0,
  );
  const blow = knock(t - p.home, 17, 5.2);
  // It stands on a round belly: once the blow is over it rocks on for a while, slower and slower.
  const sway = knock(t - p.home, 4.6, 0.75);
  const single = p.clicks.reduce((sum, c) => sum + knock(t - c, 26, 9), 0);
  return {
    roll:
      -0.035 * down * (1 - s) +
      s * (0.04 * wave(97, 0.3) + 0.028 * wave(151, 1.1)) -
      0.05 * still -
      0.022 * pressed -
      0.012 * strain +
      steps +
      0.06 * blow +
      0.016 * sway -
      0.006 * single,
    tip:
      -0.05 +
      s * 0.028 * wave(88, 1) -
      0.02 * pressed -
      0.014 * strain +
      0.055 * knock(t - p.home, 21, 6),
    yaw: s * 0.045 * wave(64, 2) + 0.02 * still,
    x: s * 0.05 * wave(71, 0.4) + 0.0035 * strain * Math.sin(t * 118),
    hop:
      s * (0.05 * Math.abs(wave(83, 0.7)) + 0.03 * Math.abs(wave(131, 0.2))) +
      0.09 * Math.max(0, knock(t - p.home, 24, 9)),
    swing:
      s * 0.4 * wave(73, 1) +
      0.25 * still +
      0.03 * single +
      0.34 * knock(t - p.home, 13, 3.4) -
      0.09 * sway,
  };
};
