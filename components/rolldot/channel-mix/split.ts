import { clamp, mix } from "./math";

export type Three = readonly [number, number, number];
/** The same for each of the three channels. */
export function three<T>(make: (i: number) => T) {
  return [0, 1, 2].map(make) as unknown as readonly [T, T, T];
}
/** An amount as it is written in the scene. */
export const money = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

const total = (v: readonly number[]) => v.reduce((a, b) => a + b, 0);

/** Three amounts. What is missing, negative or no number counts as 0. */
export const amountsOf = (v: readonly number[]): Three =>
  three((i) => {
    const n = v[i] as number;
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  });

/** Spare units go to the biggest fractions, so that the three add up to the total. */
export const roundRows = (numbers: readonly number[], sum: number): Three => {
  const rounded = numbers.map(Math.floor);
  const left = Math.round(sum) - total(rounded);
  const order = numbers
    .map((n, i) => ({ i, rest: n - Math.floor(n) }))
    .sort((a, b) => b.rest - a.rest);
  for (const { i } of order.slice(0, left))
    rounded[i] = (rounded[i] as number) + 1;
  return rounded as unknown as Three;
};

/** Who reads 0 % gets no piece, only the words. */
const partsOf = (a: Three): Three | null => {
  const sum = total(a);
  if (!sum) return null;
  const percents = roundRows(
    a.map((n) => (n / sum) * 100),
    100,
  );
  const s = a.map((n, i) => (percents[i] ? n / sum : 0));
  return three((i) => (s[i] as number) / total(s));
};

export type Split = {
  old: Three;
  now: Three;
  /** How the bar is divided before and after, as parts of its length. */
  from: Three;
  to: Three;
  /** 1 where there is nothing to divide: the bar has no channels on it. */
  rawFrom: number;
  rawTo: number;
  /** Which of the two seams are really cut, from the first to the last. */
  cuts: readonly (0 | 1)[];
};

export const splitOf = (
  previous: readonly number[],
  values: readonly number[],
): Split => {
  const [old, now] = [amountsOf(previous), amountsOf(values)];
  const [a, b] = [partsOf(old), partsOf(now)];
  const to = b ?? a ?? [1, 0, 0];
  const inside = ([0, 1] as const).filter((k) => {
    const at = total(to.slice(0, k + 1));
    return at > 1e-6 && at < 1 - 1e-6;
  });
  return {
    old,
    now,
    from: a ?? to,
    to,
    rawFrom: a ? 0 : 1,
    rawTo: b ? 0 : 1,
    cuts: !b ? [] : to[1] === 0 ? inside.slice(0, 1) : inside,
  };
};

/** The division on its way, `q` from 0 to 1: all three amounts run together, so every picture in between adds up. */
export const during = (s: Split, q: number) => {
  const k = clamp(q);
  const amounts =
    k >= 1
      ? s.now
      : three((i) => mix(s.old[i] as number, s.now[i] as number, k));
  const sum = total(amounts);
  const shares = three((i) => (sum ? (amounts[i] as number) / sum : 0));
  const part =
    k >= 1 ? s.to : k <= 0 ? s.from : s.rawFrom || s.rawTo ? s.from : shares;
  return {
    part,
    raw: mix(s.rawFrom, s.rawTo, k),
    dollars: roundRows(amounts, sum),
    percents: roundRows(
      shares.map((n) => n * 100),
      sum ? 100 : 0,
    ),
  };
};
