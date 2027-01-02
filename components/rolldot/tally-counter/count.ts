/** How a number stands on the rings of the counter: one ring for every figure, and a narrow one for every separator. */
export type Ring = {
  /** 0 is the ring of the ones, 1 that of the tens. A separator has the place of the figure to its left. */
  place: number;
  separator: boolean;
};
export type Dial = {
  /** From left to right. */
  rings: Ring[];
  /** The sign between the groups. Empty where the language leaves a gap. */
  mark: string;
  /** Whether a number so many figures long has a separator behind the figure at this place. */
  parted: (figures: number, place: number) => boolean;
};

const lengthOf = (n: number) => String(Math.max(0, Math.floor(n))).length;

export const dialFor = (to: number, locale: string): Dial => {
  const format = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 0,
    numberingSystem: "latn",
  });
  let mark = "";
  // Some languages only part a number from five figures on, some in groups of two: the browser knows.
  const places = Array.from({ length: lengthOf(to) + 1 }, (_, figures) => {
    const found = new Set<number>();
    if (!figures) return found;
    let left = figures;
    for (const part of format.formatToParts(10 ** (figures - 1))) {
      if (part.type === "integer") left -= part.value.length;
      if (part.type === "group") {
        found.add(left);
        mark = part.value.trim();
      }
    }
    return found;
  });
  const figures = lengthOf(to);
  const rings = Array.from(
    { length: figures },
    (_, k) => figures - 1 - k,
  ).flatMap((place): Ring[] =>
    places[figures]?.has(place)
      ? [
          { place, separator: false },
          { place, separator: true },
        ]
      : [{ place, separator: false }],
  );
  return { rings, mark, parted: (n, place) => places[n]?.has(place) ?? false };
};

/** On a ring: what stands in front, what comes next from below (-1 is nothing), and how far it has turned. */
export type Turn = {
  own: readonly [now: number, next: number, turn: number, spin: number];
  /** Whether the next one is the painted one. */
  painted: boolean;
};

/** What a ring shows while the counter stands at `v`, which may lie between two numbers. `pace` is how far it runs in a frame. */
export const turnAt = (
  dial: Dial,
  { place, separator }: Ring,
  v: number,
  pace: number,
): Turn => {
  const unit = 10 ** place;
  const whole = Math.floor(v + 1e-9);
  // Carried over: a ring turns while everything to its right goes from 9 to 0.
  const turn = place ? Math.max(0, (v % unit) - (unit - 1)) : v - whole;
  if (separator) {
    const [now, next] = [whole, whole + 1].map((n) =>
      dial.parted(lengthOf(n), place) ? 1 : -1,
    ) as [number, number];
    return { own: [now, next, now === next ? 0 : turn, 0], painted: false };
  }
  const figure = Math.floor(v / unit + 1e-9);
  const now = figure === 0 && place > 0 ? -1 : figure % 10;
  const spin = pace / unit;
  if (spin > 0.3)
    return {
      own: [now, (figure + 1) % 10, (v / unit) % 1, spin],
      painted: false,
    };
  return { own: [now, (figure + 1) % 10, turn, 0], painted: false };
};

/** The last step, from the number before the goal onto the painted row. Every ring turns by one, also where its figure stays the same. */
export const milestoneAt = (
  dial: Dial,
  { place, separator }: Ring,
  to: number,
  turn: number,
): Turn => {
  const at = (n: number) => {
    if (separator) return dial.parted(lengthOf(n), place) ? 1 : -1;
    const figure = Math.floor(n / 10 ** place);
    return figure === 0 && place > 0 ? -1 : figure % 10;
  };
  return { own: [at(to - 1), at(to), turn, 0], painted: true };
};
