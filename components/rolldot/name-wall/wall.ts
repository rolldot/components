import { SCENE_FPS } from "@/lib/rolldot/frame-rate";
import { NAMES } from "./sample-names";

/** Where everything hangs and when it happens. No React in here, only numbers. */

export type WallName = {
  name: string;
  /** First small line beside the name, for example "$86,000". */
  value?: string;
  /** Second small line, for example "−41% usage". */
  note?: string;
  /** Numbers for the small curve, oldest first. Any scale. */
  trend?: readonly number[];
};

/** Width of a text in pixels. `tracking` is the letter spacing in em. */
export type Ruler = (text: string, px: number, tracking: number) => number;

export const ROW = 148;
export const TYPE = 136;
export const TRACKING = -0.05;
export const NOTE = { size: 19, line: 24, tracking: -0.01 };
/** Size of the small curve, dot included. */
export const CURVE = { w: 112, h: 48 };
const SPACE = 0.2 * TYPE;
/** Free space left and right of a name. */
const PAD = [32, 34] as const;
const BESIDE = 18;
/** Room for the dot on a card without figures. */
const BARE = 58;

/* ------------------------------------------------------------------- pieces */

export type Entry = {
  item: WallName;
  row: number;
  x: number;
  w: number;
  nameW: number;
  /** Partly covered by a card once it opens: these step back. */
  under: boolean;
};
export type Card = Omit<Entry, "under"> & {
  /** Width of the gap it leaves in its row. `w` is the width of the open card. */
  hole: number;
  /** Left edge of the small lines in the row. 0 if there are none. */
  noteX: number;
  /** From the left edge of the small lines to the right edge of the open card. */
  noteEnd: number;
  /** How large the name still is on the open card. */
  shrink: number;
};
export type Word = { text: string; row: number; x: number; w: number };

const lines = (item: WallName) =>
  [item.value, item.note].filter(Boolean).length;
export const hasCurve = (item: WallName) => (item.trend?.length ?? 0) > 1;

const measured = (item: WallName, ruler: Ruler) => {
  const nameW = ruler(item.name, TYPE, TRACKING);
  const small = Math.max(
    ...[item.value, item.note].map((s) =>
      s ? ruler(s, NOTE.size, NOTE.tracking) : 0,
    ),
  );
  const column = Math.max(small, hasCurve(item) ? CURVE.w : 0);
  // A name without anything beside it needs more air, or two of them read as one.
  const w = PAD[0] + nameW + (column ? BESIDE + column : 40) + PAD[1];
  return { item, nameW, small, column, w };
};

const asCard = (item: WallName, ruler: Ruler) => {
  const { nameW, small, column, w: closed } = measured(item, ruler);
  if (!column) {
    const shrink = 0.72;
    const w = PAD[0] + nameW * shrink + BARE + PAD[1];
    const hole = Math.max(closed, w);
    return { item, nameW, w, hole, noteX: 0, noteEnd: 0, shrink };
  }
  const shrink = 0.6;
  const noteEnd =
    small * 1.5 + (hasCurve(item) ? 170 + (small ? 20 : 0) : PAD[1]);
  // A short name leaves no room for the larger figures, so its card grows. A long one leaves too much.
  const least = PAD[0] + nameW * shrink + 26 + noteEnd;
  const w = Math.max(least, Math.min(closed, least + 90));
  return {
    item,
    nameW,
    w,
    hole: Math.max(closed, w),
    noteX: PAD[0] + nameW + BESIDE,
    noteEnd,
    shrink,
  };
};

/** Top of the small lines, before and after the card has opened. */
export const noteTop = (item: WallName): [closed: number, open: number] => [
  (ROW - 9 - lines(item) * NOTE.line - (hasCurve(item) ? CURVE.h + 3 : 0)) / 2,
  (ROW - 2 - lines(item) * NOTE.line * 1.5) / 2,
];

/* --------------------------------------------------------------------- wall */

/** Where the first name of a row starts, seen from the sentence. */
export const STAGGER = [130, -220, 460, 20, 250, -140, 380, 140, -80, 290, 50];

export const arrange = (input: {
  lines: readonly (readonly string[])[];
  names: readonly WallName[];
  caught: readonly WallName[];
  ruler: Ruler;
  aspect: number;
}) => {
  const { ruler } = input;
  const count = input.lines.length;

  // 1. The sentence. x counts from its left edge, rows from its first line.
  const words = input.lines.map((line, row) => {
    let x = 0;
    return line.map((text): Word => {
      const w = ruler(text, TYPE, TRACKING);
      const word = { text, row, x, w };
      x += w + SPACE;
      return word;
    });
  });
  const ends = words.map((line) => {
    const last = line[line.length - 1];
    return last ? last.x + last.w : 0;
  });
  const longest = Math.max(...ends);

  // 2. The cards. A floating card covers a little of the row above it, so none hangs right below the sentence.
  const [a, b, c] = input.caught.map((item) => asCard(item, ruler));
  const cards: Card[] = [];
  let reach = longest;
  const hang = (card: ReturnType<typeof asCard>, row: number, x: number) => {
    cards.push({ ...card, row, x });
    reach = Math.max(reach, x + card.w);
  };
  const wideEnough = input.aspect > 1.2;
  const lastWord = words[0]?.[words[0].length - 1]?.x ?? 0;
  if (wideEnough) {
    if (a)
      hang(a, -1, Math.max(40, Math.min(lastWord - 76, longest + 330 - a.w)));
    if (b) {
      const left = c ? 65 + c.w - 91 : 0;
      const behind = Math.max((ends[count - 1] ?? 0) + 11, left);
      const fits = behind + b.w <= Math.max(1700, longest + 430);
      hang(
        b,
        fits ? count : count + 1,
        fits ? behind : Math.max(left, longest * 0.55),
      );
      if (c) hang(c, fits ? count + 1 : count + 2, 65);
    }
  } else {
    // In a square or upright picture there is no room beside the sentence, but plenty below it.
    const edge = Math.max(longest, ...[a, b, c].map((card) => card?.w ?? 0));
    if (a) hang(a, -1, Math.max(0, Math.min(lastWord - 76, edge - a.w)));
    if (b) hang(b, count + 1, edge - b.w);
    if (c) hang(c, count + 3, 0);
  }

  // 3. The camera. 2080 pixels are right for a picture 1564 wide and five rows high. With less in it, some of the wall still belongs in the picture.
  const rows = cards.map((card) => card.row);
  const [top, bottom] = [Math.min(0, ...rows), Math.max(count - 1, ...rows)];
  const upright = Math.max(1, 16 / 9 / input.aspect);
  const far = Math.max(
    wideEnough ? 0.8 : 0.6,
    reach / (wideEnough ? 1564 : 1480),
    (bottom - top + 1) / 5.75 / upright,
  );
  const [first, last] = [words[0]?.[0], words[0]?.[words[0].length - 1]];
  const wide = {
    first: Math.max(780, (first?.w ?? 0) * 1.7),
    last: Math.max(1050, (last?.w ?? 0) * 1.9),
    all: 2080 * far,
  };
  const middle = {
    x: reach * 0.4923,
    y: ((top + bottom + 1) / 2) * ROW - (cards.length ? 50 : 20),
  };

  // 4. The wall is large enough that no edge ever comes into the picture.
  const big = Math.max(1, far, wide.first / 780, wide.last / 1050);
  const tall = big * upright;
  const left = Math.round(2200 * big - middle.x);
  const width = Math.round(left + middle.x + 2090 * big);
  const above = Math.ceil((2330 * tall - middle.y) / ROW - 0.1);
  const height = above + Math.ceil((middle.y + 864 * tall) / ROW - 0.1);

  // 5. The other names, from the sentence outwards, so the first ones of the list are the ones you read.
  const caught = new Set(input.caught.map((item) => item.name));
  const pool = input.names
    .filter((item) => !caught.has(item.name))
    .map((item) => ({
      ...measured(item, ruler),
      hung: [] as [x: number, y: number][],
    }));
  const entries: Entry[] = [];
  /** A name nobody has seen yet, or else the one whose copies are farthest away. */
  const next = (x: number, row: number) => {
    let best = pool[0];
    let most = -1;
    for (const one of pool) {
      if (!one.hung.length) return one;
      const near = Math.min(
        ...one.hung.map(([px, py]) => Math.hypot(px - x, (py - row) * ROW * 2)),
      );
      if (near > most) [best, most] = [one, near];
    }
    return best;
  };
  const fill = (row: number, from: number, to: number) => {
    const forward = to > from;
    let x = from;
    while (forward ? x < to : x > to) {
      const one = next(x, row);
      if (!one) return;
      if (!forward) x -= one.w;
      one.hung.push([x, row]);
      const { item, nameW, w } = one;
      entries.push({ item, nameW, w, row, x, under: false });
      if (forward) x += w;
    }
  };
  const order = Array.from({ length: height }, (_, i) => i - above).sort(
    (p, q) =>
      Math.abs(p - (count - 1) / 2) - Math.abs(q - (count - 1) / 2) || p - q,
  );
  for (const row of order) {
    const card = cards.find((one) => one.row === row);
    const line = ends[row];
    const [from, to] =
      line !== undefined
        ? [-24, line + 90]
        : card
          ? [card.x, card.x + card.hole]
          : [0, 0].fill(STAGGER[(((-1 - row) % 11) + 11) % 11] ?? 0);
    // The rows around the sentence crawl, so they reach a little farther than the wall.
    fill(row, to ?? 0, width - left + 80);
    fill(row, from ?? 0, -left - 80);
  }
  for (const card of cards)
    for (const one of entries) {
      const over =
        Math.min(one.x + one.w, card.x + card.w) - Math.max(one.x, card.x);
      if (
        (one.row === card.row - 1 && over > one.w * 0.3) ||
        (one.row === card.row && Math.abs(one.x - card.x - card.hole) < 1)
      )
        one.under = true;
    }

  return {
    left,
    above,
    size: [width, height * ROW] as const,
    rows: order.map((row) => ({
      row,
      own: ends[row] !== undefined,
      words: words[row] ?? [],
      entries: entries.filter((one) => one.row === row),
      cards: cards.filter((one) => one.row === row),
    })),
    wide,
    middle: [left + middle.x, above * ROW + middle.y] as const,
  };
};
export type Wall = ReturnType<typeof arrange>;

/* --------------------------------------------------------------------- time */

/** Seconds. The first line sets the pace, everything else follows from its last word. */
export const schedule = (words: readonly (readonly string[])[]) => {
  const cues: number[][] = [];
  let clock = 0.5;
  words.forEach((line, row) => {
    const [step, stop] = row ? [0.22, 0.24] : [0.42, 0.5];
    if (row === 1) clock += 1.78;
    if (row > 1) clock += 0.5;
    cues.push(
      line.map((_, i) => {
        if (i) clock += i === line.length - 1 ? stop : step;
        return clock;
      }),
    );
  });
  const first = cues[0]?.[cues[0].length - 1] ?? 0.5;
  const back = (words.length > 1 ? clock : first + 2.24) + 0.64;
  return {
    words: cues,
    /** The three names begin to go out. */
    leave: first + 0.53,
    /** They are caught. */
    back,
    end: back + 2.4,
    shots: { last: first + 0.33, all: first + 2.43, rest: back + 4.1 },
  };
};
export type Cue = ReturnType<typeof schedule>;

const split = (lines: readonly string[]) =>
  lines
    .map((line) => line.split(/\s+/).filter(Boolean))
    .filter((l) => l.length);

/* -------------------------------------------------------------- sample names */

/** The same number between 0 and 1 for the same input. */
export const random = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const curve = (seed: number, falls: boolean) =>
  Array.from({ length: 22 }, (_, i) => {
    const k = i / 21;
    return (
      (falls ? 0.84 - 0.76 * k ** 1.5 : 0.45 + 0.28 * k) +
      Math.sin(i * 1.7 + seed * 3.1) * 0.05 +
      Math.sin(i * 0.63 + seed * 7.7) * 0.06
    );
  });

/** Sample accounts. Only the sample gets invented figures, your own names never do. */
export const sampleWall = (): WallName[] =>
  NAMES.map((name) => {
    const n = [...name].reduce((s, c) => s * 31 + c.charCodeAt(0), 7) % 9973;
    const value = Math.round(14 + random(n) * 104);
    const rest = String(Math.round(random(n + 1) * 9) * 100).padStart(3, "0");
    return {
      name,
      value: `$${value},${rest}`,
      note: `+${Math.round(1 + random(n + 2) * 23)}% usage`,
      trend: curve(name.length + 1 + Math.floor(random(n + 3) * 30), false),
    };
  });

export const sampleCaught: readonly WallName[] = [
  {
    name: "Tarnbridge",
    value: "$86,000",
    note: "−41% usage",
    trend: curve(18, true),
  },
  {
    name: "Corbrae",
    value: "$52,800",
    note: "−28% usage",
    trend: curve(21, true),
  },
  {
    name: "Halden Labs",
    value: "$75,200",
    note: "−36% usage",
    trend: curve(26, true),
  },
];
export const sampleLines = ["Know who’s leaving.", "Before they do."] as const;

/** An empty sentence counts as none, then the sample stands in. */
export const wordsOf = (lines: readonly string[]) => {
  const words = split(lines);
  return words.length ? words : split(sampleLines);
};

/** How long the scene needs, in seconds: `durationInFrames={Math.ceil(nameWallSeconds(props) * fps)}`. */
export const nameWallSeconds = ({
  lines = sampleLines,
  delay = 0,
  speed = 1,
}: {
  lines?: readonly string[];
  delay?: number;
  speed?: number;
} = {}) => delay / SCENE_FPS + schedule(wordsOf(lines)).end / speed;
