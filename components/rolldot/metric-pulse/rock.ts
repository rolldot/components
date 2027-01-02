/** The way the slab breaks: one rough surface that both halves share, so that they fit together again. */

const hash = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
};

/** Smooth noise between -1 and 1, the same on every machine. With a period it repeats without a seam. */
export const noise = (x: number, y: number, period = 0) => {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  const s = u * u * (3 - 2 * u);
  const t = v * v * (3 - 2 * v);
  const [a, b] = period ? [i % period, j % period] : [i, j];
  const [c, d] = period ? [(i + 1) % period, (j + 1) % period] : [i + 1, j + 1];
  const p = hash(a, b);
  const q = hash(a, d);
  const top = p + (hash(c, b) - p) * s;
  const low = q + (hash(c, d) - q) * s;
  return top + (low - top) * t;
};

/** How far the eye is from the front of the slab, and how deep the light lies. */
const EYE = 1150;
const DEEP = 1120;
const STEPS = 52;
const DEPTHS = Array.from(
  { length: STEPS + 1 },
  (_, i) => DEEP * (i / STEPS) ** 1.55,
);

/** How much of a detail is left when one step passes over more stone than the detail is wide. */
const kept = (detail: number, pass: number) => 1 / (1 + (pass / detail) ** 2);

/** Where the slab breaks at its front, a little rougher than the line itself. */
export const edgeAt = (line: (x: number) => number, x: number, pass = 0) =>
  line(x) +
  4.6 * kept(24, pass) * noise(x / 47, 3.5) +
  2.3 * kept(8, pass) * noise(x / 16, 9.5) +
  1.1 * kept(2.7, pass) * noise(x / 5.5, 17.5);

/** How far the break strays from that edge on its way into the deep. */
const stray = (x: number, z: number, pass: number) =>
  (1 - Math.exp(-z / 70)) *
  (24 * noise(x / 190 + 7, z / 300) +
    13 * (1 - 2 * Math.abs(noise(x / 88 + 31, z / 170))) +
    6 *
      kept(17, pass) *
      (1 - 2 * Math.abs(noise(x / 34 + z / 160, z / 74 + 5))) +
    2.2 * kept(7, pass) * noise(x / 14, z / 30) +
    0.7 * kept(3, pass) * noise(x / 6, z / 13));

export interface Rock {
  columns: number;
  heights: Float32Array;
  /** Light on each point, for the lower half and for the upper one: from the deep and from the room. */
  low: Float32Array;
  high: Float32Array;
  room: Float32Array;
  /** What glows at the bottom: bright embers and burnt ones. */
  embers: { cells: Float32Array; across: number; down: number; top: number };
}

/** One cell of the embers covers this much of the bottom. */
const CELL = 5;

/** Every column of the picture looks along one line into the break, so the surface is measured along these lines. */
export function breakRock(
  line: (x: number) => number,
  left: number,
  step: number,
  columns: number,
  eyeX: number,
  /** Upper and lower end of what can open, seen from the eye. */
  view: [from: number, to: number],
  /** How far the light of the room reaches down. */
  reach: number,
): Rock {
  const size = columns * (STEPS + 1);
  const heights = new Float32Array(size);
  const low = new Float32Array(size);
  const high = new Float32Array(size);
  const room = new Float32Array(size);
  const slopes = new Float32Array(size);
  for (let c = 0; c < columns; c++) {
    const out = left + c * step - eyeX;
    for (let i = 0; i <= STEPS; i++) {
      const z = DEPTHS[i];
      const x = eyeX + out * (1 + z / EYE);
      // Toward the sides one step into the deep passes over much stone. What is finer than that would only flicker.
      const pass = (Math.abs(out) * (z - DEPTHS[Math.max(0, i - 1)])) / EYE;
      const at = c * (STEPS + 1) + i;
      const here = stray(x, z, pass);
      heights[at] = edgeAt(line, x, pass) + here;
      slopes[at] = (stray(x, z + 5, pass) - here) / 5;
    }
  }
  for (let c = 0; c < columns; c++) {
    const out = left + c * step - eyeX;
    const [a, b] = [Math.max(0, c - 1), Math.min(columns - 1, c + 1)];
    for (let i = 0; i <= STEPS; i++) {
      const at = c * (STEPS + 1) + i;
      const z = DEPTHS[i];
      const across =
        (heights[b * (STEPS + 1) + i] - heights[a * (STEPS + 1) + i]) /
        ((b - a) * step * (1 + z / EYE));
      const along = slopes[at];
      const long = Math.hypot(across, 1, along);
      const x = eyeX + out * (1 + z / EYE);
      const grain =
        1 + 0.16 * noise(x / 3, i * 0.9) + 0.22 * noise(x / 19, z / 44);
      // The light comes out of the deep and from the wall across, and fades on its way up.
      const near = 0.1 + 1.25 * Math.exp(-(DEEP - z) / 420);
      const lit = (n: number) => Math.max(0, n) * near * grain;
      low[at] = lit((0.6 + 1.7 * along + 0.2 * across) / long);
      high[at] = lit((0.78 - 1.7 * along + 0.2 * across) / long);
      room[at] =
        (Math.max(0, 0.5 - 0.9 * across - 0.7 * along) / long) *
        Math.exp(-z / reach) *
        grain;
    }
  }
  const far = 1 + DEEP / EYE;
  const top = view[0] * far;
  const across = Math.ceil((columns * step * far) / CELL) + 2;
  const down = Math.ceil(((view[1] - view[0]) * far) / CELL) + 2;
  const cells = new Float32Array(across * down);
  for (let r = 0; r < down; r++)
    for (let c = 0; c < across; c++) {
      const x = (left - eyeX) * far + c * CELL;
      const y = top + r * CELL;
      // Pushed out of shape by other noise, the spots lose their grid.
      const u = x + 46 * noise(x / 62, y / 48 + 9) + 0.5 * y;
      const v = y + 30 * noise(x / 54 + 20, y / 40);
      cells[r * across + c] =
        0.58 +
        0.6 * noise(u / 92, v / 44) +
        0.42 * noise(u / 33, v / 21 + 40) +
        0.3 * noise(u / 14, v / 11 + 80);
    }
  return {
    ...{ columns, heights, low, high, room },
    embers: { cells, across, down, top },
  };
}

export type Color = [number, number, number];

/** Looks into the open break and draws both walls, front to back, and the glow at the bottom. */
export function drawRock(
  data: Uint8ClampedArray,
  rock: Rock,
  view: {
    rows: number;
    /** Top of the picture, and rows for one unit. */
    top: number;
    density: number;
    eyeY: number;
    lift: number;
    drop: number;
    power: number;
    accent: Color;
    stone: Color;
  },
) {
  const { columns, heights, embers } = rock;
  const { rows, top, density, eyeY, lift, drop, power, accent, stone } = view;
  const shrink = DEPTHS.map((z) => EYE / (EYE + z));
  const [r0, g0, b0] = stone;
  const [r1, g1, b1] = accent;
  const put = (at: number, glow: number, day: number) => {
    const heat = glow * power;
    const g = heat < 1 ? heat : 1;
    const d = 0.1 + day;
    // Only the hottest light gets paler than the accent itself.
    const hot = heat > 0.92 ? Math.min(0.3, (heat - 0.92) * 0.5) : 0;
    data[at] = r0 * d + r1 * g + (255 - r1) * hot;
    data[at + 1] = g0 * d + g1 * g + (255 - g1) * hot;
    data[at + 2] = b0 * d + b1 * g + (255 - b1) * hot;
    data[at + 3] = 255;
  };
  // Nothing of the frame before may shine through at the edges.
  data.fill(0);
  for (let c = 0; c < columns; c++) {
    const base = c * (STEPS + 1);
    let floor = rows;
    let roof = -1;
    let lastLow = 0;
    let lastHigh = 0;
    for (let i = 0; i <= STEPS && roof < floor - 1; i++) {
      const y = heights[base + i];
      const low = (eyeY + (y + drop - eyeY) * shrink[i] - top) * density;
      const high = (eyeY + (y - lift - eyeY) * shrink[i] - top) * density;
      if (i === 0) {
        floor = Math.min(rows, Math.ceil(low) + 4);
        roof = Math.max(-1, Math.floor(high) - 4);
      } else {
        const to = Math.max(roof + 1, Math.ceil(low));
        for (let r = floor - 1; r >= to; r--) {
          const t = Math.min(
            1,
            Math.max(0, (r - lastLow) / (low - lastLow || 1)),
          );
          put(
            (r * columns + c) * 4,
            rock.low[base + i - 1] * (1 - t) + rock.low[base + i] * t,
            rock.room[base + i - 1] * (1 - t) + rock.room[base + i] * t,
          );
        }
        floor = Math.min(floor, to);
        const down = Math.min(floor - 1, Math.floor(high));
        for (let r = roof + 1; r <= down; r++) {
          const t = Math.min(
            1,
            Math.max(0, (r - lastHigh) / (high - lastHigh || 1)),
          );
          put(
            (r * columns + c) * 4,
            rock.high[base + i - 1] * (1 - t) + rock.high[base + i] * t,
            0,
          );
        }
        roof = Math.max(roof, down);
      }
      lastLow = low;
      lastHigh = high;
    }
    // At the bottom lie the embers, darker where the walls cover them.
    const x = c / density / shrink[STEPS] / CELL;
    const column = Math.floor(x);
    const [u, v] = [x - column, 1 - x + column];
    for (let r = roof + 1; r < floor; r++) {
      const y =
        ((top + r / density - eyeY) / shrink[STEPS] - embers.top) / CELL;
      const row = Math.min(embers.down - 2, Math.max(0, Math.floor(y)));
      const cell = row * embers.across + column;
      const w = Math.min(1, Math.max(0, y - row));
      const heat =
        (embers.cells[cell] * v + embers.cells[cell + 1] * u) * (1 - w) +
        (embers.cells[cell + embers.across] * v +
          embers.cells[cell + embers.across + 1] * u) *
          w;
      const cover = Math.min(
        1,
        (Math.min(r - roof, floor - r) / density + 2) / 15,
      );
      put((r * columns + c) * 4, Math.max(0.16, heat) * (0.5 + 0.5 * cover), 0);
    }
  }
}

/** A tile of rough stone, as light and shade to lay over any color. */
export function stoneTile(size: number, strength: number, pores: number) {
  const image = new ImageData(size, size);
  const relief = new Float32Array(size * size);
  const wave = (x: number, y: number, count: number) =>
    noise((x * count) / size, (y * count) / size, count);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      relief[y * size + x] =
        2.4 * wave(x, y, 19) + 1.5 * wave(x, y, 67) + 0.9 * wave(x, y, 197);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const at = y * size + x;
      // Lit from the upper left.
      const slope =
        2 * relief[at] -
        relief[y * size + ((x + size - 1) % size)] -
        relief[((y + size - 1) % size) * size + x];
      const pore = Math.max(
        0,
        0.6 * wave(x, y, 61) + 0.4 * wave(x, y, 149) - 0.42,
      );
      const shade = slope * 0.13 * strength - pore * pores;
      const at4 = at * 4;
      const k = shade > 0 ? 255 : 0;
      image.data[at4] = k;
      image.data[at4 + 1] = k;
      image.data[at4 + 2] = k;
      image.data[at4 + 3] = Math.min(255, Math.abs(shade) * 255);
    }
  return image;
}
