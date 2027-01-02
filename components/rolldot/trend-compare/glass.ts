import { clamp, type Point, type Step, smooth } from "./curve";
import type { Color } from "./wall";

export const sheet = (w: number, h: number, willReadFrequently = false) => {
  const c = document.createElement("canvas");
  [c.width, c.height] = [Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h))];
  const pen = c.getContext("2d", { willReadFrequently });
  if (!pen) throw new Error("This browser has no canvas to draw on.");
  return pen;
};

/** Color and opacity of a glass tube, `u` from its middle (0) to its rim (1), facing (nx, ny) there. */
export interface Glass {
  dark: boolean;
  color: Color;
  /** How white the gas burns in the middle. */
  heat: number;
  /** How dark the glass gets toward its rim. White light needs it to keep its shape. */
  rim: number;
}
/** What the glass does from its middle to its rim, worked out once per tube. */
const RINGS = 512;
function rings({ dark, color, heat, rim: shadow }: Glass) {
  const table = new Float32Array((RINGS + 1) * 7);
  const [body, edge] = dark ? [96, 216] : [150, 84];
  for (let i = 0; i <= RINGS; i++) {
    const u = i / RINGS;
    const nz = Math.sqrt(1 - u * u);
    const rim = (1 - nz) ** 1.6;
    // The wall of the glass is thick enough to show a second edge inside.
    const inner = Math.max(0, 1 - Math.abs(u - 0.78) / 0.07) * 0.2;
    const core = smooth(0.74, 0.04, u) ** 1.25 * heat;
    const white = core + smooth(1, 0.4, u) * 0.2 * heat * (1 - core);
    const fade = (1 - shadow * smooth(0.72, 1, u)) * (dark ? 1 : 0.97);
    table.set(
      [
        nz,
        inner * (dark ? 0.9 : 2.2),
        body + (edge - body) * rim * 0.8,
        (dark ? 0.17 : 0.23) + 0.5 * rim,
        ...color.map((c) => c * fade + (255 - c * fade) * white),
      ],
      i * 7,
    );
  }
  return table;
}

/** Paints one dot of a tube, `u` from its middle (0) to its rim (1), facing (nx, ny) there. */
function dab(
  table: Float32Array,
  dark: boolean,
  u: number,
  nx: number,
  ny: number,
  cover: number,
  cold: Uint8ClampedArray | null,
  hot: Uint8ClampedArray | null,
  at: number,
) {
  const k = ((u * RINGS + 0.5) | 0) * 7;
  const [x, y] = [nx * u, ny * u];
  const lamp = x * -0.42 + y * -0.62 + table[k] * 0.66;
  // The reflection of the lamp, to the power of 60.
  let shine = 0;
  if (lamp > 0) {
    const l4 = lamp * lamp * lamp * lamp;
    const l8 = l4 * l4;
    const l16 = l8 * l8;
    shine = l16 * l16 * l16 * l8 * l4;
  }
  if (cold) {
    const floor = x * 0.35 + y * 0.72 + table[k] * 0.6;
    let under = 0;
    if (floor > 0) {
      const l4 = floor * floor * floor * floor;
      const l16 = l4 * l4 * l4 * l4;
      under = l16 * l16 * l4;
    }
    const gloss = clamp(
      shine * (dark ? 0.75 : 1) + under * 0.16 + table[k + 1],
    );
    const tone = table[k + 2] + (255 - table[k + 2]) * gloss;
    cold[at] = cold[at + 1] = tone;
    cold[at + 2] = tone + (dark ? 4 : 0);
    cold[at + 3] = (table[k + 3] + (1 - table[k + 3]) * gloss) * 255 * cover;
  }
  if (hot) {
    for (let c = 0; c < 3; c++) {
      const v = table[k + 4 + c];
      hot[at + c] = v + (255 - v) * shine * 0.4;
    }
    hot[at + 3] = 255 * cover;
  }
}

/** A bent tube as dots of glass, in strips from left to right. */
export interface Bent {
  strips: (Dots & { x: number; y: number; w: number; h: number })[];
}
/** Every dot of glass: its place in the picture, how far out it lies, where it faces, how much it covers. */
interface Dots {
  at: Int32Array;
  shape: Float32Array;
}

/** Works out what every dot of a tube shows. This does not depend on its color. */
export function bow(
  steps: readonly Step[],
  radius: number,
  density: number,
  left: number,
  top: number,
): Bent {
  const R = radius * density;
  // Between two of these points the tube is as good as straight.
  const every = Math.max(1, Math.min(4, Math.floor(radius / 3)));
  const r = R + 1 + every * density * 0.5;
  const last = steps.length - 1;
  const count = Math.ceil(last / every) + 1;
  const path = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const at = Math.min(last, i * every);
    const p = steps[at];
    // Its direction is the one between its neighbors, so the light runs around a bend without a step.
    const a = steps[Math.max(0, at - every)];
    const b = steps[Math.min(last, at + every)];
    const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    path[i * 4] = (p.x - left) * density;
    path[i * 4 + 1] = (p.y - top) * density;
    path[i * 4 + 2] = (b.x - a.x) / long;
    path[i * 4 + 3] = (b.y - a.y) / long;
  }
  const w = 256;
  const strips: Bent["strips"] = [];
  const end = Math.ceil(path[(count - 1) * 4] + r + 1);
  for (let x0 = Math.floor(path[0] - r - 1); x0 < end; x0 += w) {
    const near: number[] = [];
    let [low, high] = [Infinity, -Infinity];
    for (let i = 0; i < count; i++) {
      const [x, y] = [path[i * 4], path[i * 4 + 1]];
      if (x < x0 - r || x > x0 + w + r) continue;
      near.push(i);
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
    if (!near.length) continue;
    const y0 = Math.floor(low - r);
    const h = Math.ceil(high + r) - y0 + 1;
    const best = new Float32Array(w * h).fill(1e9);
    const who = new Int32Array(w * h);
    for (const i of near) {
      const [px, py] = [path[i * 4] - x0, path[i * 4 + 1] - y0];
      const yb = Math.min(h - 1, Math.floor(py + r));
      for (let y = Math.max(0, Math.ceil(py - r)); y <= yb; y++) {
        const dy = (y - py) * (y - py);
        const half = Math.sqrt(r * r - dy);
        const xb = Math.min(w - 1, px + half);
        let x = Math.max(0, Math.ceil(px - half));
        for (let k = y * w + x; x <= xb; x++, k++) {
          const d = (x - px) * (x - px) + dy;
          if (d < best[k]) {
            best[k] = d;
            who[k] = i;
          }
        }
      }
    }
    let dot = 0;
    for (let k = 0; k < best.length; k++) if (best[k] < 1e8) dot++;
    const at = new Int32Array(dot);
    const shape = new Float32Array(dot * 4);
    dot = 0;
    for (let y = 0, k = 0; y < h; y++)
      for (let x = 0; x < w; x++, k++) {
        if (best[k] > 1e8) continue;
        const i = who[k] * 4;
        const dx = x + x0 - path[i];
        const dy = y + y0 - path[i + 1];
        const tx = path[i + 2];
        const ty = path[i + 3];
        const along = dx * tx + dy * ty;
        const side = dy * tx - dx * ty;
        const d = Math.abs(side);
        // The ends are cut straight. They disappear in their caps.
        const over = who[k] === 0 ? -along : who[k] === count - 1 ? along : 0;
        const cover = clamp(R - d + 0.5) * clamp(1.2 - over);
        if (!cover) continue;
        const turn = side < 0 ? -1 : 1;
        at[dot] = k;
        shape[dot * 4] = Math.min(1, d / R);
        shape[dot * 4 + 1] = -ty * turn;
        shape[dot * 4 + 2] = tx * turn;
        shape[dot * 4 + 3] = cover;
        dot++;
      }
    strips.push({ at: at.subarray(0, dot), shape, x: x0, y: y0, w, h });
  }
  return { strips };
}

function fill(
  { at, shape }: Dots,
  glass: Glass,
  burns: boolean,
  data: Uint8ClampedArray,
) {
  const table = rings(glass);
  const cold = burns ? null : data;
  const hot = burns ? data : null;
  for (let i = 0, k = 0; i < at.length; i++, k += 4)
    dab(
      table,
      glass.dark,
      shape[k],
      shape[k + 1],
      shape[k + 2],
      shape[k + 3],
      cold,
      hot,
      at[i] * 4,
    );
}

/** Draws a bent tube, cold or burning. The pen works in whole pixels. */
export function blow(
  { strips }: Bent,
  glass: Glass,
  burns: boolean,
  target: CanvasRenderingContext2D,
) {
  for (const strip of strips) {
    const pen = sheet(strip.w, strip.h);
    const image = pen.createImageData(strip.w, strip.h);
    fill(strip, glass, burns, image.data);
    pen.putImageData(image, 0, 0);
    target.drawImage(pen.canvas, strip.x, strip.y);
  }
}

/** Distance of every sample to the nearest one that is 0 in `f`. */
function distances(f: Uint8Array, w: number, h: number) {
  const far = 1e4;
  const d = new Float32Array(w * h);
  for (let x = 0; x < w; x++) d[x] = f[x] ? far : 0;
  for (let i = w; i < w * h; i++) d[i] = f[i] ? d[i - w] + 1 : 0;
  for (let i = w * (h - 1) - 1; i >= 0; i--)
    if (d[i] > d[i + w] + 1) d[i] = d[i + w] + 1;
  // Along every row the nearest one is found on the lowest of many parabolas.
  const [v, z, g] = [
    new Int32Array(w),
    new Float32Array(w + 1),
    new Float32Array(w),
  ];
  for (let at = 0; at < w * h; at += w) {
    for (let i = 0; i < w; i++) g[i] = d[at + i] * d[at + i];
    let k = 0;
    v[0] = 0;
    z[0] = -1e20;
    z[1] = 1e20;
    for (let q = 1; q < w; q++) {
      const own = g[q] + q * q;
      let p = v[k];
      let s = (own - g[p] - p * p) / (2 * (q - p));
      while (s <= z[k]) {
        k--;
        p = v[k];
        s = (own - g[p] - p * p) / (2 * (q - p));
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = 1e20;
    }
    k = 0;
    for (let q = 0; q < w; q++) {
      while (z[k + 1] < q) k++;
      const away = q - v[k];
      d[at + q] = Math.sqrt(away * away + g[v[k]]);
    }
  }
  return d;
}

export interface Lettering {
  w: number;
  h: number;
  /** Where the picture sits, seen from the start of the baseline, in units. */
  box: { x: number; y: number; w: number; h: number };
  density: number;
  /** One per character: its share of the picture in units, and points along its tube. */
  parts: { from: number; to: number; points: Point[] }[];
  dots: Dots;
}

/**
 * Bends any text in any typeface into tubes: the letters are worn down to a thin core, then a round
 * tube is laid around what is left.
 */
export function letter(
  text: string,
  font: string,
  size: number,
  density: number,
): Lettering {
  const px = size * density;
  const pen = sheet(8, 8, true);
  const gap = size * 0.012;
  const setup = (p: CanvasRenderingContext2D) => {
    p.font = `560 ${px}px ${font}`;
    if ("letterSpacing" in p) p.letterSpacing = `${gap * density}px`;
  };
  setup(pen);
  const shape = pen.measureText(text);
  const pad = Math.ceil(size * 0.09 * density) + 3;
  const up = Math.ceil(shape.actualBoundingBoxAscent);
  const left = Math.ceil(Math.max(0, shape.actualBoundingBoxLeft));
  const w =
    Math.ceil(Math.max(shape.width, shape.actualBoundingBoxRight)) +
    left +
    2 * pad;
  const h = up + Math.ceil(shape.actualBoundingBoxDescent) + 2 * pad;
  [pen.canvas.width, pen.canvas.height] = [w, h];
  setup(pen);
  pen.fillText(text, pad + left, pad + up);
  const ink = pen.getImageData(0, 0, w, h).data;
  const n = w * h;
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) mask[i] = ink[i * 4 + 3] > 127 ? 1 : 0;
  const core = distances(mask, w, h);
  const [worn, round] = [px * 0.021, px * 0.046];
  for (let i = 0; i < n; i++) mask[i] = core[i] > worn ? 0 : 1;
  const around = distances(mask, w, h);
  for (let i = 0; i < n; i++) mask[i] = around[i] < round ? 1 : 0;
  const inside = distances(mask, w, h);

  const chars = Array.from(text);
  const ends = chars.map(
    (_, i) =>
      pad +
      left +
      pen.measureText(chars.slice(0, i + 1).join("")).width -
      gap * density * 0.5,
  );
  const parts = chars.map((_, i) => ({
    from: Math.max(0, Math.round(i ? ends[i - 1] : 0)),
    to: Math.round(i === chars.length - 1 ? w : ends[i]),
    points: [] as Point[],
  }));
  let count = 0;
  for (let i = 0; i < n; i++) if (around[i] < round + 0.5) count++;
  const at = new Int32Array(count);
  const form = new Float32Array(count * 4);
  let dot = 0;
  for (const part of parts) {
    // Thin parts, like the tail of a comma, burn as brightly as the thick ones of the same character.
    const ridge: number[] = [];
    const [x0, x1] = [Math.max(1, part.from), Math.min(w - 1, part.to)];
    for (let y = 1; y < h - 1; y++)
      for (let x = x0, i = y * w + x0; x < x1; x++, i++) {
        const d = inside[i];
        if (
          d < 2.5 ||
          d < inside[i - 1] ||
          d < inside[i + 1] ||
          d < inside[i - w] ||
          d < inside[i + w]
        )
          continue;
        ridge.push(d);
        if ((x + y * 3) % 5 === 0)
          part.points.push([
            (x - pad - left) / density,
            (y - pad - up) / density,
          ]);
      }
    ridge.sort((a, b) => a - b);
    const full = ridge[Math.floor(ridge.length * 0.5)] || round;
    for (let y = 1; y < h - 1; y++)
      for (let x = x0, i = y * w + x0; x < x1; x++, i++) {
        const cover = clamp(round - around[i] + 0.5);
        if (!cover || dot >= count) continue;
        const gx = inside[i - 1] - inside[i + 1];
        const gy = inside[i - w] - inside[i + w];
        const l = Math.sqrt(gx * gx + gy * gy) || 1;
        at[dot] = i;
        form[dot * 4] = clamp(1 - inside[i] / full);
        form[dot * 4 + 1] = gx / l;
        form[dot * 4 + 2] = gy / l;
        form[dot * 4 + 3] = cover;
        dot++;
      }
  }
  return {
    ...{ w, h, density },
    dots: { at: at.subarray(0, dot), shape: form },
    box: {
      x: -(pad + left) / density,
      y: -(pad + up) / density,
      w: w / density,
      h: h / density,
    },
    parts: parts.map((p) => ({
      ...p,
      from: p.from / density,
      to: p.to / density,
    })),
  };
}

/** The letters as glass, cold or burning. */
export function fire({ w, h, dots }: Lettering, glass: Glass, burns: boolean) {
  const pen = sheet(w, h);
  const image = pen.createImageData(w, h);
  fill(dots, glass, burns, image.data);
  pen.putImageData(image, 0, 0);
  return pen.canvas;
}

/** A soft picture of what a drawing covers. Works where a canvas knows no `filter`. */
export function blur(
  pen: CanvasRenderingContext2D,
  color: string,
  radius: number,
  shift: Point,
  alpha: number,
  draw: () => void,
) {
  // Only the shadow falls into the picture, the thing itself stays far outside of it.
  const far = 20000;
  const m = pen.getTransform();
  pen.save();
  pen.globalAlpha = alpha;
  pen.shadowColor = color;
  pen.shadowBlur = radius * 2 * m.a;
  pen.shadowOffsetX = far * m.a + shift[0] * m.a;
  pen.shadowOffsetY = shift[1] * m.a;
  pen.translate(-far, 0);
  draw();
  pen.restore();
}

export const trace = (
  pen: CanvasRenderingContext2D,
  points: readonly Point[],
) => {
  pen.beginPath();
  points.forEach(([x, y], i) => {
    if (i) pen.lineTo(x, y);
    else pen.moveTo(x, y);
  });
};
