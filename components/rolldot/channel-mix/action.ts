import { clamp, mix } from "./math";
import type { Shape } from "./shape";
import { during, type Split, three } from "./split";

export const ease = (p: number) => {
  const t = clamp(p);
  return t * t * t * (10 + t * (-15 + 6 * t));
};
export const seg = (f: number, a: number, b: number) => ease((f - a) / (b - a));

/** When things happen, in frames at 30 a second for a move of 60 frames. */
export type Times = {
  /** The seams run from here to there. */
  run: readonly [number, number];
  hits: readonly number[];
  /** The blade leaves, the camera goes back. */
  leave: number;
  rest: number;
};
export const timesFor = (s: Split): Times => {
  const hits = [28, 36.4].slice(0, s.cuts.length);
  const last = hits[hits.length - 1];
  return {
    run: [11, 22.5],
    hits,
    leave: last === undefined ? 25 : last + 2.6,
    rest: 60,
  };
};

/** Room between two pieces once they have slid apart. */
export const GAP = 0.19;

/** Everything that moves, from the time alone. */
export const at = (s: Split, shape: Shape, times: Times, f: number) => {
  const { L, H, stand, blade } = shape;
  const { hits, leave } = times;
  const q = seg(f, ...times.run);
  const now = during(s, q);
  const [p0, p1] = now.part;
  const cuts = [(p0 - 0.5) * L, (p0 + p1 - 0.5) * L] as const;
  const [first, second] = s.cuts;

  // The blow falls faster and faster, sticks, and lets go. The second one is shorter and harder.
  const blow = (
    a: number | undefined,
    down: number,
    stay: number,
    up: number,
  ) => {
    if (a === undefined) return 0;
    const t = f - a;
    if (t < -down) return 0;
    return t < 0 ? (1 + t / down) ** 2.4 : 1 - seg(t, stay, stay + up);
  };
  const [one, two] = [blow(hits[0], 2.2, 1.4, 4.2), blow(hits[1], 1.6, 1, 3)];
  // The soap gives way as soon as the edge is in it.
  const given = hits.map((a, n) => a - (n ? 0.5 : 0.7));
  const slid = (a: number | undefined, tau: number) =>
    a === undefined || f < a ? 0 : 1 - Math.exp(-(f - a) / tau);
  const open = [slid(given[0], 2.3), slid(given[1], 1.7)] as const;

  // What each blow does to the pieces on its two sides.
  const aside = (i: number) => {
    let [x, y, z, turn] = [0, 0, 0, 0];
    s.cuts.forEach((k, n) => {
      const h = open[n] as number;
      const before = i <= k;
      if (stand) {
        // What stands above the blade is pushed off to the side and a little round.
        if (!before) return;
        y += (n ? 0.07 : -0.13) * h;
        z += (n ? -0.05 : -0.07) * h;
        turn += (n ? -0.035 : 0.06) * h;
        return;
      }
      x += (before ? -0.5 : 0.5) * GAP * h;
      z += (before ? 0.014 : -0.012) * (n ? -1.5 : 1) * h;
      // What lies further away turns a little towards the camera, so that equal lengths stay equal.
      turn += (before ? 0.011 : -0.013) * h;
    });
    return { x, y, z, turn };
  };

  const start = first ?? 0;
  const lift = (f0: number, f1: number, to: number, g0: number, g1: number) =>
    to * seg(f, f0, f1) * (1 - seg(f, g0, g1));
  const h0 = hits[0] ?? 99;
  const h1 = hits[1] ?? 99;
  // It hangs over the old seam, makes as if to fall, thinks better of it, and goes along with the seam.
  const waits =
    0.16 +
    0.012 * Math.sin(f * 1.35) * (1 - seg(f, 8, 11.5)) -
    0.115 * seg(f, 2.5, 5.2) * (1 - seg(f, 6.8, 11));
  const high =
    waits +
    lift(21.5, 25.5, 0.34, h0 + 3, h0 + 6) +
    (second === undefined ? 0 : lift(h1 - 4.6, h1 - 1.7, 0.2, h1 + 2, h1 + 4));
  const y =
    (H + high) * (1 - Math.max(one, two)) +
    (stand ? 2.6 : 3.4) * seg(f, leave, leave + 9);
  // Out of the soap first, then on to the next seam. Always in the middle of the gap it opens.
  const over = (k: number) =>
    (cuts[k] as number) +
    aside(k).x +
    (stand ? 0 : 0.5 * GAP * (open[k === first ? 0 : 1] as number));
  const x =
    second === undefined
      ? over(start)
      : mix(
          over(start),
          over(second),
          seg(f, h0 + (stand ? 4.2 : 3.8), h1 - 1.9),
        );
  // While the blade is in a bar that stands, what is above it rests on the blade.
  const wedge = (n: number) =>
    (n ? two : one) > 0 ? 2 * blade.thick * clamp((H - y) / blade.grind) : 0;

  const hop = (a: number | undefined, much: number) => {
    const t = f - (a ?? 1e6);
    return t < 0 || t > 5
      ? 0
      : much * Math.abs(Math.sin((t / 2.5) * Math.PI)) * Math.exp(-t / 2);
  };
  const jump = hop(hits[0], 0.03) + hop(hits[1], 0.042);
  const last = hits[hits.length - 1];
  const rock =
    last === undefined || f < last
      ? 0
      : Math.abs(Math.sin((f - last) * 0.36)) *
        0.03 *
        Math.exp(-(f - last) / 15);

  const ends = [-L / 2, cuts[0], cuts[1], L / 2] as const;
  const pieces = three((i) => {
    const [a, b] = [ends[i] as number, ends[i + 1] as number];
    const isCut = (k: number) => {
      // Both seams are one where the channel in the middle got nothing.
      const n = s.to[1] ? s.cuts.indexOf(k as 0 | 1) : 0;
      const t = given[n];
      return t !== undefined && f >= t;
    };
    const d = aside(i);
    const up = s.cuts.reduce<number>(
      (u, k, n) => u + (i <= k ? wedge(n) : 0),
      0,
    );
    return {
      a,
      b,
      ...d,
      up: stand ? up + jump * (i === 2 ? 0.4 : 1) : jump,
      /** Whether its two ends are fresh cuts, and otherwise how deep the seam there is. */
      fresh: [i > 0 && isCut(i - 1), i < 2 && isCut(i)] as const,
      rock: i === (stand ? 0 : 2) ? rock : 0,
    };
  });
  /** How fast the seams run, from 0 to 1. */
  const speed = Math.sin(
    Math.PI * clamp((f - times.run[0]) / (times.run[1] - times.run[0])),
  );
  return { ...now, q, cuts, x, y, pieces, open, speed: now.raw ? 0 : speed };
};
export type Moment = ReturnType<typeof at>;
