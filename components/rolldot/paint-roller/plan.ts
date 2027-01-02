import type { V3 } from "./math";

export type Shape = "wide" | "square" | "tall";
/** How the stripe lies on the wall in a picture of this shape. */
export type Plan = {
  shape: Shape;
  /** Its full length, half its width, and the radius of the roller. */
  long: number;
  half: number;
  radius: number;
  /** Which way it runs, and which way is across. In a tall picture it runs down. */
  along: readonly [number, number];
  across: readonly [number, number];
  /** How far the roller is turned on the wall for that. */
  turn: number;
  /** Width of the tape, and how far it reaches over the edge of the stripe above and below. */
  tape: number;
  over: readonly [number, number];
};

export const planFor = (aspect: number): Plan => {
  const shape = aspect > 1.2 ? "wide" : aspect > 0.8 ? "square" : "tall";
  const down = shape === "tall";
  const [long, half, radius] = {
    wide: [11.8, 2.2, 0.68] as const,
    square: [8.4, 2.2, 0.68] as const,
    tall: [7.2, 3.1, 0.74] as const,
  }[shape];
  return {
    shape,
    long,
    half,
    radius,
    along: down ? [0, -1] : [1, 0],
    across: down ? [1, 0] : [0, 1],
    turn: down ? -Math.PI / 2 : 0,
    tape: 0.62,
    over: [0.56, 0.15],
  };
};

/** A point on the wall: so far along the stripe, so far across it, so far off the wall. */
export const spot = (p: Plan, s: number, c: number, z = 0): V3 => {
  const a = s - p.long / 2;
  return [
    p.along[0] * a + p.across[0] * c,
    p.along[1] * a + p.across[1] * c,
    z,
  ];
};

/** Where the roller gets stuck when it goes all the way: the last percent takes as much room as it takes time. */
const STUCK = { wide: 0.868, square: 0.84, tall: 0.868 };
/** Where a percentage lies along the stripe. */
export const placeOf = (p: Plan, percent: number, stretched: boolean) => {
  if (!stretched) return (percent / 100) * p.long;
  const stuck = STUCK[p.shape];
  return percent <= 99
    ? (percent / 99) * stuck * p.long
    : (stuck + (percent - 99) * (1 - stuck)) * p.long;
};
