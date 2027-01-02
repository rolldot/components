import { clamp } from "./math";
import { pen } from "./print";

/** Sets type so tight, as a share of its size. */
const TIGHT = -0.035;
/** The field of the letters has this many dots along its longer side. */
const DOTS = 1536;
/** Around the letters it is this much larger, in units of the wall. */
const MARGIN = 0.22;

/** Turns whatever is on the canvas white, and what is free black. A colour emoji counts by its shape like any letter. */
export const whiten = (c: CanvasRenderingContext2D) => {
  const { width, height } = c.canvas;
  c.setTransform(1, 0, 0, 1, 0, 0);
  for (const [how, colour] of [
    ["source-in", "#fff"],
    ["destination-over", "#000"],
  ] as const) {
    c.globalCompositeOperation = how;
    c.fillStyle = colour;
    c.fillRect(0, 0, width, height);
  }
  c.globalCompositeOperation = "source-over";
};

type Ink = { left: number; right: number; up: number; down: number };
/** Where the ink of a text lies at a type size of 1, seen from where it is set. */
export const inkOf = (
  text: string,
  font: (size: number) => string,
  tight = TIGHT,
): Ink => {
  const c = pen();
  const size = 400;
  c.font = font(size);
  c.letterSpacing = `${tight * size}px`;
  c.fontKerning = "normal";
  const m = c.measureText(text);
  return {
    left: -m.actualBoundingBoxLeft / size,
    right: m.actualBoundingBoxRight / size,
    up: m.actualBoundingBoxAscent / size,
    down: m.actualBoundingBoxDescent / size,
  };
};

/** One piece of foil: its middle and half its size on the wall. */
export type Piece = readonly [number, number, number, number];
export type Letters = {
  /** Middle and half size of the field. */
  box: Piece;
  /** Height of the type, and where it is set. */
  size: number;
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  font: (size: number) => string;
};

/** As large as fits into a field of the wall, in its middle. */
export const fitLetters = (
  text: string,
  font: (size: number) => string,
  [cx, cy, hw, hh]: Piece,
): Letters => {
  const ink = inkOf(text, font);
  const size = Math.min(
    (2 * hw) / Math.max(ink.right - ink.left, 0.01),
    (2 * hh) / Math.max(ink.up + ink.down, 0.01),
  );
  const box = [
    cx,
    cy,
    ((ink.right - ink.left) / 2) * size + MARGIN,
    ((ink.up + ink.down) / 2) * size + MARGIN,
  ] as const;
  const k = DOTS / (2 * Math.max(box[2], box[3]));
  return {
    box,
    size,
    x: cx - ((ink.left + ink.right) / 2) * size,
    y: cy - ((ink.up - ink.down) / 2) * size,
    w: Math.ceil((2 * box[2] * k) / 4) * 4,
    h: Math.ceil((2 * box[3] * k) / 4) * 4,
    text,
    font,
  };
};

/** Prints the letters, white on black. Returns how much of every dot is inside, from 0 to 1. */
export const printLetters = ({
  box,
  size,
  x,
  y,
  w,
  h,
  text,
  font,
}: Letters): Float32Array => {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [w, h];
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c) throw new Error("This browser has no canvas to print on.");
  const k = w / (2 * box[2]);
  c.fillStyle = "#fff";
  c.font = font(size * k);
  c.letterSpacing = `${TIGHT * size * k}px`;
  c.fontKerning = "normal";
  c.fillText(text, w / 2 + (x - box[0]) * k, h / 2 - (y - box[1]) * k);
  whiten(c);
  const { data } = c.getImageData(0, 0, w, h);
  return Float32Array.from(
    { length: w * h },
    (_, i) => (data[i * 4] ?? 0) / 255,
  );
};

const FAR = 1e20;
/** Squared distance to the nearest dot that counts, along one line (Felzenszwalb and Huttenlocher). */
const line = (
  g: Float64Array,
  from: number,
  step: number,
  n: number,
  f: Float64Array,
  v: Int32Array,
  z: Float64Array,
) => {
  for (let q = 0; q < n; q++) f[q] = g[from + q * step] ?? FAR;
  let k = 0;
  v[0] = 0;
  z[0] = -FAR;
  z[1] = FAR;
  for (let q = 1; q < n; q++) {
    let s = 0;
    do {
      const r = v[k] ?? 0;
      s = ((f[q] ?? 0) - (f[r] ?? 0) + q * q - r * r) / (q - r) / 2;
    } while (s <= (z[k] ?? 0) && --k > -1);
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = FAR;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while ((z[k + 1] ?? FAR) < q) k++;
    const r = v[k] ?? 0;
    g[from + q * step] = (f[r] ?? 0) + (q - r) ** 2;
  }
};
/** How far each dot lies inside the letters, in dots. Outside it is negative. In two halves, so that neither takes long. */
export const measureLetters = (ink: Float32Array, w: number, h: number) => {
  const [out, own] = [new Float64Array(w * h), new Float64Array(w * h)];
  ink.forEach((a, i) => {
    out[i] = a <= 0 ? FAR : Math.max(0, 0.5 - a) ** 2;
    own[i] = a >= 1 ? FAR : Math.max(0, a - 0.5) ** 2;
  });
  const most = Math.max(w, h);
  const room = [
    new Float64Array(most),
    new Int32Array(most),
    new Float64Array(most + 1),
  ] as const;
  return {
    down: () => {
      for (const g of [out, own])
        for (let x = 0; x < w; x++) line(g, x, w, h, ...room);
    },
    across: () => {
      for (const g of [out, own])
        for (let y = 0; y < h; y++) line(g, y * w, 1, w, ...room);
    },
    read: (unit: number) =>
      Float32Array.from(ink, (_, i) => {
        const d = Math.sqrt(own[i] ?? 0) - Math.sqrt(out[i] ?? 0);
        return clamp(d * unit, -2, 2);
      }),
  };
};

/** Cuts the foil between letters that do not touch, from left to right. */
export const piecesOf = (
  ink: Float32Array,
  { box, w, h }: Letters,
): Piece[] => {
  const full = Array.from({ length: w }, (_, x) => {
    for (let y = 0; y < h; y++) if ((ink[y * w + x] ?? 0) > 0.02) return true;
    return false;
  });
  const runs: [number, number][] = [];
  full.forEach((on, x) => {
    const run = runs[runs.length - 1];
    if (!on) return;
    if (run && x - run[1] < 3) run[1] = x;
    else runs.push([x, x]);
  });
  const unit = (2 * box[2]) / w;
  return runs.map(([a, b]) => {
    let [top, low] = [h, 0];
    for (let y = 0; y < h; y++)
      for (let x = a; x <= b; x++)
        if ((ink[y * w + x] ?? 0) > 0.02) {
          top = Math.min(top, y);
          low = Math.max(low, y);
          break;
        }
    return [
      box[0] + ((a + b + 1) / 2 - w / 2) * unit,
      box[1] - ((top + low + 1) / 2 - h / 2) * unit,
      ((b - a + 1) / 2 + 1.5) * unit,
      ((low - top + 1) / 2 + 1.5) * unit,
    ];
  });
};
