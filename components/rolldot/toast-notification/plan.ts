/** How the toaster is built for a picture of this shape and for this many messages. */
export type Size = {
  /** How many messages there are, and so how many slots. */
  n: number;
  card: { w: number; h: number; t: number };
  /** How far a card stands out of its slot once it is up, and while the lever is down. */
  up: number;
  down: number;
  /** Every card stands this much higher than the one in front of it. */
  rise: number;
  /** The body: its width between the two ends, the height of the deck, its depth. */
  w: number;
  h: number;
  d: number;
  /** From slot to slot, and how wide a slot is. */
  pitch: number;
  slot: number;
  shape: "wide" | "square" | "tall";
};

/** More messages than this do not fit in a toaster, and nobody reads them. */
export const MOST = 5;

export const planFor = (aspect: number, n: number): Size => {
  const shape = aspect > 1.2 ? "wide" : aspect > 0.8 ? "square" : "tall";
  const [w, up, h] = {
    wide: [2.7, 1.22, 0.98] as const,
    square: [2.5, 1.36, 1.14] as const,
    tall: [2.1, 1.6, 1.12] as const,
  }[shape];
  const pitch = 0.46;
  return {
    n,
    // A little of it stays in the slot and holds it.
    card: { w, h: up + 0.12, t: 0.06 },
    up,
    down: 0.04,
    rise: 0.05,
    w: w + 0.24,
    h,
    d: n * pitch + 0.44,
    pitch,
    slot: 0.17,
    shape,
  };
};

/** Where slot `k` lies, counted from the front. */
export const slotAt = (s: Size, k: number) => ((s.n - 1) / 2 - k) * s.pitch;
