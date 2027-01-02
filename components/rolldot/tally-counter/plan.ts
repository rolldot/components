import type { Dial } from "./count";
import type { P } from "./mesh";

/** Sizes of the counter. One unit is about a centimetre, and its middle is the origin. */
export type Shape = "wide" | "square" | "tall";
export type Plan = {
  shape: Shape;
  /** Half the width and half the height of the round housing. */
  a: number;
  b: number;
  window: { w: number; h: number; y: number };
  /** The rings: where each one stands and how wide it is. */
  rings: { x: number; w: number }[];
  /** Type size of the figures. */
  figure: number;
  /** Where the hinge of the lever sits, and how long the lever is. */
  hinge: readonly [number, number];
  reach: number;
  /** How much higher than usual it runs, and how far it swings before it would touch the housing, as an angle. */
  lift: number;
  swing: number;
  /** Up to here the frame of the window reaches, with a little air. */
  under: number;
  /** The two screws in the front, to the left and to the right. */
  screw: { x: number; y: number };
  /** The label: where it is stuck on, how wide its text may be, and how large the type can be. */
  label: { y: number; wide: number; size: number; least: number };
  line: { y: number; wide: number; size: number; least: number };
};

/** Capitals and figures are this high, measured in the type size. */
export const CAP = 0.7;
/** From one figure to the next, measured along the ring, and the angle that takes. */
export const PITCH = 1.58;
export const STEP = (56 * Math.PI) / 180;
export const RADIUS = PITCH / STEP;
/** How broad the frame of the window is. */
export const FRAME = 0.24;
const FIGURE = { w: 1.1, size: 1.38 };
const [MARK, GAP] = [0.5, 0.34];
/** How square the housing is: 2 is an ellipse. */
export const ROUND = 2.25;

export const planFor = (dial: Dial, aspect: number): Plan => {
  const shape: Shape = aspect < 0.8 ? "tall" : aspect < 1.3 ? "square" : "wide";
  const widths = dial.rings.map((r) =>
    r.separator ? (dial.mark ? MARK : GAP) : FIGURE.w,
  );
  const inner = widths.reduce((a, b) => a + b, 0);
  const window = { w: inner + 0.12, h: 1.5, y: shape === "tall" ? 0.5 : 0.12 };
  const a = Math.max(2.6, window.w / 2 + 0.84);
  const b =
    shape === "tall"
      ? Math.max(3.4, a * 1.32)
      : shape === "square"
        ? Math.max(2.78, a * 0.92)
        : 2.78;
  let x = -inner / 2;
  const rings = widths.map((w) => {
    x += w;
    return { x: x - w / 2, w };
  });
  const under = window.y - window.h / 2;
  const free = b + under;
  const across = a * (shape === "tall" ? 1.18 : 1.04);
  const size =
    (shape === "tall" ? 0.66 : shape === "square" ? 0.5 : 0.42) *
    Math.max(1, a / 3.9) ** 0.8;
  const lever = leverOf(a, b);
  return {
    shape,
    a,
    window,
    rings,
    figure: FIGURE.size,
    ...lever,
    under: under - FRAME - 0.09,
    screw: { x: a * 0.72, y: under - (b > 3.2 ? 0.75 : 0.59) },
    label: {
      y: under - free * (shape === "tall" ? 0.33 : 0.345),
      wide: across,
      size,
      least: 0.2,
    },
    line: {
      y:
        under -
        free * (shape === "tall" ? 0.61 : 0.635) -
        (shape === "wide" ? size - 0.42 : 0),
      wide: across * 0.72,
      size: shape === "tall" ? 0.4 : 0.26,
      least: 0.15,
    },
  };
};

/** The lever as a line from its hinge: up over the housing and down to the thumb. */
type Lever = Pick<Plan, "b" | "reach" | "hinge" | "lift">;
export const bow = ({ reach: l, b, hinge, lift }: Lever, u: number): P => {
  const line: P[] = [
    [0, 0],
    [l * 0.3, b + lift + 0.95 - hinge[1]],
    [l * 0.62, b + lift + 0.98 - hinge[1]],
    [l, b + lift + 0.42 - hinge[1]],
  ];
  const v = 1 - u;
  const k = [v ** 3, 3 * v * v * u, 3 * v * u * u, u ** 3];
  return [0, 1].map((i) =>
    line.reduce((sum, p, n) => sum + (p[i] ?? 0) * (k[n] ?? 0), 0),
  ) as unknown as P;
};
/** The collar the pin of the lever goes into: where it sits, how far it reaches to each side, and how high it is. */
export const COLLAR = { at: 0.12, half: 0.4, high: 0.15 } as const;
/** The seam stands out from the rim, the lever is so thick below its line, and a little air stays between them. */
const [SEAM, HALF, AIR] = [0.12, 0.1, 0.03];
const touches = (a: number, lever: Lever, angle: number) => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return Array.from({ length: 28 }, (_, k) =>
    bow(lever, 0.1 + (k / 27) * 0.9),
  ).some(([x, y]) => {
    const [px, py] = [
      lever.hinge[0] + x * c + y * s,
      lever.hinge[1] + y * c - x * s,
    ];
    if (Math.abs(px) >= a) return false;
    const on = Math.abs(px - COLLAR.at * a) < COLLAR.half ? COLLAR.high : SEAM;
    return py - HALF - AIR < crown(a, lever.b, px) + on;
  });
};
/** The largest `x` up to `most` for which `fits` holds. It holds for 0. */
const largest = (most: number, fits: (x: number) => boolean): number => {
  if (fits(most)) return most;
  let [low, high] = [0, most];
  for (let k = 0; k < 20; k++) {
    const half = (low + high) / 2;
    if (fits(half)) low = half;
    else high = half;
  }
  return low;
};
/** The thumb moves the end of the lever at least this far, and the lever never turns further than that. */
const [TRAVEL, TURN] = [0.78, (10.5 * Math.PI) / 180];
/** The rounder the housing, the higher the lever has to run to have as far to go. */
const leverOf = (a: number, b: number) => {
  const lever = {
    b,
    hinge: [-a * 0.6, crown(a, b, a * 0.6) + 0.2] as const,
    reach: a * 1.32,
  };
  const least = Math.min(TURN, TRAVEL / lever.reach);
  const most = 3;
  const lift =
    most -
    largest(most, (x) => !touches(a, { ...lever, lift: most - x }, least));
  return {
    ...lever,
    lift,
    swing: largest(TURN, (x) => !touches(a, { ...lever, lift }, x)),
  };
};

/** How far a point lies from the middle of the housing: 1 is its rim. */
export const outward = (
  { a, b }: Pick<Plan, "a" | "b">,
  x: number,
  y: number,
) => ((Math.abs(x) / a) ** ROUND + (Math.abs(y) / b) ** ROUND) ** (1 / ROUND);
/** The rim in the direction `turn`. */
export const rimAt = (
  p: Pick<Plan, "a" | "b">,
  turn: number,
): readonly [number, number] => {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const l = 1 / outward(p, c, s);
  return [c * l, s * l];
};
/** How high the rim lies over a place on the x axis. */
const crown = (a: number, b: number, x: number) =>
  b * (1 - (Math.abs(x) / a) ** ROUND) ** (1 / ROUND);
export const crownAt = (p: Pick<Plan, "a" | "b">, x: number) =>
  crown(p.a, p.b, x);
/** Height of the front over the middle plane: steep at the rim, almost flat round the window. */
export const domeAt = (p: Pick<Plan, "a" | "b">, x: number, y: number) =>
  WALL + 0.86 * (1 - Math.min(1, outward(p, x, y)) ** 3.3) ** (1 / 2.1);
export const WALL = 0.5;
/** The front of the window. */
export const faceOf = (p: Plan) =>
  domeAt(p, 0, p.window.y + p.window.h / 2) + 0.02;
/** The table it stands on. */
export const groundOf = (p: Plan) => -p.b - 0.03;
