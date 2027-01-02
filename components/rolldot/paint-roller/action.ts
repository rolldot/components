import { clamp, mix, smooth } from "./math";
import { type Plan, placeOf } from "./plan";

/** What the film is about: from where to where, in percent, and whether it gets stuck on the way. */
export type Job = { from: number; to: number; stall: boolean };

/** The tables below have this many entries a second. */
const RATE = 480;
/** Places along the stripe the passes of the roller are noted for. */
const PLACES = 512;
const NEVER = 1e5;

type Step = {
  from: number;
  to: number;
  a: number;
  b: number;
  ease: (u: number) => number;
};

/** The way something goes that picks up speed over the first part and loses it over the last one, as shares of its time. */
const drive = (up: number, down: number, sharp = 1) => {
  const n = 256;
  const sum = [0];
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) / n;
    const v =
      smooth(clamp(u / up)) * smooth(clamp((1 - u) / down)) ** sharp + 1e-4;
    sum.push((sum[k] ?? 0) + v);
  }
  const all = sum[n] ?? 1;
  return (u: number) => {
    const x = clamp(u) * n;
    const k = Math.min(n - 1, Math.floor(x));
    return mix(sum[k] ?? 0, sum[k + 1] ?? 0, x - k) / all;
  };
};

/** The moments of the film, in seconds. */
export type Times = {
  go: number;
  stop: number;
  nudge: number;
  back: number;
  press: number;
  pull: number;
  hit: number;
  off: number;
  peel: number;
  end: number;
};

export type Pose = {
  /** Where the roller touches the wall, and how far it has been lifted off, from 0 to 1. */
  s: number;
  off: number;
  /** How deep the pile is pressed in. */
  press: number;
  /** Turn of the handle out from the wall, and of the whole tool on the wall. */
  lean: number;
  cant: number;
  /** How far it has rolled, in radians. */
  spin: number;
  /** How wet the pile is. */
  wet: number;
  /** Where the camera has got to following it. */
  seen: number;
};

export type Act = {
  times: Times;
  /** Where the stripe has to end, and with it the tape begins. */
  goal: number;
  /** Where the roller gets stuck, turns round, and ends. */
  stuck: number;
  again: number;
  last: number;
  first: number;
  second: boolean;
  at: (t: number) => Pose;
  /** How far the second coat goes before it covers everything. */
  soak: number;
  /** For every place: when it was painted, when once more, how much paint there was. */
  table: Float32Array;
  span: readonly [number, number];
  speedAt: (t: number) => number;
};

export const actFor = (p: Plan, { from, to, stall }: Job): Act => {
  const whole = to >= 100;
  const stretched = stall && whole;
  const first = Math.max(0.3, placeOf(p, from, stretched));
  const goal = placeOf(p, to, stretched);
  const last = goal + 0.3;
  const room = last - first;
  const second = stall;
  const stuck = stretched
    ? placeOf(p, 99, true)
    : goal - Math.min(0.11 * p.long, room * 0.3);
  // Back to where there was still enough paint, on a short way into what was there before. The second coat needs a stretch to cover.
  const way = stuck - first;
  const again = Math.max(
    0.3,
    first + Math.min(way * 0.56, way * 0.74 - 1.05, way - 1.6),
  );
  const soak = Math.min(1.1, (stuck - again) * 0.7);

  const steps: Step[] = [];
  const go = 0.22;
  let t = go;
  const step = (s: number, long: number, ease: (u: number) => number) => {
    const a = steps[steps.length - 1]?.b ?? first;
    steps.push({ from: t, to: t + long, a, b: s, ease });
    t += long;
  };
  const wait = (long: number) => {
    t += long;
  };
  let [stop, nudge, back, press, pull] = [0, 0, 0, 0, 0];
  if (second) {
    const hop = Math.min(1, (stuck - first) / 5);
    const near = stuck - 1.12 * hop;
    step(near, 0.62 + (near - first) * 0.1, drive(0.16, 0.72, 1.25));
    // It sticks and slips, in ever smaller steps.
    wait(0.07);
    step(stuck - 0.52 * hop, 0.23, drive(0.2, 0.7));
    wait(0.12);
    step(stuck - 0.19 * hop, 0.19, drive(0.2, 0.7));
    wait(0.17);
    step(stuck, 0.17, drive(0.2, 0.7));
    stop = t;
    // Nothing happens. One more try, and it falls back.
    wait(0.5);
    nudge = t;
    step(stuck + 0.07, 0.1, drive(0.3, 0.5));
    step(stuck, 0.2, drive(0.2, 0.7));
    wait(0.34);
    back = t;
    step(again, 0.24 + 0.075 * (stuck - again), drive(0.4, 0.45));
    press = t - 0.1;
    wait(0.17);
    pull = t;
    step(last, 0.2 + (last - again) * 0.072, drive(0.34, 0.1));
  } else {
    step(last, 0.7 + room * 0.125, drive(0.14, 0.24));
    stop = nudge = back = press = pull = t + NEVER;
  }
  const hit = t;
  const off = hit + 0.3;
  const peel = off + 0.42;
  const end = peel + 2.05;
  const times = { go, stop, nudge, back, press, pull, hit, off, peel, end };

  const path = (now: number) => {
    let s = first;
    for (const e of steps) {
      if (now < e.from) break;
      s = mix(e.a, e.b, e.ease((now - e.from) / (e.to - e.from)));
    }
    // It runs up against the end, rocks, and comes to rest.
    const x = now - hit;
    return x > 0 ? s - 0.1 * Math.exp(-x * 9) * Math.sin(x * 26) : s;
  };
  /** Which way the hand holds the handle: it leads, and the roller follows. */
  const held = (now: number) => {
    const to = (from: number, long: number) =>
      smooth(clamp((now - from) / long));
    let k = mix(1.02, 0.74, to(go - 0.12, 0.2));
    k = mix(k, 0.9, to(go + 0.9, 0.7));
    if (second) {
      k = mix(k, 1.08, to(stop, 0.5));
      k = mix(k, 0.9, to(nudge - 0.05, 0.1)) + 0.2 * to(nudge + 0.1, 0.2);
      k = mix(k, 1.32, to(back - 0.06, 0.2));
      k = mix(k, 1.12, to(press - 0.05, 0.2));
      k = mix(k, 0.66, to(pull - 0.04, 0.16));
    }
    return mix(k, 0.98, to(hit, 0.35));
  };

  const n = Math.ceil((end + 0.2) * RATE) + 2;
  const moves = {
    s: new Float32Array(n),
    v: new Float32Array(n),
    lean: new Float32Array(n),
    cant: new Float32Array(n),
    seen: new Float32Array(n),
  };
  for (let k = 0; k < n; k++) moves.s[k] = path(k / RATE);
  const h = 1 / RATE;
  const reach = Math.round(RATE * 0.012);
  const s = (k: number) => moves.s[clamp(k, 0, n - 1)] ?? 0;
  let [lean, dl, cant, dc, seen, ds] = [held(0), 0, 0, 0, first, 0];
  for (let k = 0; k < n; k++) {
    moves.v[k] = (s(k + reach) - s(k - reach)) / (2 * reach * h);
    const pull3 = s(k + reach) - 2 * s(k) + s(k - reach);
    const a = clamp(pull3 / (reach * h) ** 2, -160, 160);
    // The handle hangs on the axle like a weight on a spring.
    dl += (-210 * (lean - held(k * h)) - 6.2 * dl + 0.62 * a) * h;
    lean += dl * h;
    dc += (-260 * cant - 7 * dc - 0.12 * a) * h;
    cant += dc * h;
    // The camera follows late and never jerks.
    ds += (36 * (s(k) - seen) - 12 * ds) * h;
    seen += ds * h;
    moves.lean[k] = lean;
    moves.cant[k] = cant;
    moves.seen[k] = seen;
  }
  const read = (row: Float32Array, now: number) => {
    const x = clamp(now * RATE, 0, n - 1.001);
    const k = Math.floor(x);
    return mix(row[k] ?? 0, row[k + 1] ?? 0, x - k);
  };

  // How much paint is left after so much of the way.
  const loadAt = (x: number) => {
    if (!second) return mix(1, 0.86, smooth(clamp((x - first) / room)));
    const u = clamp((x - first) / (stuck - first));
    return mix(1, 0.2, smooth(clamp((u - 0.61) / 0.37)));
  };
  const span = [-0.6, p.long + 1.2] as const;
  const table = new Float32Array(PLACES * 4);
  for (let k = 0; k < PLACES; k++) {
    const x = mix(span[0], span[1], k / (PLACES - 1));
    table.set([NEVER, NEVER, loadAt(x), 0], k * 4);
    // What was there before is dry. Under the roller, where it waits, it is wet again.
    if (x <= first)
      table[k * 4] =
        -0.3 - (from > 0 ? 9 * smooth(clamp((first - 0.3 - x) / 1.1)) : 0);
  }
  const note = (since: number, until: number, slot: 0 | 1, least: number) => {
    let k = 0;
    const x = (i: number) => mix(span[0], span[1], i / (PLACES - 1));
    while (k < PLACES && x(k) < least) k++;
    for (let j = Math.round(since * RATE); j <= until * RATE; j++)
      while (k < PLACES && x(k) <= s(j)) {
        table[k * 4 + slot] = Math.min(table[k * 4 + slot] ?? NEVER, j * h);
        k++;
      }
  };
  note(0, second ? back : hit + 0.4, 0, first);
  if (second) note(press, hit + 0.4, 1, again);

  const at = (now: number): Pose => {
    const x = clamp(now, 0, end);
    const pushed = second
      ? smooth(clamp((x - press) / 0.16)) * (1 - smooth(clamp((x - hit) / 0.3)))
      : 0;
    const start = Math.exp(-Math.max(x, 0) / 0.12) * 0.03;
    const spent = clamp((loadAt(read(moves.s, Math.min(x, back))) - 0.2) / 0.8);
    return {
      s: read(moves.s, x),
      off: smooth(clamp((x - off) / (0.6 + 0.05 * (p.long - goal)))),
      press: 0.075 + start + 0.12 * pushed,
      lean: read(moves.lean, x),
      cant: read(moves.cant, x),
      spin: read(moves.s, x) / p.radius,
      wet: second ? Math.max(spent, smooth(clamp((x - press) / 0.2))) : 1,
      seen: read(moves.seen, x),
    };
  };
  return {
    ...{
      times,
      goal,
      stuck,
      again,
      last,
      first,
      second,
      soak,
      at,
      table,
      span,
    },
    speedAt: (now) => read(moves.v, clamp(now, 0, end)),
  };
};
