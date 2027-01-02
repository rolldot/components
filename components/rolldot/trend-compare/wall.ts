import { clamp, type Step } from "./curve";
import { sheet } from "./glass";

export type Color = [r: number, g: number, b: number];

const SIDE = 256;
/** Fixed numbers between 0 and 1, the same on every machine. */
const grid = new Float32Array(SIDE * SIDE);
for (let i = 0; i < grid.length; i++) {
  let h = Math.imul(i + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  grid[i] = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const pick = (i: number) => grid[(i * 7919) % grid.length];

/** Soft noise between -1 and 1. */
export function noise(x: number, y: number) {
  const [xi, yi] = [Math.floor(x), Math.floor(y)];
  let [u, v] = [x - xi, y - yi];
  u = u * (u * (3 - 2 * u));
  v = v * (v * (3 - 2 * v));
  const [a, b] = [xi & 255, (xi + 1) & 255];
  const [c, d] = [(yi & 255) * SIDE, ((yi + 1) & 255) * SIDE];
  const p = grid[c + a] + (grid[c + b] - grid[c + a]) * u;
  const q = grid[d + a] + (grid[d + b] - grid[d + a]) * u;
  return (p + (q - p) * v) * 2 - 1;
}
const clouds = (x: number, y: number) =>
  0.5 * noise(x, y) +
  0.25 * noise(x * 2.03 + 17, y * 2.03 + 9) +
  0.125 * noise(x * 4.1 + 51, y * 4.1 + 33);

/** Noise whose edges meet: whole periods of every layer fit into a tile of `n` by `n`. */
export function weave(
  n: number,
  layers: readonly (readonly [gain: number, cells: number, shift: number])[],
) {
  const sum = new Float32Array(n * n);
  const [cell, part] = [new Int32Array(n), new Float32Array(n)];
  for (const [gain, cells, shift] of layers) {
    for (let i = 0; i < n; i++) {
      const u = (i * cells) / n;
      cell[i] = Math.floor(u);
      const s = u - cell[i];
      part[i] = s * s * (3 - 2 * s);
    }
    const at = (a: number, b: number) =>
      grid[
        (((b % cells) + shift) & 255) * SIDE + (((a % cells) + shift * 3) & 255)
      ];
    const row = new Float32Array(cells + 1);
    for (let y = 0, i = 0; y < n; y++) {
      for (let a = 0; a <= cells; a++) {
        const p = at(a, cell[y]);
        row[a] = (p + (at(a, cell[y] + 1) - p) * part[y]) * 2 - 1;
      }
      for (let x = 0; x < n; x++, i++) {
        const p = row[cell[x]];
        sum[i] += gain * (p + (row[cell[x] + 1] - p) * part[x]);
      }
    }
  }
  return sum;
}

export type Glow = { x: number; y: number; power: number };
const CELL = 10;

/** The light that reaches the wall, on a coarse net: where it comes from and how strong it is. */
export class Net {
  readonly cols: number;
  readonly rows: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array;
  constructor(
    readonly left: number,
    readonly top: number,
    width: number,
    height: number,
  ) {
    this.cols = Math.ceil(width / CELL) + 2;
    this.rows = Math.ceil(height / CELL) + 2;
    const n = this.cols * this.rows;
    [this.x, this.y, this.z] = [
      new Float32Array(n),
      new Float32Array(n),
      new Float32Array(n),
    ];
  }
  add(glows: readonly Glow[]) {
    const { cols, rows, left, top, x, y, z } = this;
    // Farther away than this nothing of it is left.
    const far = 38;
    for (const g of glows) {
      const [ci, cj] = [(g.x - left) / CELL, (g.y - top) / CELL];
      const i1 = Math.min(cols - 1, Math.ceil(ci + far));
      const j1 = Math.min(rows - 1, Math.ceil(cj + far));
      for (let j = Math.max(0, Math.floor(cj - far)); j <= j1; j++) {
        const dy = (cj - j) * CELL;
        for (
          let i = Math.max(0, Math.floor(ci - far)), k = j * cols + i;
          i <= i1;
          i++, k++
        ) {
          const dx = (ci - i) * CELL;
          const d = dx * dx + dy * dy;
          const fade = 1 - d / (far * far * CELL * CELL);
          if (fade <= 0) continue;
          const q =
            (g.power * fade * fade) / ((d + 1900) * Math.sqrt(d + 1900));
          x[k] += dx * q;
          y[k] += dy * q;
          z[k] += 44 * q;
        }
      }
    }
  }
}

/** How much of the finished light is there while only part of the sources burn. */
export class Spread {
  readonly canvas: HTMLCanvasElement;
  /** All of the light together. */
  readonly net: Net;
  private readonly image: ImageData;
  private readonly pen: CanvasRenderingContext2D;
  private readonly sums: Float32Array[] = [];
  /** Where hardly any light arrives, the lens closes evenly over the whole wall. */
  private readonly faint: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  constructor(
    box: { x: number; y: number; w: number; h: number },
    parts: readonly (readonly Glow[])[],
  ) {
    const net = new Net(box.x, box.y, box.w, box.h);
    this.sums.push(net.z.slice());
    for (const part of parts) {
      net.add(part);
      this.sums.push(net.z.slice());
    }
    this.net = net;
    this.faint = net.z.reduce((a, b) => Math.max(a, b), 1e-9) * 0.015;
    const pen = sheet(net.cols, net.rows);
    this.canvas = pen.canvas;
    this.pen = pen;
    this.image = pen.createImageData(net.cols, net.rows);
    [this.x, this.y] = [box.x - CELL / 2, box.y - CELL / 2];
    [this.width, this.height] = [net.cols * CELL, net.rows * CELL];
  }
  /** `lit` is the light at one sample, `part` the share of all sources that burn. */
  private put(lit: (i: number) => number, part: number) {
    const all = this.sums[this.sums.length - 1];
    const { data } = this.image;
    const faint = this.faint;
    for (let i = 0; i < all.length; i++)
      data[i * 4 + 3] =
        255 * clamp((lit(i) + faint * part) / (all[i] + faint)) ** 0.72;
    this.pen.putImageData(this.image, 0, 0);
  }
  /** The first `count` parts burn, the last of them in part. */
  upTo(count: number, gain: number) {
    const i = Math.min(this.sums.length - 2, Math.floor(count));
    const t = clamp(count - i);
    const [a, b] = [this.sums[i], this.sums[i + 1]];
    this.put(
      (k) => gain * (a[k] + (b[k] - a[k]) * t),
      (gain * count) / (this.sums.length - 1),
    );
  }
  /** Every part has its own brightness. */
  each(gains: readonly number[]) {
    const { sums } = this;
    this.put(
      (k) => {
        let sum = 0;
        for (let i = 0; i < gains.length; i++)
          if (gains[i]) sum += gains[i] * (sums[i + 1][k] - sums[i][k]);
        return sum;
      },
      gains.reduce((a, b) => a + b, 0) / gains.length,
    );
  }
}

export const glowsOf = (
  steps: readonly Step[],
  every: number,
  power: number,
): Glow[] =>
  steps.flatMap((p, i) =>
    i % every ? [] : [{ x: p.x, y: p.y, power: power * every }],
  );

/** Brightness on the wall to brightness on the screen. The soft shoulder keeps the color near the tube. */
const screen = (v: number) => 255 * (1 - Math.exp(-v)) ** (1 / 2.2);
const linear = (c: Color) => c.map((v) => (v / 255) ** 2.2) as Color;
const ease = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

type Area = { x: number; y: number; w: number; h: number };

/** Grain and waves are kept this much darker than they are, so their brightest spots have room. */
const ROOM = 0.8;
const PLAIN = ROOM * ROOM;
/** From brightness to the screen. The bright wall is flatter, like the shoulder of a film. */
const tone = (v: number, dark: boolean) => v ** (dark ? 0.43 : 0.33);
const bumpOf = (dark: boolean) => (dark ? 0.27 : 0.23);
/** How bright a slope is under the one lamp, far up on the left. A level wall has 1. */
const facing = (dx: number, dy: number) => {
  const nz = 1 / Math.sqrt(1 + dx * dx + dy * dy);
  return Math.max(0, dx * 0.5 + dy * 0.62 + 0.6) * nz * 1.5 + 0.1;
};

/** The fine grain, painted once for all walls. */
const GRAIN = 512;
const grains: Partial<Record<"dark" | "light", HTMLCanvasElement>> = {};
function grain(dark: boolean) {
  const name = dark ? "dark" : "light";
  const kept = grains[name];
  if (kept) return kept;
  const n = GRAIN;
  const high = weave(n, [
    [0.8, 48, 3],
    [0.62, 150, 40],
    [0.42, 256, 90],
  ]);
  const spots = weave(n, [
    [0.024, 74, 120],
    [0.014, 230, 170],
  ]);
  const pen = sheet(n, n);
  const image = pen.createImageData(n, n);
  const pixels = new Uint32Array(image.data.buffer);
  const bump = bumpOf(dark);
  for (let y = 0, i = 0; y < n; y++) {
    const [up, down] = [((y + n - 1) % n) * n, ((y + 1) % n) * n];
    for (let x = 0; x < n; x++, i++) {
      const dx = high[y * n + ((x + 1) % n)] - high[y * n + ((x + n - 1) % n)];
      const dy = high[down + x] - high[up + x];
      const v = tone((1 + spots[i] / 0.4) * facing(dx * bump, dy * bump), dark);
      const c = Math.min(255, ROOM * 255 * v) | 0;
      pixels[i] = 0xff000000 | (c << 16) | (c << 8) | c;
    }
  }
  pen.putImageData(image, 0, 0);
  grains[name] = pen.canvas;
  return pen.canvas;
}

/**
 * A small picture of something dug into the wall, black where it is darker than the wall and white where
 * it is brighter. `depth` is how deep it is at a place, in units from its corner.
 */
function dent(
  w: number,
  h: number,
  q: number,
  dark: boolean,
  depth: (x: number, y: number) => number,
) {
  const [W, H] = [Math.ceil(w * q), Math.ceil(h * q)];
  const pen = sheet(W, H);
  const image = pen.createImageData(W, H);
  const deep = new Float32Array((W + 2) * (H + 2));
  for (let y = 0, i = 0; y < H + 2; y++)
    for (let x = 0; x < W + 2; x++, i++)
      deep[i] = depth((x - 0.5) / q, (y - 0.5) / q);
  const slope = bumpOf(dark) * 0.85 * q;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y + 1) * (W + 2) + x + 1;
      const light = facing(
        (deep[i - 1] - deep[i + 1]) * slope,
        (deep[i - W - 2] - deep[i + W + 2]) * slope,
      );
      const v = tone((1 - Math.min(0.74, deep[i] * 0.085)) * light, dark);
      const at = (y * W + x) * 4;
      image.data.fill(v > 1 ? 255 : 0, at, at + 3);
      image.data[at + 3] =
        255 * (v > 1 ? ((v - 1) * PLAIN) / (1 - PLAIN) : 1 - v);
    }
  pen.putImageData(image, 0, 0);
  return pen.canvas;
}

const SIZES = [1, 1.4, 2, 3, 4.5, 6.5];
const pores: Partial<Record<"dark" | "light", HTMLCanvasElement[]>> = {};
const poresOf = (dark: boolean) => {
  const name = dark ? "dark" : "light";
  pores[name] ??= SIZES.map((r) =>
    dent(r * 3, r * 3, r < 2 ? 6 : 4, dark, (x, y) => {
      const d = Math.hypot(x / r - 1.5, y / r - 1.5);
      return ease(1.25, 0.45, d) * (2.2 + r * 1.05);
    }),
  );
  return pores[name] as HTMLCanvasElement[];
};

export interface Stone {
  /** The part of the world the wall covers, in units. */
  box: Area;
  density: number;
  dark: boolean;
  /** Where the boards of the formwork met. */
  seams: { x: number[]; y: number[] };
  /** The holes of the rods that held them. */
  rods: readonly (readonly [x: number, y: number])[];
}

/** The last walls. They depend on their size alone, so new values, colors and words find them here. */
const walls = new Map<string, HTMLCanvasElement>();
const WALLS = 3;
export function forgetWalls() {
  walls.clear();
  for (const kept of [grains, pores])
    for (const name of ["dark", "light"] as const) delete kept[name];
}

/** Bare concrete without color and light: grain, waves of the boards, streaks, joints, holes of the tie rods. */
function concrete({ box, density, dark, seams, rods }: Stone) {
  const key = JSON.stringify([box, density, dark, seams, rods]);
  const kept = walls.get(key);
  if (kept) {
    walls.delete(key);
    walls.set(key, kept);
    return kept;
  }
  const [W, H] = [Math.ceil(box.w * density), Math.ceil(box.h * density)];
  const pen = sheet(W, H);
  const sand = pen.createPattern(grain(dark), "repeat");
  if (!sand) throw new Error("This browser has no canvas to draw on.");
  pen.imageSmoothingEnabled = false;
  pen.scale(density / 1.3, density / 1.3);
  pen.fillStyle = sand;
  pen.fillRect(0, 0, (W * 1.3) / density, (H * 1.3) / density);
  pen.imageSmoothingEnabled = true;

  // Waves of the boards, stains and streaks of water are large and soft: a coarse net is enough.
  const pace = 8;
  const [cols, rows] = [
    Math.ceil(box.w / pace) + 2,
    Math.ceil(box.h / pace) + 2,
  ];
  const soft = sheet(cols, rows);
  const image = soft.createImageData(cols, rows);
  const high = new Float32Array((cols + 1) * (rows + 1));
  for (let j = 0, i = 0; j <= rows; j++)
    for (let c = 0; c <= cols; c++, i++) {
      const [x, y] = [box.x + c * pace, box.y + j * pace];
      high[i] = 9 * clouds(x / 330, y / 300) + 1.5 * noise(x / 34, y / 27);
    }
  const bump = (bumpOf(dark) * 1.54) / pace;
  for (let j = 0, i = 0; j < rows; j++)
    for (let c = 0; c < cols; c++, i += 4) {
      const [x, y] = [box.x + c * pace, box.y + j * pace];
      const k = j * (cols + 1) + c;
      const stain =
        1 +
        0.325 * clouds(x / 210 + 40, y / 260) +
        0.1375 * noise(x / 21 + 7, y / 420);
      const light = facing(
        (high[k + 1] - high[k]) * bump,
        (high[k + cols + 1] - high[k]) * bump,
      );
      image.data.fill(ROOM * 255 * tone(stain * light, dark), i, i + 3);
      image.data[i + 3] = 255;
    }
  soft.putImageData(image, 0, 0);
  pen.setTransform(density, 0, 0, density, 0, 0);
  pen.globalCompositeOperation = "multiply";
  pen.imageSmoothingQuality = "high";
  pen.drawImage(soft.canvas, -pace / 2, -pace / 2, cols * pace, rows * pace);
  pen.globalCompositeOperation = "source-over";
  pen.translate(-box.x, -box.y);

  const joint = (d: number) => 7 * ease(4, 0.8, Math.abs(d));
  for (const at of seams.x) {
    const sway = (y: number) => 1.4 * noise((box.y + y) / 60, 3);
    const line = dent(14, box.h, density, dark, (x, y) =>
      joint(x - 7 - sway(y)),
    );
    pen.drawImage(line, at - 7, box.y, 14, box.h);
  }
  for (const at of seams.y) {
    const sway = (x: number) => 1.4 * noise((box.x + x) / 60, 9);
    const line = dent(box.w, 14, density, dark, (x, y) =>
      joint(y - 7 - sway(x)),
    );
    pen.drawImage(line, box.x, at - 7, box.w, 14);
  }
  const rod = dent(
    40,
    40,
    2,
    dark,
    (x, y) => 14 * ease(1.08, 0.82, Math.hypot(x - 20, y - 20) / 17),
  );
  for (const [x, y] of rods) pen.drawImage(rod, x - 20, y - 20, 40, 40);
  walls.set(key, pen.canvas);
  for (const old of walls.keys()) {
    if (walls.size <= WALLS) break;
    walls.delete(old);
  }
  return pen.canvas;
}

/** Paints what every chart on this wall needs, so it is there when the chart comes. */
export function prepare(stone: Stone) {
  concrete(stone);
  poresOf(stone.dark);
}

/** The concrete with its air holes. None of the larger ones spoils a letter in the `quiet` places. */
export function skin(stone: Stone, quiet: readonly Area[]) {
  const { box, density, dark } = stone;
  const bare = concrete(stone);
  const pen = sheet(bare.width, bare.height);
  pen.drawImage(bare, 0, 0);
  pen.scale(density, density);
  pen.translate(-box.x, -box.y);
  const pictures = poresOf(dark);
  const holes = Math.round((box.w * box.h) / 2500);
  for (let k = 0; k < holes; k++) {
    const r = 1 + 6 * pick(k * 3 + 2) ** 6;
    const x = box.x + pick(k * 3) * box.w;
    const y = box.y + pick(k * 3 + 1) * box.h;
    if (
      r > 1.25 &&
      quiet.some((q) => x > q.x && x < q.x + q.w && y > q.y && y < q.y + q.h)
    )
      continue;
    const near = SIZES.findIndex((size) => r < size * 1.2);
    const flat = 0.72 + 0.56 * pick(k * 5 + 9);
    const [w, h] = [(r * 3) / flat, r * 3 * flat];
    pen.drawImage(
      pictures[near < 0 ? SIZES.length - 1 : near],
      ...([x - w / 2, y - h / 2, w, h] as const),
    );
  }
  return pen.canvas;
}

export interface Source {
  net: Net;
  color: Color;
}

/**
 * The light on the wall as small, soft pictures: with the old line alone, with the new one, and with the
 * sign. `sun` is how much of it comes from the lamp, where things in front of the wall cast a shadow.
 */
export function lights(
  box: Area,
  dark: boolean,
  /** Color of the concrete, 1 is the gray it has by itself. */
  stone: Color,
  sources: readonly Source[],
) {
  const { cols, rows } = sources[0].net;
  const size = Math.max(box.w, box.h);
  const exposure = (dark ? 2.3 : 2) * 0.4;
  const power = (dark ? 21 : 13) * exposure;
  // With neon in the picture the lens closes a little, and the far wall stays gray.
  const closed = dark ? 0.55 : 0.94;
  const made = sources.map(() => {
    const [light, sun] = [sheet(cols, rows), sheet(cols, rows)];
    return {
      ...{ light, sun, lit: light.createImageData(cols, rows) },
      share: sun.createImageData(cols, rows),
    };
  });
  const colors = sources.map(({ color }) => linear(color));
  const grays = colors.map(([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b);
  const most = dark ? 0.88 : 0.6;
  for (let j = 0, i = 0; j < rows; j++)
    for (let c = 0; c < cols; c++, i++) {
      const [x, y] = [c * CELL, j * CELL];
      // One lamp, far up on the left.
      const far =
        Math.hypot(x - box.w * 0.24, (y + box.h * 0.06) * 1.12) / size;
      let day =
        exposure *
        (dark
          ? 0.19 * Math.exp(-far * far * 4) + 0.02
          : 1 - 0.5 * ease(0.1, 1.2, far));
      let [r, g, b] = [0, 0, 0];
      let [tr, tg, tb] = stone;
      sources.forEach(({ net }, k) => {
        if (k === 1) day *= closed;
        const raw = power * net.z[i];
        if (raw > 1e-6) {
          // Very close to the glass the color stays full instead of turning into the next one.
          const e = raw / Math.sqrt(1 + raw * raw * 0.13);
          const t = colors[k];
          if (!dark) {
            // By day the light has to work against the sun: it takes away what it does not have itself.
            const take = Math.min(0.62, e * 0.5);
            const [a, d, f] = t.map((v) => 1 - take * (1 - v));
            [tr, tg, tb] = [tr * a, tg * d, tb * f];
            [r, g, b] = [r * a, g * d, b * f];
          }
          // The last faint light has no color left to see, so the far concrete stays gray.
          const full = ease(0.02, 0.55, raw / exposure);
          const gray = grays[k] * (1 - full);
          r += e * (gray + t[0] * full);
          g += e * (gray + t[1] * full);
          b += e * (gray + t[2] * full);
        }
        const { lit, share } = made[k];
        const at = i * 4;
        const [R, G, B] = [r + day * tr, g + day * tg, b + day * tb];
        lit.data[at] = screen(R);
        lit.data[at + 1] = screen(G);
        lit.data[at + 2] = screen(B);
        lit.data[at + 3] = 255;
        const part =
          (day * (0.3 * tr + 0.6 * tg + 0.1 * tb)) /
          Math.max(1e-6, 0.3 * R + 0.6 * G + 0.1 * B);
        share.data[at + 3] = 255 * (1 - tone(1 - most * part, dark));
      });
    }
  const place = [box.x - CELL / 2, box.y - CELL / 2, cols * CELL, rows * CELL];
  return made.map(({ light, sun, lit, share }) => {
    light.putImageData(lit, 0, 0);
    sun.putImageData(share, 0, 0);
    return {
      light: light.canvas,
      sun: sun.canvas,
      place: place as [x: number, y: number, w: number, h: number],
    };
  });
}

/** Lets light fall on the concrete. */
export function shineOn(
  pen: CanvasRenderingContext2D,
  skin: HTMLCanvasElement,
  light: HTMLCanvasElement,
  place: [x: number, y: number, w: number, h: number],
) {
  pen.imageSmoothingQuality = "high";
  pen.globalCompositeOperation = "copy";
  pen.drawImage(light, ...place);
  pen.save();
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.globalCompositeOperation = "multiply";
  pen.drawImage(skin, 0, 0);
  // The concrete was kept darker than it is. This makes up for it.
  pen.globalCompositeOperation = "lighter";
  pen.globalAlpha = 1 / PLAIN - 1;
  pen.drawImage(pen.canvas, 0, 0);
  pen.restore();
  pen.globalCompositeOperation = "source-over";
}
