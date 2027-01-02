import { graphemes } from "./check";
import { clamp } from "./math";

/** Whatever happens in the race, computed from its figures alone. */
export type ChartRaceSeries = {
  /** What stands on its plate, up to about 16 letters. */
  name: string;
  /** One figure for every entry of `times`, zero or more. */
  values: readonly number[];
  /** A color of its own. Without one it gets a gray, or the accent if it is the one that stands out. */
  color?: string;
};

/** Seconds before the first roll moves, of the race itself, and of the finished picture. */
export const START = 0.15;
export const RACE = 6.3;
export const HOLD = 1.4;
export const SECONDS = START + RACE + HOLD;

/** How long the scene runs, in seconds, for the `delay` and `speed` you give it. */
export const chartRaceSeconds = ({
  delay = 0,
  speed = 1,
}: {
  delay?: number;
  speed?: number;
} = {}) => delay / 30 + SECONDS / speed;

/** How many letters each of them has room for. Longer texts are turned away before anybody measures them. */
export const ROOM = { name: 28, time: 12, other: 200 } as const;
const tooLong = (text: string, room: number) =>
  graphemes(text, room).length > room;

/** A sentence that says what is wrong with the figures, or null. */
export const problemWith = (
  series: readonly ChartRaceSeries[],
  times: readonly string[],
  highlight?: string,
  others: Readonly<Record<string, string>> = {},
): string | null => {
  if (series.length < 3 || series.length > 8)
    return `It takes 3 to 8 series, this has ${series.length}.`;
  if (times.length < 3 || times.length > 24)
    return `It takes 3 to 24 points in time, this has ${times.length}.`;
  const names = new Set<string>();
  for (const s of series) {
    if (!s.name.trim()) return "Every series needs a name.";
    if (tooLong(s.name, ROOM.name))
      return `"${graphemes(s.name, ROOM.name).slice(0, ROOM.name).join("")}..." is too long to be read. Keep names to ${ROOM.name} letters.`;
    if (names.has(s.name)) return `There are two series named "${s.name}".`;
    names.add(s.name);
    if (s.values.length !== times.length)
      return `"${s.name}" has ${s.values.length} values for ${times.length} points in time.`;
    const k = s.values.findIndex((v) => !Number.isFinite(v) || v < 0);
    if (k >= 0)
      return `"${s.name}" is ${s.values[k]} at "${times[k]}". Every value has to be a number of zero or more, because the runners start at zero.`;
  }
  const long = times.find((t) => tooLong(t, ROOM.time));
  if (long !== undefined)
    return `"${graphemes(long, ROOM.time).slice(0, ROOM.time).join("")}..." is too long for the sign that shows the time. Keep it to ${ROOM.time} letters.`;
  for (const [name, text] of Object.entries(others))
    if (tooLong(text, ROOM.other))
      return `${name} has more than ${ROOM.other} letters, and there is no room for that many.`;
  if (series.every((s) => s.values.every((v) => v === 0)))
    return "Every value is 0, so nothing would roll out.";
  if (highlight !== undefined && !names.has(highlight))
    return `highlight is "${highlight}", but no series has that name.`;
  return null;
};

/** A smooth way through all points that never swings past one of them. */
const slopes = (v: readonly number[]) => {
  const d = v.slice(1).map((b, k) => b - (v[k] ?? 0));
  return v.map((_, k) => {
    const [a, b] = [d[k - 1], d[k]];
    if (a === undefined) return b ?? 0;
    if (b === undefined) return a;
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
};

/** Passing takes a while: the front leads, the name follows. All of it as shares of the time a change takes. */
const glide = (k: number) => {
  const x = clamp(k);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
const soft = (k: number) => {
  const x = clamp(k);
  return x * x * (3 - 2 * x);
};

export type Swap = {
  /** Who goes up and who goes down, and where it happens: 0 is between first and second. */
  up: number;
  down: number;
  rank: number;
  /** When the figures cross, in points of time. */
  at: number;
  /** The middle of the change and half its length, in seconds. */
  mid: number;
  half: number;
};

export type Standing = {
  value: number;
  /** 0 is the first place. In between while two change places; the front of the runner and its name on their own. */
  place: number;
  front: number;
  /** 0 on the floor, 1 all the way up. */
  up: number;
  /** Whom it is going over. */
  over: number;
};

export type Race = {
  count: number;
  points: number;
  max: number;
  /** The order at the end, the winner first. */
  final: number[];
  swaps: Swap[];
  /** More changes of place than fit into the race. */
  crowded: boolean;
  /** Where the race is after so many seconds: 0 is the start, 1 the first point in time. */
  at: (seconds: number) => number;
  value: (series: number, at: number) => number;
  standings: (seconds: number) => Standing[];
};

const GRID = 48;

export const planRace = (
  series: readonly ChartRaceSeries[],
  points: number,
): Race => {
  const count = series.length;
  const ways = series.map((s) => ({ v: s.values, m: slopes(s.values) }));
  const value = (i: number, at: number) => {
    const w = ways[i];
    if (!w) return 0;
    const x = clamp(at, 0, points) - 1;
    // Up to the first point everything rolls out from zero.
    if (x <= 0) return (w.v[0] ?? 0) * (x + 1);
    const k = Math.min(points - 2, Math.floor(x));
    const t = x - k;
    if (t === 0) return w.v[k] ?? 0;
    if (t === 1) return w.v[k + 1] ?? 0;
    const [a, b, ma, mb] = [
      w.v[k] ?? 0,
      w.v[k + 1] ?? 0,
      w.m[k] ?? 0,
      w.m[k + 1] ?? 0,
    ];
    const [t2, t3] = [t * t, t * t * t];
    return Math.max(
      0,
      (2 * t3 - 3 * t2 + 1) * a +
        (t3 - 2 * t2 + t) * ma +
        (3 * t2 - 2 * t3) * b +
        (t3 - t2) * mb,
    );
  };
  const max = Math.max(...series.flatMap((s) => [...s.values]));
  const tiny = max * 1e-9;

  // Who passes whom, one change between neighbours after the other. A tie changes nothing.
  const first = series
    .map((_, i) => i)
    .sort((a, b) => value(b, 0.5) - value(a, 0.5) || a - b);
  const order = [...first];
  const swaps: Swap[] = [];
  for (let step = 1; step <= points * GRID; step++) {
    const now = step / GRID;
    for (let again = true; again; ) {
      again = false;
      for (let r = 0; r + 1 < count; r++) {
        const [a, b] = [order[r] as number, order[r + 1] as number];
        if (value(b, now) - value(a, now) <= tiny) continue;
        let [lo, hi] = [Math.max(0, now - 1 / GRID), now];
        for (let k = 0; k < 24; k++) {
          const half = (lo + hi) / 2;
          if (value(b, half) > value(a, half)) hi = half;
          else lo = half;
        }
        swaps.push({ up: b, down: a, rank: r, at: hi, mid: 0, half: 0 });
        [order[r], order[r + 1]] = [b, a];
        again = true;
      }
    }
  }
  swaps.sort((a, b) => a.at - b.at);
  const lead = [...swaps].reverse().find((s) => s.rank === 0);

  // Time runs slower where somebody is passed, slowest where the lead changes for good.
  const wish = swaps.map((s) =>
    s === lead ? 0.95 : s.rank === 0 ? 0.25 : 0.16,
  );
  const all = wish.reduce((a, b) => a + b, 0);
  const share = Math.min(1, (RACE * 0.45) / Math.max(all, 1e-6));
  const pace = (RACE - all * share) / points;
  const cells = points * GRID;
  const spent = new Float64Array(cells + 1);
  for (let k = 0; k < cells; k++) {
    const x = (k + 0.5) / GRID;
    let more = pace;
    swaps.forEach((s, j) => {
      const wide = s === lead ? 0.62 : 0.4;
      const d = Math.abs(x - s.at) / wide;
      if (d < 1)
        more +=
          (((wish[j] ?? 0) * share) / wide) *
          (0.5 + 0.5 * Math.cos(Math.PI * d));
    });
    spent[k + 1] = (spent[k] ?? 0) + more / GRID;
  }
  const whole = spent[cells] ?? 1;
  // The rolls start to turn and come to rest.
  const [rise, fall] = [0.07, 0.1];
  const run = (q: number) => {
    const x = clamp(q);
    const top = 1 / (1 - rise / 2 - fall / 2);
    if (x < rise) return (top * x * x) / (2 * rise);
    if (x > 1 - fall) return 1 - (top * (1 - x) * (1 - x)) / (2 * fall);
    return top * (x - rise / 2);
  };
  const at = (seconds: number) => {
    const q = run((seconds - START) / RACE) * whole;
    if (q <= 0) return 0;
    if (q >= whole) return points;
    let [lo, hi] = [0, cells];
    while (hi - lo > 1) {
      const half = (lo + hi) >> 1;
      if ((spent[half] ?? 0) <= q) lo = half;
      else hi = half;
    }
    const [a, b] = [spent[lo] ?? 0, spent[hi] ?? 1];
    return (lo + (q - a) / (b - a || 1)) / GRID;
  };
  const when = (x: number) => {
    let [lo, hi] = [START, START + RACE];
    for (let k = 0; k < 40; k++) {
      const half = (lo + hi) / 2;
      if (at(half) < x) lo = half;
      else hi = half;
    }
    return hi;
  };

  // Two changes that need the same place take turns: each gets shorter, and if that is not enough the later one waits.
  const middles = swaps.map((s) => when(s.at));
  const end = START + RACE + 0.12;
  const wished = (s: Swap) => (s === lead ? 0.62 : 0.36);
  const meet = (a: Swap, b: Swap) => a !== b && Math.abs(a.rank - b.rank) <= 1;
  swaps.forEach((s, j) => {
    const mid = middles[j] ?? 0;
    s.half = Math.min(wished(s), Math.max(0.12, end - mid));
    swaps.forEach((other, k) => {
      if (!meet(s, other)) return;
      const gap = Math.abs(mid - (middles[k] ?? 0));
      s.half = Math.min(
        s.half,
        (gap * wished(s)) / (wished(s) + wished(other)),
      );
    });
  });
  // A crowd spreads out evenly around the moment it belongs to, nobody by more than a fifth of a second.
  let crowded = false;
  for (let least = 0.15; ; least *= 0.85) {
    const halves = swaps.map((s) => Math.max(least, s.half));
    const mids = [...middles];
    const apart = (push: number) => {
      for (let k = 1; k < swaps.length; k++)
        for (let j = 0; j < k; j++) {
          if (!meet(swaps[j] as Swap, swaps[k] as Swap)) continue;
          const lack =
            (mids[j] ?? 0) +
            (halves[j] ?? 0) +
            (halves[k] ?? 0) -
            (mids[k] ?? 0);
          if (lack <= 0) continue;
          mids[j] = (mids[j] ?? 0) - lack * push;
          mids[k] = (mids[k] ?? 0) + lack * (1 - push);
        }
    };
    for (let turn = 0; turn < 40; turn++) apart(0.5);
    apart(0);
    const off = Math.max(
      0,
      ...mids.map((m, k) =>
        Math.max(
          Math.abs(m - (middles[k] ?? 0)),
          m + (halves[k] ?? 0) - end - 0.1,
        ),
      ),
    );
    const many = least < 0.05;
    if (off > 0.2 && !many) continue;
    crowded = many;
    swaps.forEach((s, k) => {
      s.mid = (many ? middles[k] : mids[k]) ?? 0;
      s.half = many ? 0.08 : (halves[k] ?? 0);
    });
    break;
  }

  const standings = (seconds: number): Standing[] => {
    const now = at(seconds);
    const list = series.map((_, i): Standing => {
      const place = first.indexOf(i);
      return { value: value(i, now), place, front: place, up: 0, over: -1 };
    });
    for (const s of swaps) {
      const u = (seconds - s.mid) / (2 * s.half) + 0.5;
      if (u <= 0) continue;
      const [a, b] = [list[s.up] as Standing, list[s.down] as Standing];
      // Up first, then across, then down. In the very middle both are level, and there their figures are too.
      a.front -= glide((u - 0.14) / 0.6);
      a.place -= glide((u - 0.26) / 0.6);
      const k = glide((u - 0.2) / 0.6);
      b.front += k;
      b.place += k;
      if (u < 1) {
        a.up = soft(u / 0.2) * soft((1 - u) / 0.2);
        a.over = s.down;
      }
    }
    return list;
  };

  return {
    count,
    points,
    max,
    final: order,
    swaps,
    crowded,
    at,
    value,
    standings,
  };
};

/* ------------------------------------------------------------------ figures */

export type FigureFormat = "auto" | "full" | "compact";
const UNITS = ["", "K", "M", "B", "T"];

/** How a value is written. Compact figures keep three digits, so they do not jump about while counting. */
export const writer = (
  max: number,
  format: FigureFormat,
  decimals: number,
  unit: { prefix: string; suffix: string },
) => {
  const compact = format === "compact" || (format === "auto" && max >= 1e6);
  const pens = [0, 1, 2].map(
    (d) =>
      new Intl.NumberFormat("en-US", {
        minimumFractionDigits: d,
        maximumFractionDigits: d,
      }),
  );
  const plain = (v: number, d: number) => (pens[d] ?? pens[0])?.format(v) ?? "";
  return (v: number, short = false) => {
    let text = "";
    if (!compact || v < 999.5)
      text = plain(v, short ? 0 : compact && max >= 1e4 ? 0 : decimals);
    else {
      let k = Math.min(UNITS.length - 1, Math.floor(Math.log10(v) / 3));
      // 999,950 is 1.00M and not 1,000K.
      if (
        Number((v / 1000 ** k).toPrecision(3)) >= 1000 &&
        k < UNITS.length - 1
      )
        k++;
      const x = v / 1000 ** k;
      const d = x >= 99.95 ? 0 : x >= 9.995 ? 1 : 2;
      text = plain(x, d);
      if (short) text = String(Number(x.toPrecision(3)));
      text += UNITS[k];
    }
    if (short && !compact && v % 1) text = String(v);
    return `${unit.prefix}${text}${unit.suffix}`;
  };
};

/** Even steps from zero for the scale on the floor. */
export const ticksFor = (max: number, most: number) => {
  const raw = max / most;
  const ten = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 5, 10].find((k) => k * ten >= raw * 0.999) ?? 10) * ten;
  return Array.from({ length: Math.floor((max * 1.001) / step) + 1 }, (_, k) =>
    Number((k * step).toPrecision(12)),
  );
};
/** As many places behind the point as the figures themselves have, two at the most. */
export const decimalsOf = (series: readonly ChartRaceSeries[]) =>
  Math.min(
    2,
    Math.max(
      0,
      ...series.flatMap((s) =>
        s.values.map((v) => (String(v).split(".")[1] ?? "").length),
      ),
    ),
  );
