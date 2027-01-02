import { chain, clamp, type M4, mix, move, turnZ } from "./math";

/**
 * The bar in numbers. Everything is thought out along a bar that lies: x along it, y up, z to the front. Where the
 * picture is no wider than high the same bar stands on its end, the first channel on top.
 */
export type Shape = {
  stand: boolean;
  /** Length, height where it lies, depth. Standing, the height is its width. */
  L: number;
  H: number;
  D: number;
  /** From the bar that lies to the room. */
  room: M4;
  /** Where the bench ends in front. */
  front: number;
  blade: { thick: number; grind: number; high: number; wide: number };
};

export const shapeFor = (aspect: number): Shape => {
  const stand = aspect < 1.2;
  const L = 4.3;
  const H = stand ? mix(2.45, 3.45, clamp((aspect - 0.56) / 0.44)) : 1.36;
  const D = stand ? 1.2 : 1.06;
  return {
    stand,
    L,
    H,
    D,
    room: stand
      ? chain(move(0, L / 2, 0), turnZ(-Math.PI / 2), move(0, -H / 2, 0))
      : move(0, 0, 0),
    front: D / 2 + 0.47,
    blade: {
      thick: 0.044,
      grind: 0.3,
      high: H + 0.34,
      wide: D + (stand ? 0.2 : 0.36),
    },
  };
};
