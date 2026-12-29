import { ACROSS, type FilmFrame, GATE, PITCH } from "./plan";

/** What the pictures are set in and with. */
export type Look = {
  stops: readonly { date: string; text: string; picture?: HTMLImageElement }[];
  stock: string;
  sans: string;
  mono: string;
  weight: number;
  /** The accent as red, green and blue from 0 to 255. */
  accent: readonly number[];
  /** The strip runs down the picture, so its pictures are turned. */
  upright: boolean;
};

/** Film before anything has happened to it: along the edge, and where a picture will be. */
export const CLEAR = "#D3D1CD";
export const WAITING = "#BDBCB8";
const DARK = "#1B1A19";

const css = (c: readonly number[]) =>
  `rgb(${c.map((v) => Math.round(v)).join(",")})`;
const towards = (a: readonly number[], b: number, k: number) =>
  a.map((v) => v + (b - v) * k);
const bright = (c: readonly number[]) => {
  const [r, g, b] = c.map((v) =>
    v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
};

type Type = { size: number; family: string; weight: number; track: number };
const using = (c: CanvasRenderingContext2D, t: Type) => {
  c.font = `${t.weight} ${t.size}px ${t.family}`;
  c.letterSpacing = `${t.track * t.size}px`;
};
const wide = (c: CanvasRenderingContext2D, t: Type, text: string) => {
  using(c, t);
  return c.measureText(text).width - t.track * t.size;
};

/** Breaks a text into lines of at most `most`. */
const lines = (
  c: CanvasRenderingContext2D,
  t: Type,
  text: string,
  most: number,
) => {
  const out: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = out[out.length - 1];
    if (last !== undefined && wide(c, t, `${last} ${word}`) <= most)
      out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out;
};

/** The largest size at which a text fits its room: at most three lines, no word cut. */
const fitted = (
  c: CanvasRenderingContext2D,
  t: Type,
  text: string,
  most: number,
  high: number,
  lead: number,
) => {
  const least = t.size * 0.42;
  for (let size = t.size; size > least; size *= 0.97) {
    const now = { ...t, size };
    const set = lines(c, now, text, most);
    if (
      set.length <= 3 &&
      set.length * size * lead <= high &&
      set.every((l) => wide(c, now, l) <= most)
    )
      return { t: now, set };
  }
  // Too long even for the smallest size: it ends in dots.
  const now = { ...t, size: least };
  const all = lines(c, now, text, most);
  const cut = (l: string, dots: boolean) => {
    if (!dots && wide(c, now, l) <= most) return l;
    let part = l;
    while (part.length > 1 && wide(c, now, `${part}…`) > most)
      part = part.slice(0, -1);
    return `${part.trimEnd()}…`;
  };
  return {
    t: now,
    set: all.slice(0, 3).map((l, i) => cut(l, i === 2 && all.length > 3)),
  };
};

/** Paints one picture of the film as what it lets through, `px` pixels to a centimeter. */
export const paintFrame = (
  canvas: HTMLCanvasElement,
  frame: FilmFrame,
  look: Look,
  px: number,
) => {
  const [w, h] = [Math.round(PITCH * px), Math.round(ACROSS * px)];
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d");
  if (!c)
    throw new Error(
      "Film Strip could not get a canvas to draw its pictures on.",
    );
  c.setTransform(w / PITCH, 0, 0, h / ACROSS, 0, 0);
  c.imageSmoothingQuality = "high";
  c.textBaseline = "alphabetic";
  const { kind } = frame;
  const now = kind === "now";
  const light = bright(look.accent) > 0.22;
  const paper = towards(look.accent, 255, 0.52);
  c.fillStyle = now ? css(paper) : CLEAR;
  c.fillRect(0, 0, PITCH, ACROSS);

  /* what the maker prints along the edge */
  c.fillStyle = now
    ? css(towards(look.accent, 0, light ? 0.72 : 0.35))
    : "#383633";
  const edge = (size: number, weight: number, track: number): Type => ({
    size,
    family: look.mono,
    weight,
    track,
  });
  const small = edge(0.125, 700, 0);
  using(c, small);
  c.fillText(`${frame.number}`, 0.1, 0.153);
  const stock = look.stock.trim();
  if (stock) {
    const t = edge(0.1, 600, 0.08);
    const size = Math.min(
      t.size,
      (t.size * 1.24) / Math.max(0.01, wide(c, t, stock)),
    );
    using(c, { ...t, size });
    c.fillText(stock, 0.42, 0.148);
  }
  using(c, small);
  c.fillText(`${frame.number}A`, 1.05, ACROSS - 0.06);
  // Bars that count the pictures in twos: a long one is a one, a short one is a nought.
  for (let b = 0; b < 6; b++) {
    const one = (frame.number >> (5 - b)) & 1;
    c.fillRect(0.12 + b * 0.075, ACROSS - 0.15, one ? 0.05 : 0.02, 0.09);
  }

  /* the picture */
  const [x0, y0] = [PITCH / 2 - GATE[0], ACROSS / 2 - GATE[1]];
  c.beginPath();
  c.roundRect(x0, y0, GATE[0] * 2, GATE[1] * 2, 0.07);
  c.fillStyle = now ? css(look.accent) : kind === "past" ? DARK : WAITING;
  c.fill();
  const stop = look.stops[frame.stop];
  if (!stop) return;
  c.save();
  c.clip();
  // From here on the picture is upright, with its upper left corner at 0, 0.
  const [pw, ph] = look.upright
    ? [GATE[1] * 2, GATE[0] * 2]
    : [GATE[0] * 2, GATE[1] * 2];
  if (look.upright) {
    c.translate(x0, y0 + GATE[1] * 2);
    c.rotate(-Math.PI / 2);
  } else c.translate(x0, y0);

  const { picture } = stop;
  const ink = now
    ? light
      ? css(towards(look.accent, 0, 0.93))
      : "#FFFFFF"
    : kind === "past"
      ? "#FFFFFF"
      : "#2B2A28";
  const pad = 0.17;
  const most = pw - pad * 2;
  let [dateSize, dateAt, textSize, textHigh, foot] = [
    0.28,
    pad + 0.205,
    0.44,
    ph - pad * 2 - 0.42,
    pad + 0.03,
  ];
  if (look.upright) [textSize, textHigh] = [0.44, ph - pad * 2 - 0.4];
  if (picture) {
    const high = look.upright ? ph * 0.56 : ph * 0.585;
    const k = Math.max(pw / picture.naturalWidth, high / picture.naturalHeight);
    const [iw, ih] = [picture.naturalWidth * k, picture.naturalHeight * k];
    c.save();
    c.beginPath();
    c.rect(0, 0, pw, high);
    c.clip();
    // Not shot yet: only a faint idea of it.
    if (kind === "ahead") c.globalAlpha = 0.22;
    c.drawImage(picture, (pw - iw) / 2, 0, iw, ih);
    if (kind === "ahead") {
      c.globalAlpha = 1;
      c.globalCompositeOperation = "saturation";
      c.fillStyle = "#808080";
      c.fillRect(0, 0, pw, high);
      c.globalCompositeOperation = "source-over";
    }
    // The black of a slide still lets a little light through, unlike the bare film below it.
    c.globalAlpha = kind === "past" ? 0.06 : 0;
    c.fillStyle = "#FFFFFF";
    c.fillRect(0, 0, pw, high);
    c.restore();
    [dateSize, dateAt, textSize, textHigh, foot] = [
      0.175,
      high + 0.13 + 0.13,
      0.31,
      ph - high - 0.13 - 0.13 - 0.2,
      0.15,
    ];
  }
  c.fillStyle = ink;
  const date = fitted(
    c,
    { size: dateSize, family: look.mono, weight: 600, track: -0.02 },
    stop.date,
    most,
    dateSize * (picture ? 1.3 : 2.05),
    1.02,
  );
  using(c, date.t);
  const top = dateAt - (dateSize - date.t.size) * 0.73;
  for (const [i, l] of date.set.entries())
    c.fillText(l, pad, top + i * date.t.size * 1.12);
  if (date.set.length > 1) textHigh -= date.t.size * 1.12;
  const lead = 1.03;
  const text = fitted(
    c,
    { size: textSize, family: look.sans, weight: look.weight, track: -0.022 },
    stop.text,
    most,
    textHigh,
    lead,
  );
  using(c, text.t);
  for (const [i, l] of text.set.entries())
    c.fillText(
      l,
      pad - text.t.size * 0.03,
      ph - foot - (text.set.length - 1 - i) * text.t.size * lead,
    );
  c.restore();
};
