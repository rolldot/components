/** Where everything on the house stands, and how the eye moves in front of it. */

export type Pen = CanvasRenderingContext2D;
export type V3 = [number, number, number];
export type Cells = (number | undefined)[][];
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Type {
  family: string;
  /** Type size against the normal one, from `scale`. */
  scale: number;
}

export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The same number for the same two inputs, on every machine. */
export const hash = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export const sheet = (w: number, h: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("This browser has no canvas to draw on.");
  return pen;
};
export const setType = (
  pen: CanvasRenderingContext2D,
  family: string,
  weight: number,
  size: number,
  tight: number,
) => {
  pen.font = `${weight} ${size}px ${family}`;
  pen.letterSpacing = `${(tight * size).toFixed(3)}px`;
  pen.fontKerning = "normal";
};

export const NUMBER = { weight: 700, tight: -0.035 };
export const NAME = { weight: 600, tight: -0.025 };
export const TITLE = { weight: 700, tight: -0.02 };

const AXIS = "Months since signup";

/** How wide and tall the cat is at its normal size, sitting, without the tail. */
export const CAT = { wide: 45, high: 88 };

export interface Sign {
  lines: string[];
  size: number;
  wide: number;
  x: number;
  y: number;
}
export interface Plan {
  /** The frame in units that always cover the same area. */
  vw: number;
  vh: number;
  rows: number;
  cols: number;
  /** Left and right end of the house, its roof, the first floor and where the floors end. */
  x0: number;
  x1: number;
  roof: number;
  top: number;
  foot: number;
  /** Room for a front door below the floors. */
  ground: boolean;
  cellW: number;
  cellH: number;
  /** The window inside its cell. */
  open: Box;
  gx: number;
  /** Names stand above their row instead of beside it. */
  above: boolean;
  names: { text: string; size: number }[];
  number: number;
  /** The middle of the numbers, as a share of the window height. */
  level: number;
  month: number;
  /** One line, or two where the sky has room for them. `y` is the foot of the last one. */
  title: Sign;
  /** What M0 to M5 count, as a second, smaller sign. Left out if the title needs the whole roof. */
  axis?: Sign;
  chimney: number;
}

const shorten = (
  pen: CanvasRenderingContext2D,
  text: string,
  room: number,
): string => {
  if (pen.measureText(text).width <= room) return text;
  let short = text;
  while (short && pen.measureText(`${short.trimEnd()}…`).width > room)
    short = Array.from(short).slice(0, -1).join("");
  return `${short.trimEnd()}…`;
};

export function makePlan(
  width: number,
  height: number,
  cells: Cells,
  labels: string[],
  title: string,
  type: Type,
): Plan {
  const unit = Math.sqrt(width * height) / 1440;
  const [vw, vh] = [width / unit, height / unit];
  const aspect = vw / vh;
  const pen = sheet(1, 1);
  const rows = cells.length;
  // Without a single number the house still has its six months, all of them shut.
  const cols = Math.max(0, ...cells.map((row) => row.length)) || 6;
  const upright = clamp((1.6 - aspect) / 1.04);
  const side = mix(64, 24, upright);
  const plinth = 24;
  let roof = mix(124, 214, upright ** 1.5);
  const head = 76;
  const full = vw - 2 * side;

  setType(pen, type.family, NUMBER.weight, 100, NUMBER.tight);
  const widest =
    Math.max(
      ...cells.flat().map((v) => pen.measureText(`${v ?? 0}%`).width),
      pen.measureText("58%").width,
    ) / 100;
  setType(pen, type.family, NAME.weight, 100, NAME.tight);
  const longest = Math.max(
    0.1,
    ...labels.map((name) => pen.measureText(name).width / 100),
  );

  const room = vh - roof - head - plinth;
  const attempt = (above: boolean) => {
    const wish = 47 * type.scale;
    // The column grows with the longest name up to a limit. Then the letters get smaller, and only then a name is cut.
    const limit = above ? full * 0.8 : full * 0.24;
    const size = clamp(limit / longest, wish * 0.68, wish);
    const column = above ? 30 : 50 + Math.min(limit, longest * size) + 30;
    const end = 30;
    const band = above ? size * 1.16 : 0;
    const most = rows > 3 ? 3.4 : 2.3;
    let cellH = Math.min(room / rows, vh * 0.42);
    const cellW = Math.min((full - column - end) / cols, cellH * most);
    // One or two floors in an upright frame get tall windows.
    const tall = rows < 3 ? mix(1.16, 1.9, upright) : 1.16;
    cellH = Math.min(cellH, cellW * tall + 30 + band);
    const gapX = clamp(cellW * 0.13, 15, 44);
    const gapY = clamp((cellH - band) * 0.25, 33, 50);
    const open = {
      x: gapX / 2,
      y: band + gapY * 0.16,
      w: cellW - gapX,
      h: cellH - gapY - band,
    };
    const number =
      Math.min(open.h * 0.74, (open.w * 0.86 - 6) / widest) *
      Math.min(1, type.scale);
    return { above, size, column, end, limit, cellW, cellH, open, number };
  };
  const [beside, over] = [attempt(false), attempt(true)];
  const pick = over.number > beside.number * 1.04 ? over : beside;
  const { above, column, cellW, cellH, open, number } = pick;

  // What the floors leave over becomes a ground floor with a front door, and the rest more sky.
  const spare = room - rows * cellH;
  const cellar =
    spare > 150 ? Math.min(spare, vh * mix(0.3, 0.36, upright)) : 0;
  const ground = cellar > 0;
  roof += spare - cellar;
  const wide = Math.min(full, column + cols * cellW + pick.end);
  const x0 = (vw - wide) / 2;
  const top = roof + head;

  setType(pen, type.family, NAME.weight, pick.size, NAME.tight);
  const names = labels.map((name) => ({
    text: shorten(pen, name, pick.limit),
    size: pick.size,
  }));
  // The sign on the roof never outgrows the numbers.
  const left = x0 + (above ? pick.column : 50);
  const signRoom = x0 + wide - 300 - left;
  let size = Math.min(54 * type.scale, number * 0.82);
  setType(pen, type.family, TITLE.weight, size, TITLE.tight);
  let lines = [title];
  const words = title.split(" ");
  const widthOf = (text: string) => pen.measureText(text).width;
  if (
    widthOf(title) > signRoom * 1.2 &&
    words.length > 1 &&
    roof - 31 - size * 2.05 > 18
  ) {
    // Two lines of about the same length
    const halves = words
      .slice(1)
      .map((_, k) => [
        words.slice(0, k + 1).join(" "),
        words.slice(k + 1).join(" "),
      ]);
    const longer = (pair: string[]) => Math.max(...pair.map(widthOf));
    lines = halves.reduce((best, pair) =>
      longer(pair) < longer(best) ? pair : best,
    );
  }
  const long = Math.max(...lines.map(widthOf));
  if (long > signRoom) {
    size = Math.max(size * 0.62, (size * signRoom) / long);
    setType(pen, type.family, TITLE.weight, size, TITLE.tight);
  }
  lines = lines.map((line) => shorten(pen, line, signRoom)).filter(Boolean);
  const sign: Sign = {
    lines,
    size,
    wide: Math.max(0, ...lines.map(widthOf)),
    x: left,
    y: roof - 31,
  };
  const small = size * 0.6;
  setType(pen, type.family, NAME.weight, small, NAME.tight);
  const axis: Sign = {
    lines: [AXIS],
    size: small,
    wide: widthOf(AXIS),
    x: sign.wide ? left + sign.wide + size * 0.95 : left,
    y: sign.y,
  };

  return {
    vw,
    vh,
    rows,
    cols,
    x0,
    x1: x0 + wide,
    roof,
    top,
    foot: top + rows * cellH,
    ground,
    cellW,
    cellH,
    open,
    gx: x0 + column,
    above,
    names,
    // In a tall frame the numbers keep a little more distance from the edge of the blind.
    number: number * mix(1, 0.94, clamp((upright - 0.8) / 0.2)),
    // An upright window keeps its lower half free.
    level: open.h > open.w * 0.82 ? 0.41 : 0.485,
    month: Math.min(39 * type.scale, number * 0.7, cellW * 0.3),
    title: sign,
    axis: axis.x + axis.wide <= x0 + wide - 278 ? axis : undefined,
    chimney: x0 + wide - 236,
  };
}

export const windowAt = (p: Plan, row: number, col: number): Box => ({
  x: p.gx + col * p.cellW + p.open.x,
  y: p.top + row * p.cellH + p.open.y,
  w: p.open.w,
  h: p.open.h,
});

/** The newest month of a row that has a number. */
export const newestOf = (row: Cells[number] = []) => {
  let col = row.length - 1;
  while (col > 0 && row[col] === undefined) col--;
  return Math.max(0, col);
};

/** How far the glass lies behind the wall, and how far a sill stands out. */
export const DEPTH = 34;
export const SILL = 30;
/** Distance of the eye when the whole house is in the frame. */
const AWAY = 1900;

export interface View {
  /** Middle of the frame on the wall, and how close. */
  x: number;
  y: number;
  k: number;
  /** Where the eye stands. */
  ex: number;
  ey: number;
}
/** Size of things at a depth behind the wall, 1 on the wall with the whole house in the frame. */
export const sizeAt = (view: View, z: number) => AWAY / (AWAY / view.k + z);
export const project =
  (p: Plan, view: View) =>
  (x: number, y: number, z = 0): [number, number] => {
    const q = sizeAt(view, z);
    return [
      p.vw / 2 + (view.ex - view.x) * view.k + (x - view.ex) * q,
      p.vh / 2 + (view.ey - view.y) * view.k + (y - view.ey) * q,
    ];
  };

const smoother = (t: number) => {
  const x = clamp(t);
  return x * x * x * (10 + x * (-15 + 6 * x));
};

/** The whole house, seen from the height of its roof. */
export const restView = (p: Plan): View => ({
  x: p.vw / 2,
  y: p.vh / 2,
  k: 1,
  ex: p.vw / 2,
  ey: p.top - 46,
});
/** The point on a blind that ends up in the middle of what you see of it once the whole house is in the frame. */
export const spotOn = (p: Plan, o: Box): [number, number] => {
  const { ex, ey } = restView(p);
  const q = AWAY / (AWAY + DEPTH);
  const seen = (from: number, to: number, eye: number, share: number) => {
    const [a, b] = [eye + (from - eye) * q, eye + (to - eye) * q];
    const at = mix(Math.max(from, a), Math.min(to, b), share);
    return eye + (at - eye) / q;
  };
  return [seen(o.x, o.x + o.w, ex, 0.5), seen(o.y, o.y + o.h, ey, p.level)];
};

/** How close the camera starts. */
export const nearOf = (p: Plan) =>
  clamp(Math.min(p.vw / (3.6 * p.cellW), p.vh / (1.75 * p.cellH)), 1.22, 2.5);

/**
 * Close to the first window, along the top floor with the light (`ride`, 0 to 1), then back until the whole house is
 * in the frame (`back`, 0 to 1). If only the newest month lights up, it starts at that one.
 */
export function viewAt(
  p: Plan,
  cells: Cells,
  ride: number,
  back: number,
  latestOnly = false,
): View {
  const near = nearOf(p);
  const half = p.vw / 2 / near;
  const first = windowAt(p, 0, 0);
  const last = windowAt(p, 0, newestOf(cells[0]));
  const left = Math.max(first.x + first.w / 2, p.x0 - 10 + half);
  const to = Math.max(left, Math.min(last.x + last.w / 2, p.x1 + 26 - half));
  const from = latestOnly ? to : left;
  // Close up, the sign stays out of the frame instead of being cut in half.
  const middle = first.y + first.h / 2;
  const below = p.title.y + p.title.size * 0.34 + p.vh / 2 / near;
  const start = clamp(
    below,
    middle + p.cellH * 0.12,
    middle + (0.3 * p.vh) / near,
  );
  const run = smoother(ride);
  const k = back >= 1 ? 1 : near ** (1 - smoother(back));
  const gone = (1 / k - 1 / near) / (1 - 1 / near);
  const x = mix(mix(from, to, run), p.vw / 2, gone);
  const y = mix(start, p.vh / 2, gone);
  return {
    x,
    y,
    k,
    ex: x,
    ey: mix(y - p.cellH * 0.7, p.top - 46, gone),
  };
}

/** Where the name of a row stands: its left end on the line it is written on. */
export const nameAt = (p: Plan, row: number): [number, number] => {
  const { size } = p.names[row];
  const o = windowAt(p, row, 0);
  return p.above
    ? [o.x + 1, o.y - size * 0.34]
    : [p.x0 + 50, o.y + o.h * 0.5 + size * 0.35];
};

/** How far back the camera has to be before the whole name of a row is in the frame, 0 to 1. */
export function nameShows(p: Plan, cells: Cells, row: number) {
  const [x, y] = nameAt(p, row);
  const { size } = p.names[row];
  const shows = (back: number) => {
    const at = project(p, viewAt(p, cells, 1, back));
    const [left, top] = at(x - size * 0.12, y - size, -5);
    const [, foot] = at(x, y + size * 0.34, -5);
    return left >= 0 && top >= 0 && foot <= p.vh;
  };
  let step = 100;
  while (step > 0 && shows((step - 1) / 100)) step--;
  return step / 100;
}

/**
 * Where the camera is on its way: along the top floor with its lamps, a short rest, then back. It leaves early enough
 * that no other row lights up before its name is in the frame.
 */
export function tripAt(
  frame: number,
  rows: { start: number; length: number; end: number }[],
  shows: number[],
  pace: number,
) {
  const [first, ...others] = rows;
  const time = pace * 0.4;
  const leave = Math.min(
    first.end + pace * (2 / 15),
    ...others.map((row, r) => row.start - shows[r + 1] * time),
  );
  return {
    ride: (frame - first.start) / Math.max(1, (first.length * 4) / 3),
    back: (frame - leave) / time,
    /** From this frame on the camera does not move any more. */
    still: leave + time,
  };
}
