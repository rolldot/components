import { graphemes } from "./check";
import { clamp, mix } from "./math";
import type { Shape } from "./shape";
import { money, roundRows, type Split, type Three, three } from "./split";

/** What stands on the bar, on a card, or in the front of the bench. */
export type Wording = {
  labels: readonly string[];
  title: string;
  prefix: string;
  family: string;
};

/** How large the share is set, the same for everybody, and the amount and the name of each channel. */
type Sizes = { a: number; b: Three; n: Three };
/** The names, each on one or two lines. */
type Lines = readonly (readonly string[])[];

/** The part of a page that a piece shows, in units of the room. */
export const fieldOf = ({ stand, H }: Shape) =>
  stand ? { w: H, h: 1.3 } : { w: 2.6, h: H };
export const CARD = { w: 1, h: 0.94, pin: 0.085 };
/** The front of the bench that is engraved. */
export const FASCIA = { w: 6.4, h: 2 };

type Style = readonly [weight: number, spacing: number];
const HEAVY: Style = [680, -0.045];
const BOLD: Style = [600, -0.02];
/** The sign is smaller than its figures and hangs from their top. */
const SIGN = 0.58;
/** Height of a capital, and from one line to the next. */
const CAP = 0.7;
const LINE = 1.12;

let shared: CanvasRenderingContext2D | null = null;
const pen = () => {
  shared ??= document.createElement("canvas").getContext("2d");
  if (!shared) throw new Error("This browser has no canvas to print on.");
  return shared;
};
const set = (
  c: CanvasRenderingContext2D,
  family: string,
  size: number,
  [weight, spacing]: Style,
) => {
  c.font = `${weight} ${size}px ${family}`;
  c.letterSpacing = `${(size * spacing).toFixed(2)}px`;
};
/** Width of a text set one unit large. */
const widthOf = (family: string) => (text: string, style: Style) => {
  const c = pen();
  set(c, family, 1000, style);
  return c.measureText(text).width / 1000;
};
type Measure = ReturnType<typeof widthOf>;
/** As wide as its widest figures make it, so that nothing grows out of its place while it counts. */
const widest = (w: Measure, text: string, style: Style) =>
  w(text.replace(/\d/g, "0"), style);
const shareWidth = (w: Measure, percent: number) =>
  widest(w, String(percent), HEAVY) + SIGN * w("%", HEAVY) + 0.03;

/** Cuts a text off where its room ends. */
const clip = (w: Measure, text: string, room: number) => {
  if (w(text, BOLD) <= room * 1.001) return text;
  const letters = graphemes(text);
  while (letters.length > 1 && w(`${letters.join("").trimEnd()}…`, BOLD) > room)
    letters.pop();
  return `${letters.join("").trimEnd()}…`;
};
/** One line where it fits, more where there are more words, and no more than so many. */
function wrap(w: Measure, text: string, room: number, lines: number): string[] {
  if (w(text, BOLD) <= room * 1.001 || lines < 2) return [clip(w, text, room)];
  const words = text.split(/\s+/);
  let first = words.shift() ?? "";
  while (words.length && w(`${first} ${words[0]}`, BOLD) <= room)
    first += ` ${words.shift()}`;
  return [
    clip(w, first, room),
    ...(words.length ? wrap(w, words.join(" "), room, lines - 1) : []),
  ];
}
/** The smallest a name gets on one line, on two and so on: on a piece, and on a card or in the bench. */
const NAMES = [0.135, 0.125, 0.105] as const;
const SMALL = [0.11, 0.078] as const;
/** How large a name can be set in so much room without losing a letter, on as few lines as possible. */
const whole = (
  w: Measure,
  text: string,
  room: number,
  least: readonly number[],
) => {
  const one = room / w(text, BOLD);
  if (one >= (least[0] as number)) return one;
  for (let lines = 2; lines <= least.length; lines++)
    for (let n = 0.16; n >= (least[lines - 1] as number); n -= 0.0025)
      if (wrap(w, text, room / n, lines).join(" ") === text) return n;
  return least[least.length - 1] as number;
};
/** As large as the room of each allows, and nobody much larger than the smallest. */
const even = (
  wants: readonly number[],
  counts: readonly boolean[],
  low: number,
  top: number,
): Three => {
  const least = Math.min(top, ...wants.filter((_, i) => counts[i]));
  return three((i) =>
    clamp(Math.min(wants[i] as number, least * 1.3), low, top),
  );
};

/** Room between the words and the edge of a piece. */
const MARGIN = { lying: 0.08, standing: 0.17 };
/** A piece shorter than this gets a card. */
const SHORT = { lying: 0.66, standing: 0.5 };

export type State = {
  sizes: Sizes;
  lines: Lines;
  /** Whether the words stand on the piece itself. */
  on: readonly boolean[];
  /** How wide the words on each piece are, and the widest share, set one unit large. */
  wide: readonly number[];
  pct: number;
};
export type Setting = {
  from: State;
  to: State;
  /** On a bar that stands: names too long to stand beside the share stand over it. */
  over: boolean;
  /** Where the words of a channel end up. */
  place: readonly ("piece" | "card" | "bench")[];
  card: { sizes: Sizes; lines: Lines };
  bench: {
    sizes: Sizes;
    lines: Lines;
    x: Three;
    title: {
      size: number;
      lines: readonly string[];
      x: number;
      y: number;
      wide: number;
      low: number;
    };
  };
};

const figures = (amounts: Three) => {
  const sum = amounts.reduce((a, b) => a + b, 0);
  return {
    dollars: roundRows(amounts, sum),
    percents: roundRows(
      amounts.map((n) => (sum ? (n / sum) * 100 : 0)),
      sum ? 100 : 0,
    ),
  };
};

export const settingFor = (
  split: Split,
  shape: Shape,
  { labels, title, prefix, family }: Wording,
): Setting => {
  const w = widthOf(family);
  const { stand, L, H } = shape;
  const m = stand ? MARGIN.standing : MARGIN.lying;
  const names = labels.map((t) => w(t, BOLD));
  /** A bar that stands in a wider picture is wider, and so is what stands beside the shares. */
  const grown = stand ? Math.min(1.25, H / 2.45) : 1;
  const state = (part: Three, raw: number, amounts: Three, over: boolean) => {
    const { dollars, percents } = figures(amounts);
    const long = part.map((p) => p * L);
    const head = stand && over ? 0.28 : 0;
    const on = long.map(
      (l) => !raw && l >= head + (stand ? SHORT.standing : SHORT.lying),
    );
    const mine = (list: readonly number[]) => list.filter((_, i) => on[i]);
    const pct = percents.map((p) => shareWidth(w, p));
    const sums = dollars.map((n) => widest(w, prefix + money.format(n), BOLD));
    const most = Math.max(0, ...mine(pct));
    if (stand) {
      // As high as the shortest piece allows. The amount stands beside the share, and so does the name if it can.
      const top = Math.min(
        0.8,
        ...mine(long).map((l) => (l - 0.3 - head) / CAP),
      );
      const beside = (a: number) => H - 2 * m - a * most - 0.15;
      let a = top;
      const fits = () =>
        beside(a) >= 0.2 * grown * Math.max(0, ...mine(sums)) &&
        (over || beside(a) >= 0.18 * grown * Math.max(0, ...mine(names)));
      while (a > Math.min(top, 0.5) && !fits()) a -= 0.01;
      const b = even(
        sums.map((k) => beside(a) / k),
        on,
        0.06,
        0.25 * grown,
      );
      const room = over ? H - 2 * m : beside(a);
      const n = even(
        names.map((k) => room / k),
        on,
        over ? 0.16 : 0.13,
        0.21 * grown,
      );
      const lines = labels.map((t, i) =>
        wrap(w, t, room / (n[i] as number), 1),
      );
      return {
        ok: over || fits(),
        sizes: { a, b, n },
        lines,
        on,
        wide: pct.map(() => H),
        pct: most,
      };
    }
    const room = long.map((l) => Math.max(0.3, l - 2 * m));
    const of = (list: readonly number[]) =>
      room.map((r, i) => r / (list[i] as number));
    const b = even(of(sums), on, 0.06, 0.205);
    const n = even(
      labels.map((t, i) => whole(w, t, room[i] as number, NAMES)),
      on,
      NAMES[2],
      0.19,
    );
    const lines = labels.map((t, i) =>
      wrap(w, t, (room[i] as number) / (n[i] as number), 3),
    );
    const rows = Math.max(1, ...mine(lines.map((l) => l.length)));
    const high = [0.6, 0.45, 0.37][rows - 1] as number;
    const a = Math.min(high, ...mine(of(pct)));
    const wide = pct.map((p, i) =>
      Math.max(
        p * a,
        (sums[i] as number) * (b[i] as number),
        ...(lines[i] ?? []).map((t) => w(t, BOLD) * (n[i] as number)),
      ),
    );
    return { ok: true, sizes: { a, b, n }, lines, on, wide, pct: most };
  };
  const both = (over: boolean) =>
    [
      state(split.from, split.rawFrom, split.old, over),
      state(split.to, split.rawTo, split.now, over),
    ] as const;
  let [from, to] = both(false);
  const over = !from.ok || !to.ok;
  if (over) [from, to] = both(true);
  const place = three((i) =>
    to.on[i] ? "piece" : split.rawTo || !split.to[i] ? "bench" : "card",
  );

  const { dollars, percents } = figures(split.now);
  /** A block of its own with so much room, its share no larger than those on the pieces. */
  const block = (where: string, room: number, top: number) => {
    const counts = place.map((p) => p === where);
    const n = even(
      labels.map((t) => whole(w, t, room, SMALL)),
      counts,
      SMALL[1],
      0.155,
    );
    const lines = labels.map((t, i) => wrap(w, t, room / (n[i] as number), 2));
    const a = Math.min(
      // Two lines of name take their room from the share.
      lines.some((l, i) => counts[i] && l.length > 1) ? 0.36 : top,
      to.on.some(Boolean) ? to.sizes.a : 1,
      ...percents
        .filter((_, i) => counts[i])
        .map((p) => room / shareWidth(w, p)),
    );
    const b = even(
      dollars.map((n) => room / w(prefix + money.format(n), BOLD)),
      counts,
      0.05,
      0.16,
    );
    return { sizes: { a, b, n }, lines };
  };
  const card = block("card", CARD.w - 0.18, 0.44);

  const benched = [0, 1, 2].filter((i) => place[i] === "bench");
  const across = stand ? H + 0.2 : L + 0.3;
  const column = stand ? across / 3 : 1.05;
  const bench = block("bench", column - 0.12, 0.46);
  // Each under the place where its piece would be, as far as they do not get in each other's way.
  const seam = [0, split.to[0], split.to[0] + split.to[1]];
  const x = [0, 0, 0];
  const right = stand ? across / 2 : L / 2 + 0.1;
  benched.forEach((i, k) => {
    const before = k
      ? (x[benched[k - 1] as number] as number) + column
      : -Infinity;
    const wish = stand
      ? -across / 2 + 0.05 + column * k
      : split.rawTo
        ? (i / 3 - 0.5) * L + 0.06
        : ((seam[i] as number) - 0.5) * L;
    x[i] = Math.max(
      before,
      Math.min(wish, right - column * (benched.length - k) + 0.1),
    );
  });
  // One line, or two where that would get too small.
  const one = across / w(title, BOLD);
  const size = one >= 0.17 ? Math.min(0.225 * grown, one) : 0.19;
  const lines = wrap(w, title, across / size, 2);
  const wide = Math.max(...lines.map((t) => w(t, BOLD))) * size;
  const left = stand ? -H / 2 - 0.02 : -L / 2 - 0.17;
  const under = benched.some(
    (i) => stand || (x[i] as number) < left + wide + 0.2,
  );
  const y = (under ? 1.05 : 0.17) + CAP * size;
  return {
    from,
    to,
    over,
    place,
    card,
    bench: {
      ...bench,
      x: x as unknown as Three,
      title: {
        size,
        lines,
        x: left,
        y,
        wide,
        low: y + (lines.length - 1) * size * LINE,
      },
    },
  };
};

/* ------------------------------------------------------------------- print */

type Pen = CanvasRenderingContext2D;
/** White is ink, black is none. Drawn in thousandths of a unit. */
const page = (
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
  draw: (c: Pen) => void,
) => {
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c) throw new Error("This browser has no canvas to print on.");
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.fillStyle = "#000";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.setTransform(
    canvas.width / (w * 1000),
    0,
    0,
    canvas.height / (h * 1000),
    0,
    0,
  );
  c.fillStyle = "#fff";
  draw(c);
};
const write = (
  c: Pen,
  family: string,
  text: string,
  x: number,
  y: number,
  size: number,
  style = BOLD,
) => {
  set(c, family, size * 1000, style);
  c.fillText(text, x * 1000, y * 1000);
  return c.measureText(text).width / 1000;
};
const share = (
  c: Pen,
  family: string,
  percent: number,
  x: number,
  y: number,
  a: number,
) => {
  // Large figures begin a little inside their own room.
  const left = x - a * 0.045;
  const wide = write(c, family, String(percent), left, y, a, HEAVY);
  write(
    c,
    family,
    "%",
    left + wide + a * 0.03,
    y - CAP * a * (1 - SIGN),
    a * SIGN,
    HEAVY,
  );
};
type Words = { lines: readonly string[]; percent: number; sum: string };
/** Name, share and amount under each other, the foot of the amount at `y`. */
const stack = (
  c: Pen,
  family: string,
  text: Words,
  x: number,
  y: number,
  { a, b, n }: { a: number; b: number; n: number },
  air: number,
) => {
  write(c, family, text.sum, x, y, b);
  const mid = y - CAP * b - air;
  share(c, family, text.percent, x, mid, a);
  const top = mid - CAP * a - air - 0.005;
  text.lines.forEach((line, k) => {
    write(c, family, line, x, top - (text.lines.length - 1 - k) * n * LINE, n);
  });
};
const of = (s: Sizes, i: number) => ({
  a: s.a,
  b: s.b[i] as number,
  n: s.n[i] as number,
});

/** One page for each channel: what its piece shows at this moment, or its card. */
export const printPieces = (
  canvas: HTMLCanvasElement,
  now: { part: Three; dollars: Three; percents: Three; q: number },
  shape: Shape,
  setting: Setting,
  { prefix, family }: Wording,
  put: (k: number) => void,
) => {
  const { from, to, place, card } = setting;
  const field = fieldOf(shape);
  const w = widthOf(family);
  const k = now.q;
  // A state that has no words on its pieces has no say in how large they are.
  const [first, last] = [from, to].map((s) => s.on.some(Boolean));
  const along = (x: number, y: number) =>
    !first ? y : !last ? x : mix(x, y, k);
  for (const i of [0, 1, 2]) {
    const words = {
      lines: (k < 0.5 ? from : to).lines[i] ?? [],
      percent: now.percents[i] as number,
      sum: prefix + money.format(now.dollars[i] as number),
    };
    page(canvas, field.w, field.h, (c) => {
      if (k >= 1 && place[i] === "card") {
        const block = { ...words, lines: card.lines[i] ?? [] };
        stack(c, family, block, 0.09, CARD.h - 0.2, of(card.sizes, i), 0.075);
        return;
      }
      const [x, y] = [of(from.sizes, i), of(to.sizes, i)];
      // Where the words come or go, they keep the size they have on the piece that is long enough for them.
      const own = (p: number, q: number) =>
        !from.on[i] ? q : !to.on[i] ? p : mix(p, q, k);
      const sizes = { a: along(x.a, y.a), b: own(x.b, y.b), n: own(x.n, y.n) };
      // They leave a piece that gets too short for them, and come to one that has grown.
      const long = (now.part[i] as number) * shape.L;
      const need = shape.stand
        ? CAP * sizes.a + 0.2
        : shareWidth(w, words.percent) * sizes.a + 0.05;
      const seen = (from.on[i] ? 1 - k : 0) + (to.on[i] ? k : 0);
      c.globalAlpha = clamp((long - need) / 0.08 + 0.6) * clamp(seen * 3);
      if (!c.globalAlpha) return;
      if (!shape.stand)
        return stack(
          c,
          family,
          words,
          MARGIN.lying,
          shape.H - 0.15,
          sizes,
          0.095,
        );
      const m = MARGIN.standing;
      const head = setting.over ? sizes.n * CAP + 0.11 : 0;
      const foot = m + head + CAP * sizes.a;
      share(c, family, words.percent, m, foot, sizes.a);
      const beside = m + sizes.a * along(from.pct, to.pct) + 0.15;
      write(
        c,
        family,
        words.lines[0] ?? "",
        head ? m : beside,
        m + CAP * sizes.n,
        sizes.n,
      );
      write(c, family, words.sum, beside, foot, sizes.b);
    });
    put(i);
  }
};

/** What is engraved in the front of the bench: the title, and every channel that got nothing. */
export const printBench = (
  canvas: HTMLCanvasElement,
  split: Split,
  shape: Shape,
  setting: Setting,
  { prefix, family }: Wording,
) => {
  const { bench, place } = setting;
  const { dollars, percents } = figures(split.now);
  page(canvas, FASCIA.w, FASCIA.h, (c) => {
    const mid = FASCIA.w / 2;
    const { title } = bench;
    title.lines.forEach((line, k) => {
      write(
        c,
        family,
        line,
        mid + title.x,
        title.y + k * title.size * LINE,
        title.size,
      );
    });
    for (const i of [0, 1, 2]) {
      if (place[i] !== "bench") continue;
      const x = mid + (bench.x[i] as number);
      // A mark in the edge, where the blade would have gone in.
      if (!shape.stand) c.fillRect(x * 1000, 0, 14, 105);
      const words = {
        lines: bench.lines[i] ?? [],
        percent: percents[i] as number,
        sum: prefix + money.format(dollars[i] as number),
      };
      stack(c, family, words, x, 0.86, of(bench.sizes, i), 0.075);
    }
  });
};
