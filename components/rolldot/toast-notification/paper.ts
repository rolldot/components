import { graphemes } from "./check";
import type { Size } from "./plan";
import { pen } from "./print";
import { wrap } from "./words";

/** What a card says once every gap is filled. */
export type Message = {
  app: string;
  title: string;
  line: string;
  time: string;
  logo: HTMLImageElement | null;
};
export type Fonts = {
  /** The title in the weight the reader picked. */
  title: (size: number) => string;
  strong: (size: number) => string;
  plain: (size: number) => string;
  mono: (size: number) => string;
};
export type Paper = { paper: string; ink: string };
/** Prints a page, `u` pixels to one unit of the card. */
export type Draw = (c: CanvasRenderingContext2D, u: number) => void;

/** From the edge of the card to the text. */
const EDGE = 0.15;
/** Height of a capital letter as a share of the type size. */
const CAP = 0.71;
/** Large letters stand closer together than small ones. */
const tight = (size: number) => -0.012 - 0.026 * Math.min(1, size / 0.36);
/** A gap between two words in a typeface where every sign is as wide as the next. */
const GAP = -0.3;

type Font = (size: number) => string;
const ruler = (font: Font, spacing: number, gap = 0) => {
  const c = pen();
  c.font = font(1000);
  c.letterSpacing = `${spacing * 1000}px`;
  c.wordSpacing = `${gap * 1000}px`;
  // The same lines are tried in many sizes.
  const known = new Map<string, number>();
  return (text: string) => {
    let wide = known.get(text);
    if (wide === undefined) {
      wide = c.measureText(text).width / 1000;
      known.set(text, wide);
    }
    return wide;
  };
};
const short = (text: string) => {
  const signs = graphemes(text, 70);
  return JSON.stringify(
    signs.length > 70 ? `${signs.slice(0, 67).join("")}...` : text,
  );
};
const tooLong = (what: string, text: string, room: string) =>
  new Error(`the ${what} ${short(text)} is too long for its card. ${room}`);

const type = (
  c: CanvasRenderingContext2D,
  font: Font,
  size: number,
  spacing: number,
  gap = 0,
) => {
  c.font = font(size);
  c.letterSpacing = `${spacing * size}px`;
  c.wordSpacing = `${gap * size}px`;
  c.fontKerning = "normal";
  c.textBaseline = "alphabetic";
};

/** A logo in a square, as large as it fits. */
const stamp = (
  c: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  side: number,
) => {
  const [w, h] = [img.naturalWidth || 1, img.naturalHeight || 1];
  const k = side / Math.max(w, h);
  c.drawImage(img, x, y + (side - h * k) / 2, w * k, h * k);
  return w * k;
};

/** Name and time, one at each end. Returns how large the name may be. */
const head = (
  m: Message,
  width: number,
  fonts: Fonts,
  most: number,
  least: number,
) => {
  const [name, clock] = [
    ruler(fonts.strong, -0.013),
    ruler(fonts.mono, 0, GAP),
  ];
  for (let s = most; s >= least - 1e-6; s -= 0.004) {
    const used =
      (m.logo ? s * 1.36 : 0) +
      name(m.app) * s +
      (m.time ? clock(m.time) * s * 0.83 + s * 0.8 : 0);
    if (used <= width) return s;
  }
  if (name(m.app) > clock(m.time))
    throw tooLong("name", m.app, "Keep it to about 20 characters.");
  throw tooLong(
    "time",
    m.time,
    'Write something short, like "9:41" or "2h ago".',
  );
};

type Block = { size: number; lines: string[]; small: number; under: string[] };
/** The largest title that leaves room for the line below it. */
const block = (
  m: { title: string; line: string },
  width: number,
  room: number,
  most: readonly number[],
  title: Font,
  plain: Font,
): (Block & { high: number }) | null => {
  if (!m.title) return null;
  const [loose, slim] = [ruler(title, 0), ruler(plain, 0)];
  for (let size = most[0] ?? 0.4; size >= 0.165; size -= 0.005) {
    const lines = wrap(
      m.title,
      width / size,
      (l) => loose(l) + l.length * tight(size),
      most.length,
    );
    if (!lines || size > (most[lines.length - 1] ?? 0) + 1e-6) continue;
    for (const small of [0.138, 0.126, 0.114, 0.104]) {
      const under = wrap(m.line, width / small, slim, 2);
      if (!under) continue;
      const high =
        size * (CAP + (lines.length - 1) * 0.94) +
        (under.length
          ? size * 0.3 + 0.025 + small * (CAP + (under.length - 1) * 1.34)
          : 0);
      if (high <= room) return { size, lines, small, under, high };
      // A smaller second line only helps where it wraps.
      if (under.length < 2) break;
    }
  }
  return null;
};

const print = (
  c: CanvasRenderingContext2D,
  u: number,
  b: Block,
  y: number,
  title: Font,
  plain: Font,
) => {
  type(c, title, b.size * u, tight(b.size));
  let base = y + b.size * CAP;
  // A round or straight first letter stands a little off its edge, the more the larger it is.
  const x = (EDGE - b.size * 0.045) * u;
  b.lines.forEach((l, k) => {
    c.fillText(l, x, (base + k * b.size * 0.94) * u);
  });
  base += (b.lines.length - 1) * b.size * 0.94;
  if (!b.under.length) return;
  type(c, plain, b.small * u, 0);
  base += b.size * 0.3 + 0.025 + b.small * CAP;
  b.under.forEach((l, k) => {
    c.fillText(l, EDGE * u, (base + k * b.small * 1.34) * u);
  });
};

/** One title in every length: how large it may be with one, two and three lines. */
const SIZES = {
  wide: [0.46, 0.36],
  square: [0.46, 0.38, 0.27],
  tall: [0.42, 0.38, 0.3],
} as const;

const TITLE_ROOM = "Up to about 40 characters read well.";

/** The card everybody looks at. What stands where is the same on every paper. */
export const frontPage = (
  m: Message,
  size: Size,
  fonts: Fonts,
): ((paper: Paper) => Draw) => {
  const width = size.card.w - 2 * EDGE;
  const name = head(m, width, fonts, 0.152, 0.1);
  const [top, bottom] = [0.37, size.up - 0.1];
  const b = block(
    m,
    width,
    bottom - top,
    SIZES[size.shape],
    fonts.title,
    fonts.plain,
  );
  if (!b) {
    const bare = block(
      { ...m, line: "" },
      width,
      bottom - top,
      SIZES[size.shape],
      fonts.title,
      fonts.plain,
    );
    throw bare
      ? tooLong("line", m.line, "Keep it to about 60 characters.")
      : tooLong("title", m.title, TITLE_ROOM);
  }
  const y = top + (bottom - top - b.high) * 0.62;
  return ({ paper, ink }) =>
    (c, u) => {
      c.fillStyle = paper;
      c.fillRect(0, 0, c.canvas.width, c.canvas.height);
      c.fillStyle = ink;
      const base = 0.267;
      let x = EDGE;
      if (m.logo)
        x +=
          stamp(
            c,
            m.logo,
            x * u,
            (base - name * 0.355 - name * 0.52) * u,
            name * 1.04 * u,
          ) /
            u +
          name * 0.32;
      type(c, fonts.strong, name * u, -0.013);
      c.fillText(m.app, x * u, base * u);
      type(c, fonts.mono, name * 0.83 * u, 0, GAP);
      c.textAlign = "right";
      c.fillText(m.time, (size.card.w - EDGE) * u, base * u);
      c.textAlign = "left";
      print(c, u, b, y, fonts.title, fonts.plain);
    };
};

/**
 * The cards behind it. Only a strip of each is seen once they all stand, so everything that counts is on that strip.
 * Where a title does not fit there, all of them carry it large below instead and the strip keeps name and time.
 */
export const backPages = (
  messages: readonly Message[],
  size: Size,
  fonts: Fonts,
  papers: readonly Paper[],
): Draw[] => {
  const width = size.card.w - 2 * EDGE;
  const [name, title, clock] = [
    ruler(fonts.strong, -0.013),
    ruler(fonts.plain, -0.013),
    ruler(fonts.mono, 0, GAP),
  ];
  const strip = (m: Message, s: number) =>
    (m.logo ? s * 1.36 : 0) +
    (name(m.app) + 0.5 + title(m.title)) * s +
    (m.time ? (clock(m.time) * 0.83 + 0.9) * s : 0);
  let s = 0.138;
  while (s > 0.108 && messages.some((m) => strip(m, s) > width)) s -= 0.004;
  const inline = messages.every((m) => strip(m, s) <= width);
  const [top, bottom] = [0.4, size.up - 0.12];
  const most = SIZES[size.shape].map((v) => v * 0.8);
  return messages.map((m, k) => {
    const { paper, ink } = papers[k % papers.length] as Paper;
    const own = inline ? s : head(m, width, fonts, 0.138, 0.1);
    const text = inline ? m.line : m.title;
    const font = inline ? fonts.plain : fonts.title;
    const b = text
      ? (block(
          { title: text, line: inline ? "" : m.line },
          width,
          bottom - top,
          most,
          font,
          fonts.plain,
        ) ??
        block(
          { title: text, line: "" },
          width,
          bottom - top,
          most,
          font,
          fonts.plain,
        ))
      : null;
    if (text && !b)
      throw inline
        ? tooLong("line", text, "Keep it to about 60 characters.")
        : tooLong("title", text, TITLE_ROOM);
    return (c, u) => {
      c.fillStyle = paper;
      c.fillRect(0, 0, c.canvas.width, c.canvas.height);
      c.fillStyle = ink;
      const base = 0.184;
      let x = EDGE;
      if (m.logo)
        x +=
          stamp(
            c,
            m.logo,
            x * u,
            (base - own * 0.355 - own * 0.52) * u,
            own * 1.04 * u,
          ) /
            u +
          own * 0.32;
      type(c, fonts.strong, own * u, -0.013);
      c.fillText(m.app, x * u, base * u);
      if (inline) {
        x += (name(m.app) + 0.5) * own;
        type(c, fonts.plain, own * u, -0.013);
        c.globalAlpha = 0.76;
        c.fillText(m.title, x * u, base * u);
        c.globalAlpha = 1;
      }
      type(c, fonts.mono, own * 0.83 * u, 0, GAP);
      c.textAlign = "right";
      c.fillText(m.time, (size.card.w - EDGE) * u, base * u);
      c.textAlign = "left";
      if (b) print(c, u, b, top, font, fonts.plain);
    };
  });
};
