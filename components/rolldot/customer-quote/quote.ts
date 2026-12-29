/**
 * Everything Customer Quote works out before it draws: which words belong to the key phrase, where the lines
 * break, how large the type gets, where the plates and the name plate sit, where the camera stands and when
 * each thing happens. No React in here.
 */

export type Ruler = (text: string, px: number, tracking: number) => number;

export type Word = {
  text: string;
  key: boolean;
  /** What stands on the first or the last word of the phrase and is not part of it: a bracket before, a full stop after. It stays off the plate. */
  lead?: string;
  trail?: string;
};

// The person and the company are the ones Camera Move's sample app already shows. No new names.
export const sampleQuote = {
  quote:
    "We used to find out at renewal, when it was too late. Now we see it six weeks earlier, and last quarter we kept 12 of the 14 accounts Tenure flagged.",
  highlight: "kept 12 of the 14 accounts",
  name: "Ruth Okafor",
  role: "Head of Customer Success",
  company: "Kestrel Pay",
};

/** The letters on the round mark: of the person, without one of the company, without both none. */
export const initialsOf = (name: string, company = "") =>
  (name.trim() || company.trim())
    .split(/\s+/)
    .map((part) => [...part][0] ?? "")
    .filter((letter) => /\p{L}|\p{N}/u.test(letter))
    .slice(0, 2)
    .join("")
    .toUpperCase();

/* -------------------------------------------------------------------- words */

const tidy = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["“”„«»]+\s*|\s*["“”«»]+$/g, "");

/**
 * The quote as words. A word belongs to the key phrase when it shares a letter with it. What else stands on that word,
 * like a full stop or a comma, is kept apart: the plate holds what you marked and nothing more. Without a phrase, or
 * with one the quote does not contain, no word is key.
 */
export const wordsOf = (quote: string, highlight = ""): Word[] => {
  const text = tidy(quote);
  const phrase = tidy(highlight);
  let from = phrase ? text.indexOf(phrase) : -1;
  if (from < 0 && phrase)
    from = text.toLowerCase().indexOf(phrase.toLowerCase());
  const to = from + phrase.length;
  return [...text.matchAll(/\S+/g)].map((found) => {
    const [start, end] = [found.index, found.index + found[0].length];
    if (from < 0 || start >= to || end <= from)
      return { text: found[0], key: false };
    return {
      text: found[0],
      key: true,
      lead: start < from ? text.slice(start, from) : undefined,
      trail: end > to ? text.slice(to, end) : undefined,
    };
  });
};

/** A word in the pieces that are set apart. Only the first piece has a space before it. */
const piecesOf = (word: Word) =>
  word.key && (word.lead || word.trail)
    ? [
        { text: word.lead ?? "", key: false },
        {
          text: word.text.slice(
            word.lead?.length ?? 0,
            word.text.length - (word.trail?.length ?? 0),
          ),
          key: true,
        },
        { text: word.trail ?? "", key: false },
      ].filter((piece) => piece.text)
    : [{ text: word.text, key: word.key }];

/* ------------------------------------------------------------------ numbers */

const rad = Math.PI / 180;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export const TRACKING = -0.045;
/** Line height in ems. */
export const LEADING = 1.375;

/** The plate under the key phrase, in ems of the quote. Thin on purpose: a sheet, not a key. */
export const PLATE = {
  pad: 0.13,
  top: 0.13,
  height: 1.13,
  radius: 0.1,
  lift: 0.16,
};
/** Line height and letter spacing on the name plate, in ems: the first line, the one below it, the source. */
export const WHO = {
  main: { line: 1.14, tracking: -0.035 },
  second: { line: 1.24, tracking: -0.025 },
  quiet: { line: 1.42, tracking: -0.01 },
};
/** The phrase stands up in at most this many beats. A longer one comes in groups of words. */
export const MOST_BEATS = 12;

/** Which key words come up together: one by one up to twelve, then in pairs, in threes and so on. */
export const beatsOf = (keys: number) => {
  const each = Math.max(1, Math.ceil(keys / MOST_BEATS));
  return Array.from({ length: Math.ceil(keys / each) }, (_, g) => ({
    from: g * each,
    to: Math.min(keys, (g + 1) * each),
  }));
};

/** How the camera looks while it reads, close to the line. Nearly square to the wall, leaning back: the lines below are nearer. */
export const READ = { turn: -3, tilt: 34, roll: 0.8 };
/** The three views of the whole thing: stepped back, come closer, and where it would end up. The film ends between the last two. */
const VIEWS = {
  wide: { turn: 1.5, tilt: 26, roll: -0.3, fill: 0.78 },
  close: { turn: 7, tilt: 22, roll: -1.3, fill: 0.86 },
  rest: { turn: 3.5, tilt: 20, roll: -0.5, fill: 0.92 },
};

/** The camera reads this much closer than it ends, at most. The wall is drawn that much larger, so the close view is sharp. */
const NEAR = 1.5;
/** How close to the edge of the picture the word that is read may come, as a share of its width. */
const EDGE = 0.08;
/** How far the camera may travel along one line, in widths of the picture. */
const PAN = 0.45;
/** With this much time to spare for every way back to the start of the next line, in seconds, the camera travels the full `PAN`. */
const RETURN = 0.2;
/** How fast the camera goes back to the start of the next line, in widths of the picture a second. Faster, and no line can be read on the way. */
const SWEEP = 1.4;
/** How far the camera sinks along one line, in line heights each way. */
const SINK = 0.32;
/** Lines of the quote that fill the height of the close view. */
const LINES = 2.6;

// A plate that floats is seen away from where it lies: up, and towards the edge of the picture it is nearer to.
// Its neighbours keep that much away, plus a little air.
const AIR = 0.09;
const aside = (lift: number) => lift * 0.7;
const above = (lift: number) => lift * 0.9;

/** Area of the wall. Constant, so the lens and the lamp look the same in every format. */
const WALL = 6400 * 4200;

/* -------------------------------------------------------------------- lines */

type Extras = {
  before: number;
  after: number;
  pad: number;
  /** The same where no space stands between the plate and its neighbour. */
  lead: number;
  trail: number;
};

/** Width of the words `from` to `to` set as one line, in ems, with the room a plate needs. */
const lineWidth = (
  words: readonly Word[],
  widths: readonly number[],
  space: number,
  extras: Extras,
  from: number,
  to: number,
) => {
  let w = 0;
  for (let i = from; i < to; i++) {
    const [word, prev] = [words[i], words[i - 1]];
    if (!word) continue;
    if (i > from) {
      w += space;
      if (word.key && !word.lead && !prev?.key) w += extras.before;
      if (!word.key && prev?.key && !prev.trail) w += extras.after;
    }
    if (word.lead) w += extras.lead;
    if (word.trail) w += extras.trail;
    w += widths[i] ?? 0;
  }
  const last = words[to - 1];
  if (last?.key && !last.trail) w += extras.pad;
  return w;
};

/** The breaks that make `count` lines of even length. Returns the first word of every line. */
const breaks = (
  words: readonly Word[],
  width: (from: number, to: number) => number,
  count: number,
  /** How much a break inside the phrase costs, in line lengths. */
  whole: number,
) => {
  const n = words.length;
  const even = width(0, n) / count;
  const keys = words.filter((w) => w.key).length;
  const best: { cost: number; from: number }[][] = [];
  for (let l = 0; l <= count; l++) {
    best.push([]);
    for (let j = 0; j <= n; j++)
      best[l]?.push({ cost: l === 0 && j === 0 ? 0 : Infinity, from: 0 });
  }
  for (let l = 1; l <= count; l++)
    for (let j = l; j <= n; j++) {
      let cell = { cost: Infinity, from: 0 };
      for (let i = l - 1; i < j; i++) {
        const before = best[l - 1]?.[i]?.cost ?? Infinity;
        if (before === Infinity) continue;
        const w = width(i, j);
        // The phrase stays in one piece unless that makes a line far too long.
        const split =
          i > 0 && words[i - 1]?.key && words[i]?.key ? (even * whole) ** 2 : 0;
        // A last line of one short word looks left over.
        const widow =
          j === n && count > 1 && w < even * 0.36 ? (even * 0.45) ** 2 : 0;
        // One word of a longer phrase alone on a sheet looks like a label.
        const alone =
          keys > 1 && words.slice(i, j).filter((x) => x.key).length === 1
            ? (even * 0.6) ** 2
            : 0;
        const cost = before + (w - even) ** 2 + split + widow + alone;
        if (cost < cell.cost) cell = { cost, from: i };
      }
      const row = best[l];
      if (row) row[j] = cell;
    }
  const starts: number[] = [];
  let j = n;
  for (let l = count; l > 0; l--) {
    const i = best[l]?.[j]?.from ?? 0;
    starts.unshift(i);
    j = i;
  }
  return starts;
};

/* ------------------------------------------------------------------- camera */

type Size = readonly [number, number];
type Point = readonly [number, number];

/** Where a point of the wall lands in the picture, -1 to 1 both ways. The same sums as Camera Move. */
const lens = (
  size: Size,
  aspect: number,
  aim: Point,
  wide: number,
  look: { turn: number; tilt: number; roll: number },
) => {
  const [W, H] = size;
  const unit = Math.sqrt(W * H) / 1265;
  const place = ([x, y]: Point) =>
    [(x - W / 2) / unit, (H / 2 - y) / unit, 0] as const;
  const half = Math.sqrt(0.12764 / aspect);
  const d = wide / unit / (2 * half * aspect);
  const [turn, tilt, roll] = [
    look.turn * rad,
    look.tilt * rad,
    look.roll * rad,
  ];
  const target = place(aim);
  const eye = [
    target[0] + d * Math.sin(turn) * Math.cos(tilt),
    target[1] - d * Math.sin(tilt),
    d * Math.cos(turn) * Math.cos(tilt),
  ] as const;
  const norm = (v: readonly number[]) => {
    const l = Math.hypot(...v) || 1;
    return v.map((x) => x / l);
  };
  const cross = (a: readonly number[], b: readonly number[]) => [
    (a[1] ?? 0) * (b[2] ?? 0) - (a[2] ?? 0) * (b[1] ?? 0),
    (a[2] ?? 0) * (b[0] ?? 0) - (a[0] ?? 0) * (b[2] ?? 0),
    (a[0] ?? 0) * (b[1] ?? 0) - (a[1] ?? 0) * (b[0] ?? 0),
  ];
  const dot = (a: readonly number[], b: readonly number[]) =>
    (a[0] ?? 0) * (b[0] ?? 0) +
    (a[1] ?? 0) * (b[1] ?? 0) +
    (a[2] ?? 0) * (b[2] ?? 0);
  const forward = norm(target.map((x, i) => x - (eye[i] ?? 0)));
  const right0 = norm(cross(forward, [0, 1, 0]));
  const up0 = cross(right0, forward);
  const [c, s] = [Math.cos(roll), Math.sin(roll)];
  const right = right0.map((x, i) => x * c + (up0[i] ?? 0) * s);
  const up = up0.map((x, i) => x * c - (right0[i] ?? 0) * s);
  return (p: Point): Point => {
    const v = place(p).map((x, i) => x - (eye[i] ?? 0));
    const z = dot(v, forward);
    return [dot(v, right) / (z * half * aspect), dot(v, up) / (z * half)];
  };
};

export type View = { aim: Point; wide: number };

/** The view from which the points fill `fill` of the picture, in its width or its height, and sit in its middle. */
const frame = (
  size: Size,
  aspect: number,
  points: readonly Point[],
  look: { turn: number; tilt: number; roll: number; fill: number },
): View => {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  let aim: Point = [
    (Math.min(...xs) + Math.max(...xs)) / 2,
    (Math.min(...ys) + Math.max(...ys)) / 2,
  ];
  let wide = (Math.max(...xs) - Math.min(...xs)) / look.fill;
  for (let round = 0; round < 14; round++) {
    const see = lens(size, aspect, aim, wide, look);
    const seen = points.map(see);
    const [x0, x1] = [
      Math.min(...seen.map((p) => p[0])),
      Math.max(...seen.map((p) => p[0])),
    ];
    const [y0, y1] = [
      Math.min(...seen.map((p) => p[1])),
      Math.max(...seen.map((p) => p[1])),
    ];
    // How the picture moves when the camera looks one pixel further right or down.
    const [ox, oy] = see(aim);
    const [ax, ay] = see([aim[0] + 1, aim[1]]);
    const [bx, by] = see([aim[0], aim[1] + 1]);
    const [m00, m01, m10, m11] = [ax - ox, bx - ox, ay - oy, by - oy];
    const det = m00 * m11 - m01 * m10 || 1e-9;
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
    aim = [
      aim[0] + (cx * m11 - cy * m01) / det,
      aim[1] + (cy * m00 - cx * m10) / det,
    ];
    wide *= Math.max((x1 - x0) / 2, (y1 - y0) / 2) / look.fill;
  }
  return { aim, wide };
};

/* ------------------------------------------------------------------ arrange */

export type Piece = {
  key: boolean;
  /** Left edge of its text in the block, in pixels. */
  x: number;
  w: number;
  /** How far left of that it stands while the sentence is still whole: the room its line makes for the sheets. */
  slack: number;
  words: { text: string; n: number; x: number; w: number }[];
};

export type PlateBox = {
  line: number;
  /** In the block, in pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Where its text starts inside it. */
  inset: number;
  /** How much of its height was added above and below for letters that need it. */
  more: Point;
  slack: number;
  words: { text: string; x: number; beat: number }[];
  /** The key words on it, counted through the whole phrase. */
  from: number;
  to: number;
  /** How far its colour has come after each beat that reaches it, and which beat of the phrase that is. */
  rests: { beat: number; w: number }[];
};

export type Who = {
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
  lift: number;
  /** Size 0: no mark. */
  mark: { x: number; y: number; size: number };
  lines: {
    text: string;
    x: number;
    y: number;
    size: number;
    line: number;
    tracking: number;
    kind: "main" | "second" | "quiet";
  }[];
};

/** The camera reading: how wide its close view is, and for every line when it is read and where camera and lamp are at its first and its last word. */
export type Reading = {
  wide: number;
  lines: {
    from: number;
    to: number;
    aim: [Point, Point];
    lamp: [Point, Point];
  }[];
  /** When each word is read, in seconds. */
  when: number[];
};

export type Arranged = {
  size: Size;
  /** Top left corner of the block on the wall. */
  origin: Point;
  type: number;
  line: number;
  space: number;
  lines: { y: number; pieces: Piece[] }[];
  plates: PlateBox[];
  lift: number;
  who: Who;
  views: Record<
    keyof typeof VIEWS,
    View & { turn: number; tilt: number; roll: number }
  >;
  reading: Reading;
  /** Where the lamp stands once the camera has stepped back: up and to the left of the middle. */
  lamp: Point;
  cue: Cue;
};

export const arrange = (input: {
  words: readonly Word[];
  name: string;
  role: string;
  company: string;
  source?: string;
  /** Whether a picture stands in for the initials. */
  picture?: boolean;
  aspect: number;
  ruler: Ruler;
  /** How far the phrase reaches out of a plain plate at the top and at the bottom, in ems. An Ü does, and a g. */
  over?: Point;
}): Arranged => {
  const { words, aspect, ruler, over = [0, 0] } = input;
  const lift = PLATE.lift;
  const beats = beatsOf(words.filter((w) => w.key).length);
  const em = (text: string) => ruler(text, 100, TRACKING) / 100;
  const widths = words.map((w) => em(w.text));
  const space = em("n n") - em("nn");
  const [before, after] = [
    AIR + aside(lift) + PLATE.pad,
    AIR + aside(lift) * 0.45 + PLATE.pad,
  ];
  const extras: Extras = {
    before: Math.max(0, before - space),
    after: Math.max(0, after - space),
    pad: PLATE.pad,
    // A bracket or a full stop belongs to the phrase, so it stands a little closer than a word would.
    lead: before - AIR * 0.4,
    trail: after - AIR * 0.4,
  };
  const keyAir = { top: above(lift) * 0.8 + over[0], bottom: 0.03 + over[1] };

  // The wall keeps its area, so the lens and the lamp look the same in every format.
  const tall = aspect < 0.8;
  const shape = aspect > 1.3 ? 6400 / 4200 : tall ? 4200 / 6400 : 1;
  const size: Size = [
    Math.round(Math.sqrt(WALL * shape)),
    Math.round(Math.sqrt(WALL / shape)),
  ];
  // Pixels of the wall across the picture once the camera has come down. The type is sized to get there.
  const across = 1650 * NEAR * Math.sqrt(aspect);
  const middle: Point = [
    size[0] / 2,
    size[1] * (tall ? 0.6 : aspect > 1.3 ? 0.52 : 0.56),
  ];

  /* ---- the name plate: sized for the picture, not for the quote ---- */
  // A tall picture has room for a larger one.
  const u = (across / 2200) * (tall ? 1.45 : aspect > 1.3 ? 1 : 1.12);
  const sizes = {
    main: 78 * u,
    second: 56 * u,
    quiet: 42 * u,
    mark: 130 * u,
    pad: 22 * u,
    gap: 34 * u,
    end: 58 * u,
  };
  const [name, role, company, source] = [
    input.name,
    input.role,
    input.company,
    input.source ?? "",
  ].map((s) => s.trim()) as [string, string, string, string];
  // Without a name the role leads, without a role the company does. The mark then carries the company.
  const head = name || role || company;
  const second = (name ? [role, company] : role ? [company] : []).filter(
    Boolean,
  );
  const marked = Boolean(input.picture) || initialsOf(name, company) !== "";
  const measureWho = (stacked: boolean, k: number) => {
    const rows = (
      head
        ? [
            { text: head, kind: "main" as const },
            ...(stacked
              ? second.map((text) => ({ text, kind: "second" as const }))
              : second.length
                ? [{ text: second.join("  ·  "), kind: "second" as const }]
                : []),
            // Where the sentence comes from: the smallest line, and only if you name it.
            ...(source ? [{ text: source, kind: "quiet" as const }] : []),
          ]
        : []
    ).map((row) => {
      const px = sizes[row.kind] * k;
      return {
        ...row,
        size: px,
        line: px * WHO[row.kind].line,
        tracking: WHO[row.kind].tracking,
        w: ruler(row.text, px, WHO[row.kind].tracking),
      };
    });
    const text = Math.max(0, ...rows.map((r) => r.w));
    const tallRows = rows.reduce((sum, r) => sum + r.line, 0);
    const mark = marked ? sizes.mark * k : 0;
    const pad = sizes.pad * k;
    const h = Math.max(mark, tallRows + pad * 0.4) + 2 * pad;
    // Without a mark the text starts as far in as it ends.
    const lead = marked ? pad + mark + sizes.gap * k : sizes.end * k;
    return {
      rows,
      mark,
      pad,
      h,
      k,
      lead,
      w: lead + text + sizes.end * k,
      top: (h - tallRows) / 2,
    };
  };
  // It may take up to two thirds of the picture. Wider than that, role and company get a line each.
  const widest = across * 0.68;
  let who = measureWho(false, 1);
  let stacked = false;
  if (who.w > widest && second.length > 1) {
    stacked = true;
    who = measureWho(true, 1);
  }
  if (who.w > widest) who = measureWho(stacked, Math.max(0.7, widest / who.w));
  const whoLift = 36 * u;
  const whoGap = 0.3 * sizes.main + above(whoLift) + 22 * u;

  /* ---- every word and every plate at its place, for given breaks and a given type size ---- */
  const build = (starts: readonly number[], type: number) => {
    const px = (ems: number) => ems * type;
    const at = (text: string) => ruler(text, type, TRACKING);
    const gap = at("n n") - at("nn");
    const lines: Arranged["lines"] = [];
    const plates: PlateBox[] = [];
    let y = 0;
    let keyCount = 0;
    const ends = [...starts.slice(1), words.length];
    starts.forEach((from, row) => {
      const own = words.slice(from, ends[row]).flatMap((word, k) =>
        piecesOf(word).map((piece, p) => ({
          ...piece,
          n: from + k,
          // Nothing but the plate comes between a word and its full stop.
          close: p > 0,
        })),
      );
      const hasKey = own.some((w) => w.key);
      if (hasKey) y += px(keyAir.top);
      const pieces: Piece[] = [];
      let x = 0;
      let slack = 0;
      let i = 0;
      while (i < own.length) {
        const key = own[i]?.key ?? false;
        let j = i;
        while (j < own.length && (own[j]?.key ?? false) === key) j++;
        const run = own.slice(i, j);
        if (i > 0) {
          const close = own[i]?.close;
          const more = close
            ? px(key ? extras.lead : extras.trail)
            : px(key ? extras.before : extras.after);
          x += close ? more : gap + more;
          slack += more;
        }
        const text = run.map((w) => w.text).join(" ");
        const piece: Piece = {
          key,
          x,
          w: at(text),
          slack,
          words: run.map((w, k) => {
            const lead = run
              .slice(0, k)
              .map((r) => r.text)
              .join(" ");
            return {
              text: w.text,
              n: w.n,
              x: k ? at(`${lead} `) : 0,
              w: at(w.text),
            };
          }),
        };
        pieces.push(piece);
        if (key) {
          const pad = px(PLATE.pad);
          plates.push({
            line: row,
            x: x - pad,
            y: y + px(PLATE.top - over[0]),
            w: piece.w + 2 * pad,
            h: px(PLATE.height + over[0] + over[1]),
            inset: pad,
            more: [px(over[0]), px(over[1])],
            slack,
            words: piece.words.map((w, k) => ({
              text: w.text,
              x: w.x,
              beat: beats.findIndex(
                (b) => keyCount + k >= b.from && keyCount + k < b.to,
              ),
            })),
            from: keyCount,
            to: keyCount + run.length,
            rests: beats.flatMap((beat, b) => {
              // The last word of this beat that lies on this plate.
              const k = Math.min(beat.to, keyCount + run.length) - 1 - keyCount;
              const w = piece.words[k];
              if (!w || beat.from > keyCount + k) return [];
              return [
                {
                  beat: b,
                  w:
                    k === piece.words.length - 1
                      ? piece.w + 2 * pad
                      : pad + w.x + w.w + gap / 2,
                },
              ];
            }),
          });
          keyCount += run.length;
        }
        x += piece.w;
        i = j;
      }
      lines.push({ y, pieces });
      y += px(LEADING) + (hasKey ? px(keyAir.bottom) : 0);
    });
    // Nobody named: no plate, and the camera has the sentence alone.
    const anyone = who.rows.length > 0;
    const whoBox: Who = {
      x: anyone ? -who.pad * 0.6 : 0,
      y: anyone ? y + whoGap : y,
      w: anyone ? who.w : 0,
      h: anyone ? who.h : 0,
      radius: stacked ? Math.min(who.h / 2, 60 * u) : who.h / 2,
      lift: whoLift,
      mark: { x: who.pad, y: (who.h - who.mark) / 2, size: who.mark },
      lines: [],
    };
    let rowTop = who.top;
    for (const row of who.rows) {
      whoBox.lines.push({
        text: row.text,
        x: who.lead,
        y: rowTop,
        size: row.size,
        line: row.line,
        tracking: row.tracking,
        kind: row.kind,
      });
      rowTop += row.line;
    }
    const rights = lines.map((line) => {
      const last = line.pieces[line.pieces.length - 1];
      return last ? last.x + last.w + (last.key ? px(PLATE.pad) : 0) : 0;
    });
    const box = {
      x0: Math.min(whoBox.x, ...plates.map((p) => p.x), 0),
      x1: Math.max(whoBox.x + whoBox.w, ...rights),
      // The first line starts below the top of its line box.
      y0: px(0.2),
      y1: whoBox.y + whoBox.h,
    };
    const origin: Point = [
      Math.round(middle[0] - (box.x0 + box.x1) / 2),
      Math.round(middle[1] - (box.y0 + box.y1) / 2),
    ];
    const on = ([x, yy]: Point): Point => [origin[0] + x, origin[1] + yy];
    // What the camera has to show: both ends of every line and the name plate. Not their common box, whose
    // corners lie where nothing is.
    const text = lines.flatMap((line, row) => {
      const first = line.pieces[0];
      const left = first?.key ? -px(PLATE.pad) : 0;
      const top = line.y + (row === 0 ? px(0.2) : 0);
      const bottom = line.y + px(LEADING);
      return [
        on([left, top]),
        on([rights[row] ?? 0, top]),
        on([left, bottom]),
        on([rights[row] ?? 0, bottom]),
      ];
    });
    const corners = anyone
      ? [
          ...text,
          on([whoBox.x, whoBox.y]),
          on([whoBox.x + whoBox.w, whoBox.y]),
          on([whoBox.x, whoBox.y + whoBox.h]),
          on([whoBox.x + whoBox.w, whoBox.y + whoBox.h]),
        ]
      : text;
    const heart = on([(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2]);
    return {
      type,
      gap,
      lines,
      plates,
      whoBox,
      origin,
      on,
      text,
      corners,
      heart,
    };
  };

  /* ---- the breaks that put the largest type into the picture ---- */
  const width = (from: number, to: number) =>
    lineWidth(words, widths, space, extras, from, to);
  // A tall picture wants many short lines. There the phrase may run over two or three of them.
  const whole = tall
    ? { cost: 0.3, share: 0.96, lines: 12 }
    : { cost: 0.75, share: 0.86, lines: 9 };
  const most = across * (tall ? 0.17 : aspect > 1.3 ? 0.1 : 0.13);
  /** The type size at which the camera, once it has come down, shows the usual share of the wall. */
  const fit = (starts: readonly number[]) => {
    let type = across * 0.055;
    for (let round = 0; round < 6; round++) {
      const seen = frame(
        size,
        aspect,
        build(starts, type).corners,
        VIEWS.close,
      );
      type = clamp((type * across) / seen.wide, across * 0.03, most);
    }
    return type;
  };
  const plateCount = words.filter((w) => w.key).length;
  let best = { score: -1, starts: [0] as number[], type: 0 };
  // Two words to a line at least, on average: a column of single words is no sentence any more.
  const rows = Math.max(
    1,
    Math.min(whole.lines, Math.floor(words.length / 2.2)),
  );
  for (let count = 1; count <= rows; count++) {
    const starts = breaks(words, width, count, whole.cost);
    const split = starts.some(
      (from) => from > 0 && words[from - 1]?.key && words[from]?.key,
    );
    const alone =
      plateCount > 1 &&
      starts.some(
        (from, row) =>
          words
            .slice(from, starts[row + 1] ?? words.length)
            .filter((w) => w.key).length === 1,
      );
    const type = fit(starts);
    const score = type * (split ? whole.share : 1) * (alone ? 0.75 : 1);
    // Of two that come out nearly the same, the one with fewer lines stays: it is wider and fills more of the picture.
    if (score > best.score * 1.03) best = { score, starts, type };
  }
  const type = best.type;
  const built = build(best.starts, type);
  const { lines, plates, whoBox, origin, on, corners, heart } = built;
  const px = (ems: number) => ems * type;

  const views = Object.fromEntries(
    Object.entries(VIEWS).map(([name, look]) => [
      name,
      {
        // Stepped back, the sentence has the picture to itself while its phrase comes loose. The camera makes room
        // for the name plate as that arrives. Without a phrase the plate is the next thing, and is in view at once.
        ...frame(
          size,
          aspect,
          name === "wide" && plates.length ? built.text : corners,
          look,
        ),
        turn: look.turn,
        tilt: look.tilt,
        roll: look.roll,
      },
    ]),
  ) as Arranged["views"];

  /* ---- the camera reading: close to the line, along it, and down to the next ---- */
  const cue = schedule(words);
  const pitch = px(LEADING);
  // How long every line is while the sentence is still whole.
  const lengths = lines.map((line) => {
    const last = line.pieces[line.pieces.length - 1];
    return last ? last.x - last.slack + last.w : 0;
  });
  const longest = Math.max(1, ...lengths);
  const gaps = lines.length - 1;
  const span = cue.readEnd - cue.read;
  // With many short lines there is little time for the ways back, so the camera travels less far along a line.
  const spare = gaps ? Math.min(RETURN, (span * 0.25) / gaps) : RETURN;
  const pan = PAN * (spare / RETURN);
  const reach = 0.5 - EDGE;
  // As close as the lines allow: what is read has to be in the picture, and the camera may not rush along.
  const near = clamp(
    Math.max(longest / (2 * reach + pan), aspect * pitch * LINES),
    views.close.wide / NEAR,
    views.close.wide / 1.12,
  );
  const left = Math.min(longest / 2, near * reach);
  const all = lengths.reduce((sum, w) => sum + w, 0) || 1;
  // The way back takes as long as it is far. Together the ways back get three tenths of the reading at most.
  const rightOf = (length: number) => Math.max(left, length - near * reach);
  const wanted = lengths
    .slice(0, -1)
    .map((length) =>
      clamp((rightOf(length) - left) / near / SWEEP, 0.07, 0.34),
    );
  const waits = wanted.reduce((sum, w) => sum + w, 0);
  const backs = wanted.map(
    (w) => w * Math.min(1, (span * 0.3) / Math.max(waits, 1e-6)),
  );
  const away = backs.reduce((sum, w) => sum + w, 0);
  // How much of the wall the close view shows above and below the point it looks at. Leaning back, it sees further up.
  const far = near / (2 * Math.sqrt(0.12764 / aspect) * aspect);
  const angle = Math.atan(Math.sqrt(0.12764 / aspect));
  const upward =
    far *
    (Math.cos(READ.tilt * rad) * Math.tan(READ.tilt * rad + angle) -
      Math.sin(READ.tilt * rad));
  const downward =
    far *
    (Math.sin(READ.tilt * rad) -
      Math.cos(READ.tilt * rad) * Math.tan(READ.tilt * rad - angle));
  // The picture stays full of type: the camera goes no higher than the first line needs and no lower than the last.
  const bottom = (lines[lines.length - 1]?.y ?? 0) + pitch;
  const highest = pitch * 0.1 + upward * 0.82;
  const lowest = bottom + pitch * 0.35 - downward;
  // A sentence of few lines fits in whole. Then the camera only creeps down a little while it reads.
  const level = (y: number, k: number) =>
    highest < lowest
      ? clamp(y, highest, lowest)
      : lowest + (highest - lowest) * 0.3 + pitch * 0.24 * (k - 0.5);
  const when: number[] = [];
  let clock = cue.read;
  const reading: Reading = {
    wide: near,
    lines: lines.map((line, row) => {
      const length = lengths[row] ?? 0;
      const takes = ((span - away) * length) / all;
      const right = rightOf(length);
      // The line that is read stands a little above the middle: what comes next is seen below it, near and soft.
      // The camera sinks while it reads, so the way to the next line is short. A line of one word has no time for that.
      const y = line.y + pitch * 0.72;
      const sinks = pitch * SINK * Math.min(1, takes / 0.45);
      const mid = line.y + pitch * 0.56;
      const from = clock;
      clock += takes + (backs[row] ?? 0);
      for (const piece of line.pieces)
        for (const w of piece.words)
          when[w.n] ??=
            from +
            (takes * (piece.x - piece.slack + w.x)) / Math.max(1, length);
      return {
        from,
        to: from + takes,
        aim: [
          on([left, level(y - sinks, (from - cue.read) / span)]),
          on([right, level(y + sinks, (from + takes - cue.read) / span)]),
        ],
        // The lamp goes with the word that is read, half way from the middle of the picture.
        lamp: [on([left * 0.5, mid]), on([(right + length) / 2, mid])],
      };
    }),
    when,
  };

  return {
    size,
    origin,
    type,
    line: pitch,
    space: built.gap,
    lines,
    plates,
    lift: px(lift),
    who: whoBox,
    views,
    reading,
    // Up and to the left of the middle, so the light falls off towards the lower right.
    lamp: [
      heart[0] - views.close.wide * 0.09,
      heart[1] - (views.close.wide / aspect) * 0.1,
    ],
    cue,
  };
};

/* ----------------------------------------------------------------- schedule */

export type Cue = {
  /** The first and the last word are read. */
  read: number;
  readEnd: number;
  /** The camera has stepped back to the whole thing. */
  back: number;
  /** The phrase starts to stand up, one beat every `step` seconds. */
  rise: number;
  step: number;
  risen: number;
  /** The name plate, the last beat. */
  who: number;
  /** The camera has come closer again. */
  close: number;
  end: number;
};

/** When each thing happens, in seconds at speed 1. Depends on the words alone, so the length is known before anything is measured. */
export const schedule = (words: readonly Word[]): Cue => {
  const keys = words.filter((w) => w.key).length;
  const count = beatsOf(keys).length;
  const step = count > 1 ? Math.min(0.11, 1.2 / (count - 1)) : 0;
  const grow = keys ? 0.3 + step * (count - 1) : 0;
  // The camera steps back, the phrase comes loose as it arrives, the name plate is the last beat.
  const after = (keys ? 0.4 + grow + 0.2 : 0.5) + 1;
  // A long quote gets more time. Nothing is shorter than five seconds or longer than six and a half.
  let reading = clamp(words.length * 0.115, 1.5, 3.7);
  reading += Math.max(0, 5 - (0.25 + reading + after));
  reading = Math.max(1.5, Math.min(reading, 6.5 - 0.25 - after));
  const readEnd = 0.25 + reading;
  const rise = readEnd + 0.4;
  const who = keys ? rise + grow + 0.2 : readEnd + 0.5;
  return {
    read: 0.25,
    readEnd,
    back: readEnd + 0.5,
    rise,
    step,
    risen: rise + grow,
    who,
    close: who + 0.35,
    // One second after the last beat, and the scene is over.
    end: who + 1,
  };
};

/** Length of the scene in seconds: between five and six and a half at speed 1. Use it for `durationInFrames`. */
export const customerQuoteSeconds = ({
  quote = sampleQuote.quote,
  highlight = sampleQuote.highlight,
  delay = 0,
  speed = 1,
}: {
  quote?: string;
  highlight?: string;
  /** Frames at 30 fps. */
  delay?: number;
  speed?: number;
} = {}) =>
  delay / 30 + schedule(wordsOf(quote, highlight)).end / Math.max(0.05, speed);
