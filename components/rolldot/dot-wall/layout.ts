import { SCENE_FPS } from "@/lib/rolldot/frame-rate";

/** Where everything stands and when it happens. No React in here, only numbers. */

/** Width of a text in pixels. `tracking` is the letter spacing in em. */
export type Ruler = (
  text: string,
  px: number,
  tracking: number,
  bold?: boolean,
) => number;

/** What is known about a logo file: how large it is without empty margins, and where its symbol ends. */
export type LogoSize = {
  /** The whole file. */
  file: readonly [width: number, height: number];
  /** The part that is drawn, in pixels of the file. */
  ink: { x: number; y: number; w: number; h: number };
  /** Width of the symbol, from the left edge of `ink`. */
  symbol: number;
};

type Box = { x: number; y: number; w: number; h: number };
type Text = {
  text: string;
  x: number;
  /** The baseline. */
  y: number;
  size: number;
  tracking: number;
  w: number;
};

/** Distance of the dots. */
export const PITCH = 16;
export const NAME_TRACKING = -0.043;
/** Height of a capital, in em. The same for most typefaces. */
const CAP = 0.7;

export const cue = {
  ignite: 0.32,
  fuse: 1.46,
  wave: 1.84,
  rest: 5.1,
  end: 7,
};

export const dotWallSeconds = ({
  delay = 0,
  speed = 1,
}: {
  delay?: number;
  speed?: number;
} = {}) => delay / SCENE_FPS + cue.end / speed;

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const snap = (x: number) => Math.round(x / PITCH) * PITCH;

/** One line if it fits, otherwise two of about the same length. What is still too long gets smaller. */
const setText = (
  text: string,
  size: number,
  tracking: number,
  most: number,
  ruler: Ruler,
) => {
  const width = (s: string) => ruler(s, size, tracking);
  const words = text.trim().split(/\s+/);
  let rows = [words.join(" ")];
  if (width(rows[0] ?? "") > most && words.length > 1) {
    const cuts = words
      .slice(1)
      .map((_, i) => [
        words.slice(0, i + 1).join(" "),
        words.slice(i + 1).join(" "),
      ]);
    const longest = (pair: string[]) => Math.max(...pair.map(width));
    rows = cuts.reduce((a, b) => (longest(b) < longest(a) ? b : a));
  }
  const k = Math.min(1, most / Math.max(1, ...rows.map(width)));
  return rows.map((row) => ({
    text: row,
    size: size * k,
    tracking,
    w: width(row) * k,
  }));
};

export const arrange = (input: {
  logo: LogoSize;
  name?: string;
  line?: string;
  address?: string;
  ruler: Ruler;
  aspect: number;
}) => {
  const { logo, name, line, address, ruler, aspect } = input;
  const upright = aspect < 0.8;
  const broad = aspect > 1.2;
  /** As wide as the logo and the text may get. */
  const most = broad ? 1120 : upright ? 900 : 1000;

  // 1. Logo and name.
  const { ink } = logo;
  const shape = ink.w / ink.h;
  let scale: number;
  let nameText: Text | null = null;
  if (name) {
    let h = 184;
    const gap = 0.23;
    const nameSize = 1.23;
    const w =
      h * shape + h * gap + ruler(name, h * nameSize, NAME_TRACKING, true);
    h *= Math.min(1, most / w);
    scale = h / ink.h;
    const size = h * nameSize;
    nameText = {
      text: name,
      x: h * (shape + gap),
      y: h / 2 + (size * CAP) / 2,
      size,
      tracking: NAME_TRACKING,
      w: ruler(name, size, NAME_TRACKING, true),
    };
  } else {
    // A square or upright logo has to carry the picture on its own.
    const tall = shape > 1.6 ? 200 : 290;
    scale = Math.min(most / ink.w, tall / ink.h);
  }
  const [logoW, logoH] = [ink.w * scale, ink.h * scale];
  const headW = nameText ? nameText.x + nameText.w : logoW;

  // 2. Sentence and address below, outside the clear space around the logo.
  const rows = line
    ? setText(line, 82, -0.04, broad ? most * 1.04 : most, ruler)
    : [];
  const small = address ? setText(address, 62, -0.02, most, ruler) : [];
  const texts: Text[] = [];
  let y = logoH + Math.max(90, Math.min(112, logoH * 0.49));
  rows.forEach((row, i) => {
    y += i ? row.size * 1.12 : row.size * CAP;
    texts.push({ ...row, x: -3, y });
  });
  small.forEach((row, i) => {
    y += texts.length ? (i ? row.size * 1.15 : 106) : row.size * CAP;
    texts.push({ ...row, x: -1, y });
  });
  const contentW = Math.max(headW, ...texts.map((t) => t.w));
  const contentH = texts.length ? y : logoH;

  // 3. The last picture, and a wall that is larger than what the camera sees of it.
  const wide = Math.max(
    broad ? clamp(contentW * 1.64, 1480, 1840) : upright ? 1190 : 1400,
    // In a very low picture the height decides.
    contentH * 1.45 * aspect,
  );
  const high = wide / aspect;
  // In close-up the camera looks far across the wall to the upper left, so there is more of it there.
  const [extraX, extraY] = broad
    ? [560, 480]
    : upright
      ? [880, 800]
      : [736, 560];
  const size: [number, number] = [
    snap(wide * (broad ? 1.67 : 1.8)) + extraX,
    snap(high * (broad ? 1.89 : 1.62)) + extraY,
  ];
  // On the grid of the dots, so that every logo starts equally clean.
  const x0 = snap((size[0] + extraX - contentW) / 2);
  const y0 = snap((size[1] + extraY - contentH) / 2);
  const move = <T extends { x: number; y: number }>(b: T): T => ({
    ...b,
    x: b.x + x0,
    y: b.y + y0,
  });

  const symbolW = name ? logoW : logo.symbol * scale;
  const symbol: Box = move({ x: 0, y: 0, w: symbolW, h: logoH });
  const center: [number, number] = [
    symbol.x + symbol.w / 2,
    symbol.y + symbol.h / 2,
  ];
  const content: Box = { x: x0, y: y0, w: contentW, h: contentH };

  // 4. How far the light runs: it comes to rest between the text and the edge of the last picture.
  const edge = content.x + content.w / 2 + wide / 2 - center[0];
  const rest = Math.max(edge - wide * 0.11, wide * 0.5);
  const corners = [
    { x: x0 + headW, y: y0, late: 0 },
    ...texts.map((t, i) => {
      const at = move(t);
      return { x: at.x + t.w, y: at.y, late: i < rows.length ? 95 : 190 };
    }),
  ];
  /** The front has to come this far until the last letter is closed. */
  const reach = Math.max(
    ...corners.map(
      (c) => Math.hypot(c.x - center[0], c.y - center[1]) + c.late,
    ),
  );

  return {
    size,
    wide,
    logo: move({
      x: -ink.x * scale,
      y: -ink.y * scale,
      w: logo.file[0] * scale,
      h: logo.file[1] * scale,
    }),
    name: nameText && move(nameText),
    lines: texts.slice(0, rows.length).map(move),
    address: texts.slice(rows.length).map(move),
    symbol,
    center,
    content,
    headBottom: y0 + logoH,
    rest,
    reach,
    /** How the camera frames the symbol on its way out. */
    close: Math.max(
      clamp(Math.max(symbol.w, symbol.h) / 170, 0.6),
      symbol.w / 330,
      symbol.h / 250,
    ),
    upright,
  };
};
export type Layout = ReturnType<typeof arrange>;
