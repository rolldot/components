import { clamp, mix, smooth } from "./math";
import type { Size } from "./plan";

/* -------------------------------------------------------------- the schedule */

export type Times = {
  /** The first click of the lever: the messages at the back jump, one after the other. */
  first: number;
  /** The second click: the one that matters jumps. */
  second: number;
  /** When the card behind the front one starts to go back down. */
  back: number;
  /** The camera goes in, and is there. */
  near: number;
  there: number;
  end: number;
};
/** Seconds from one jump to the next. */
const GAP = 0.21;
const HOLD = 1.4;

export const timesFor = (n: number): Times => {
  const others = n - 1;
  const first = 0.95;
  const second = others ? first + (others - 1) * GAP + 1.24 : 1.35;
  const near = second + (others ? 0.62 : 0.5);
  const there = near + 1.75;
  return { first, second, back: second + 0.84, near, there, end: there + HOLD };
};

/* ------------------------------------------------------------------ the jump */

/** What pulls a card back, in card units per second squared. */
const PULL = 84;
/** How much of its speed a card keeps when it lands on the carriage. */
const KEEP = 0.4;

export type Throw = {
  /** How far it flies past the height it ends at. */
  high: number;
  /** How far it leans to the side and to the back when it comes down, in radians. */
  roll: number;
  lean: number;
  /** How quickly it rattles until it stands. */
  rattle: number;
};
/** The front card jumps right out of the toaster. The others each have a throw of their own. */
export const FRONT: Throw = { high: 1, roll: 0.085, lean: -0.13, rattle: 8.5 };
const OTHERS: readonly Throw[] = [
  { high: 0.2, roll: -0.03, lean: -0.05, rattle: 11 },
  { high: 0.34, roll: 0.034, lean: 0.045, rattle: 9.5 },
  { high: 0.16, roll: 0.02, lean: -0.06, rattle: 12.5 },
  { high: 0.3, roll: -0.04, lean: 0.03, rattle: 10 },
];
/** The slot holds a card a little tilted to the back. */
const REST = -0.035;

/** Card `k` from the front: when it is let go, and how it flies. */
export const jumpOf = (n: number, k: number) => {
  const t = timesFor(n);
  if (k === 0) return { at: t.second + 0.015, how: FRONT };
  // The one at the very back goes first, so that every message is seen whole before the next one stands in front of it.
  const order = n - 1 - k;
  return {
    at: t.first + 0.015 + order * GAP,
    how: OTHERS[order % OTHERS.length] as Throw,
  };
};

export type Pose = { up: number; roll: number; lean: number };
/** Seconds from the start of a jump: the carriage lets the card fly, it lands, and it lands again. */
export const beats = (s: Size, how: Throw) => {
  const speed = Math.sqrt(2 * PULL * how.high);
  const ride = ((s.up - s.down) * Math.PI) / (2 * speed);
  const fly = (2 * speed) / PULL;
  return { speed, ride, fly, landed: ride + fly };
};

const thrown = (s: Size, how: Throw, t: number, top: number): Pose => {
  const { speed, ride, landed, fly } = beats(s, how);
  if (t <= 0) return { up: s.down, roll: 0, lean: REST };
  // The spring of the carriage pushes hardest at the start.
  if (t < ride)
    return {
      up: mix(s.down, top, 1 - Math.cos((t / ride) * (Math.PI / 2))),
      roll: 0,
      lean: REST,
    };
  let [v, from, long] = [speed, ride, fly];
  let up = top;
  for (let hop = 0; hop < 4; hop++) {
    const x = t - from;
    if (x < long) {
      up = top + v * x - (PULL * x * x) / 2;
      break;
    }
    from += long;
    v *= KEEP;
    long = (2 * v) / PULL;
  }
  const after = t - landed;
  // The carriage gives under the card and comes back.
  if (after > 0)
    up -= 0.0036 * speed * Math.exp(-after / 0.055) * Math.sin(after * 58);
  const turn = (to: number) =>
    after < 0
      ? to * smooth(clamp((t - ride) / fly)) * 0.4 +
        to * 0.6 * ((t - ride) / fly)
      : to *
        Math.exp(-after / 0.12) *
        Math.cos(after * how.rattle * 2 * Math.PI);
  return { up, roll: turn(how.roll), lean: REST + turn(how.lean) };
};

/** Seconds a card takes to go back down. */
const SINK = 0.82;
export const cardAt = (s: Size, k: number, t: number): Pose => {
  const { at, how } = jumpOf(s.n, k);
  const pose = thrown(s, how, t - at, s.up + k * s.rise);
  if (k === 0) return pose;
  // The others clatter in their slots when the big one goes off and when it lands.
  const last = jumpOf(s.n, 0);
  const big = beats(s, last.how);
  for (const [from, much] of [
    [last.at + big.ride, 1],
    [last.at + big.landed, 0.5],
  ] as const) {
    const x = t - from;
    if (x < 0) continue;
    const beat = Math.exp(-x / 0.1) * much;
    pose.up += 0.055 * beat * Math.abs(Math.sin(x * (24 + k * 3)));
    pose.roll += 0.011 * beat * Math.sin(x * (47 + k * 6)) * (k % 2 ? 1 : -1);
    pose.lean += 0.014 * beat * Math.sin(x * (39 + k * 5));
  }
  const down = clamp((t - timesFor(s.n).back - (k - 1) * 0.085) / SINK);
  const go = down * down * down * (down * (down * 6 - 15) + 10);
  return { ...pose, up: mix(pose.up, s.down, go) };
};

/* ------------------------------------------------------------------ the rest */

/** Something heavy on four rubber feet that has been kicked. */
const kick = (t: number, high: number, long = 0.075, beat = 46) =>
  t < 0 ? 0 : high * Math.exp(-t / long) * Math.sin(t * beat);

export type Shake = { up: number; roll: number; nod: number };
/** The body gives with every jump: down while the spring pushes, up when the carriage hits its stop. */
export const bodyAt = (s: Size, t: number): Shake => {
  let [up, roll, nod] = [0, 0, 0];
  for (let k = 0; k < s.n; k++) {
    const { at, how } = jumpOf(s.n, k);
    const { ride, landed, speed } = beats(s, how);
    const big = k === 0 ? 1 : 0.32;
    const x = t - at;
    // It cannot sink into the table: what goes down is only felt as a nod.
    const hop = kick(x - ride * 0.9, 0.052 * big, 0.085, 34);
    up +=
      Math.max(0, hop) + Math.max(0, kick(x - landed, 0.011 * big, 0.06, 60));
    roll += kick(x - ride * 0.9, 0.0075 * big * (k % 2 ? -1 : 1), 0.11, 41);
    nod += kick(x, 0.0022 * big * speed * 0.2, 0.09, 38);
  }
  // Just before it lets go everything is under tension, and it hums.
  const { first, second } = timesFor(s.n);
  for (const [at, much] of [
    [first, s.n > 1 ? 0.0016 : 0],
    [second, 0.0032],
  ] as const) {
    const x = t - at;
    if (x > -0.42 && x < 0)
      roll += much * smooth((x + 0.42) / 0.42) * Math.sin(x * 175);
  }
  return { up, roll, nod };
};

/** The lever: 0 is down, 1 is up. The first click takes it half way. */
export const leverAt = (n: number, t: number) => {
  const { first, second, back } = timesFor(n);
  const snap = (x: number) =>
    x < 0 ? 0 : 1 - Math.exp(-x / 0.016) * Math.cos(x * 46) * (x < 0.4 ? 1 : 0);
  const half = n > 1 ? 0.52 : 0;
  const up = half * snap(t - first) + (1 - half) * snap(t - second);
  if (n < 2) return up;
  const down = smooth(clamp((t - back) / (SINK + 0.2)));
  return mix(up, 0.52, down);
};

/** How bright the wires beside slot `k` glow. They cool once the card is out and heat up again when it is back. */
export const heatAt = (n: number, k: number, t: number) => {
  const { back, second } = timesFor(n);
  const out = jumpOf(n, k).at;
  const low = k === 0 ? 0.62 : 0.34;
  // It gets hotter until something gives.
  const cold =
    t < out
      ? mix(0.68, 1.12, smooth(clamp(t / out)))
      : mix(1.12, low, 1 - Math.exp(-(t - out) / 0.4));
  const from = k === 0 ? second + 1.2 : back + 0.35 + (k - 1) * 0.085;
  const again = t < from ? 0 : 1 - Math.exp(-(t - from) / 0.45);
  // Mains hum, just enough to see that it lives.
  const live =
    1 + 0.025 * Math.sin(t * 9.1 + k * 1.7) + 0.015 * Math.sin(t * 23 + k);
  return mix(cold, k === 0 ? 0.8 : 1, again) * live;
};
