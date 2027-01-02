/** Everything on the house that never changes: plaster, shutters, blinds, the sky. Painted once, then only moved. */
import {
  blend,
  brightness,
  css,
  type Glow,
  lampOf,
  plus,
  times,
  toSrgb,
} from "./light";
import {
  type Box,
  type Cells,
  clamp,
  hash,
  mix,
  type Pen,
  type Plan,
  sheet,
  type V3,
  windowAt,
} from "./plan";

const noise = (x: number, y: number, period: number) => {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  const s = u * u * (3 - 2 * u);
  const t = v * v * (3 - 2 * v);
  const [a, b] = [i % period, j % period];
  const [c, d] = [(i + 1) % period, (j + 1) % period];
  return mix(mix(hash(a, b), hash(c, b), s), mix(hash(a, d), hash(c, d), s), t);
};

const TILE = 640;
let plasterTile: HTMLCanvasElement | undefined;
/** A seamless piece of plaster, lit from the upper left. */
function plaster() {
  if (plasterTile) return plasterTile;
  const pen = sheet(TILE, TILE);
  const relief = new Float32Array(TILE * TILE);
  const wave = (x: number, y: number, count: number) =>
    noise((x * count) / TILE, (y * count) / TILE, count);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++)
      relief[y * TILE + x] =
        2.6 * wave(x, y, 13) +
        1.9 * wave(x, y, 41) +
        1.5 * wave(x, y, 103) +
        1.1 * wave(x, y, 251);
  const image = pen.createImageData(TILE, TILE);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const at = y * TILE + x;
      const slope =
        2 * relief[at] -
        relief[y * TILE + ((x + TILE - 1) % TILE)] -
        relief[((y + TILE - 1) % TILE) * TILE + x];
      const k = slope > 0 ? 255 : 0;
      image.data[at * 4] = k;
      image.data[at * 4 + 1] = k;
      image.data[at * 4 + 2] = k;
      image.data[at * 4 + 3] = Math.min(150, Math.abs(slope) * 92);
    }
  pen.putImageData(image, 0, 0);
  plasterTile = pen.canvas;
  return plasterTile;
}

let grainTile: HTMLCanvasElement | undefined;
/** One fine grain, so that the soft gradients of the sky show no steps. */
function grain() {
  if (grainTile) return grainTile;
  const pen = sheet(256, 256);
  const image = pen.createImageData(256, 256);
  for (let i = 0; i < 65536; i++) {
    const v = hash(i % 256, i >> 8) * 2 - 1;
    const k = v > 0 ? 255 : 0;
    image.data.set([k, k, k, Math.abs(v) * 9], i * 4);
  }
  pen.putImageData(image, 0, 0);
  grainTile = pen.canvas;
  return grainTile;
}

type Stops = readonly (readonly [at: number, color: string])[];
export const ramp = (
  pen: Pen,
  [x0, y0, x1, y1]: readonly [number, number, number, number],
  stops: Stops,
) => {
  const g = pen.createLinearGradient(x0, y0, x1, y1);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
};
/** A soft shadow or glow in the shape of a box. Without `filter`, which not every browser has. */
const soft = (pen: Pen, box: Box, blur: number, color: string) => {
  const { a, d, e, f } = pen.getTransform();
  pen.save();
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.shadowColor = color;
  pen.shadowBlur = blur * 2 * a;
  pen.shadowOffsetX = 20000;
  pen.fillStyle = "#000";
  pen.fillRect(box.x * a + e - 20000, box.y * d + f, box.w * a, box.h * d);
  pen.restore();
};

export const LIP = 24;
export interface Wall {
  canvas: HTMLCanvasElement;
  box: Box;
}

export function paintWall(
  p: Plan,
  cells: Cells,
  dark: boolean,
  density: number,
): Wall {
  const box = { x: p.x0, y: p.roof, w: p.x1 - p.x0, h: p.vh - p.roof + 40 };
  const res = Math.min(1.6 * density, Math.sqrt(9e6 / (box.w * box.h)));
  const pen = sheet(box.w * res, box.h * res);
  pen.fillStyle = dark ? "#bdb9b3" : "#dcd8d1";
  pen.fillRect(0, 0, pen.canvas.width, pen.canvas.height);
  const tile = pen.createPattern(plaster(), "repeat");
  if (tile) {
    pen.fillStyle = tile;
    // Trowel strokes, wide and faint, and over them the grain.
    tile.setTransform(new DOMMatrix([4.7 * res, 0, 0, 2.9 * res, 31, 17]));
    pen.globalAlpha = dark ? 0.1 : 0.05;
    pen.fillRect(0, 0, pen.canvas.width, pen.canvas.height);
    tile.setTransform(new DOMMatrix([0.56 * res, 0, 0, 0.56 * res, 0, 0]));
    pen.globalAlpha = dark ? 0.62 : 0.3;
    pen.fillRect(0, 0, pen.canvas.width, pen.canvas.height);
    pen.globalAlpha = 1;
  }
  pen.setTransform(res, 0, 0, res, -box.x * res, -box.y * res);
  const deep = dark ? 1 : 0.62;
  const black = (alpha: number) => `rgba(8,6,5,${(alpha * deep).toFixed(3)})`;

  // The edge of the roof and its shadow
  pen.fillStyle = ramp(
    pen,
    [0, p.roof, 0, p.roof + LIP],
    [
      [0, "rgba(255,255,255,.62)"],
      [0.1, "rgba(255,255,255,.2)"],
      [0.82, black(0.1)],
      [1, black(0.5)],
    ],
  );
  pen.fillRect(box.x, p.roof, box.w, LIP);
  pen.fillStyle = ramp(
    pen,
    [0, p.roof + LIP, 0, p.roof + LIP + 40],
    [
      [0, black(0.78)],
      [0.25, black(0.4)],
      [1, black(0)],
    ],
  );
  pen.fillRect(box.x, p.roof + LIP, box.w, 40);
  for (const [a, b] of [
    [p.x0, p.x0 + 22],
    [p.x1, p.x1 - 22],
  ]) {
    pen.fillStyle = ramp(
      pen,
      [a, 0, b, 0],
      [
        [0, black(0.42)],
        [1, black(0)],
      ],
    );
    pen.fillRect(box.x, p.roof, box.w, box.h);
  }
  // The downpipe runs along the left corner, clear of the names.
  const pipe = p.x0 + 9;
  soft(pen, { x: pipe + 6, y: p.roof + LIP, w: 11, h: box.h }, 5, black(0.7));
  pen.fillStyle = ramp(
    pen,
    [pipe, 0, pipe + 12, 0],
    [
      [0, "#77736e"],
      [0.28, "#f1ede7"],
      [0.6, "#a39f99"],
      [1, "#4b4845"],
    ],
  );
  pen.fillRect(pipe, p.roof + LIP, 12, box.h);
  for (let y = p.top + 30; y < p.vh; y += 2 * p.cellH) {
    pen.fillStyle = "#4a4744";
    pen.fillRect(pipe - 3, y, 18, 7);
  }

  for (let row = 0; row < p.rows; row++)
    for (let col = 0; col < p.cols; col++) {
      const o = windowAt(p, row, col);
      soft(
        pen,
        { x: o.x + 4, y: o.y + o.h + 12, w: o.w + 12, h: 13 },
        8,
        black(0.72),
      );
      if (cells[row][col] === undefined) shutter(pen, o, row * 7 + col);
    }

  // Where the floors end, the wall stands on a base of stone.
  const base = p.ground ? p.vh - 92 : p.foot + 4;
  pen.fillStyle = ramp(
    pen,
    [0, base, 0, base + 46],
    [
      [0, "rgba(255,255,255,.5)"],
      [0.06, "rgba(255,255,255,.08)"],
      [0.14, black(0.42)],
      [1, black(0.52)],
    ],
  );
  pen.fillRect(p.x0, base, box.w, p.vh + 60 - base);
  if (p.ground) entrance(pen, p, black);
  return { canvas: pen.canvas, box };
}

/** A month that has not come yet: the roller shutter is down. */
function shutter(pen: Pen, o: Box, seed: number) {
  pen.save();
  pen.beginPath();
  pen.rect(o.x, o.y, o.w, o.h);
  pen.clip();
  const count = Math.max(5, Math.round(o.h / 9.4));
  const step = o.h / count;
  for (let k = 0; k < count; k++) {
    const y = o.y + k * step;
    const tone = (v: number) => {
      const c = v * (0.94 + 0.09 * hash(seed, k));
      return `rgb(${c.toFixed(0)},${(c * 0.985).toFixed(0)},${(c * 0.965).toFixed(0)})`;
    };
    pen.fillStyle = ramp(
      pen,
      [0, y, 0, y + step],
      [
        [0, tone(112)],
        [0.16, tone(206)],
        [0.5, tone(164)],
        [0.84, tone(112)],
        [0.89, tone(28)],
        [1, tone(34)],
      ],
    );
    pen.fillRect(o.x, y, o.w, step + 0.6);
  }
  pen.fillStyle = "rgba(20,18,17,.72)";
  pen.fillRect(o.x, o.y, 5, o.h);
  pen.fillRect(o.x + o.w - 5, o.y, 5, o.h);
  pen.fillStyle = ramp(
    pen,
    [0, o.y, 0, o.y + 30],
    [
      [0, "rgba(6,5,4,.86)"],
      [0.5, "rgba(6,5,4,.34)"],
      [1, "rgba(6,5,4,0)"],
    ],
  );
  pen.fillRect(o.x, o.y, o.w, 30);
  pen.fillStyle = ramp(
    pen,
    [o.x, 0, o.x + 18, 0],
    [
      [0, "rgba(6,5,4,.6)"],
      [1, "rgba(6,5,4,0)"],
    ],
  );
  pen.fillRect(o.x, o.y, 18, o.h);
  pen.restore();
}

export const KERB = 40;
/** The front door: where it stands, and the lantern beside it. */
export const doorOf = (p: Plan) => {
  const room = p.vh - KERB - p.foot;
  const h = Math.min(room - 46, clamp(room * 0.46, 232, 300));
  const w = h * 0.56;
  const x = mix(p.x0, p.x1, 0.7) - w / 2;
  const y = p.vh - KERB - h;
  return { x, y, w, h, lamp: [x - 54, y + h * 0.24] as [number, number] };
};

function entrance(pen: Pen, p: Plan, black: (alpha: number) => string) {
  const d = doorOf(p);
  // Frame, leaf, two panels and a window above
  soft(
    pen,
    { x: d.x - 12, y: d.y - 12, w: d.w + 34, h: d.h + 12 },
    7,
    black(0.6),
  );
  pen.fillStyle = "#d5d0c9";
  pen.fillRect(d.x - 14, d.y - 14, d.w + 28, d.h + 14);
  pen.fillStyle = "rgba(255,255,255,.5)";
  pen.fillRect(d.x - 14, d.y - 14, d.w + 28, 2);
  pen.fillStyle = "#3c3835";
  pen.fillRect(d.x, d.y, d.w, d.h);
  const light = d.h * 0.17;
  pen.fillStyle = "#6c6762";
  pen.fillRect(d.x + 7, d.y + 7, d.w - 14, light - 7);
  pen.fillStyle = "#57514c";
  pen.fillRect(d.x + 4, d.y + light + 6, d.w - 8, d.h - light - 6);
  const panel = (y: number, h: number) => {
    const [x, w] = [d.x + 20, d.w - 40];
    pen.fillStyle = "rgba(10,8,7,.7)";
    pen.fillRect(x, y, w, h);
    pen.fillStyle = "rgba(255,255,255,.2)";
    pen.fillRect(x, y + h - 2, w, 2);
    pen.fillStyle = "#49443f";
    pen.fillRect(x + 3, y + 3, w - 5, h - 5);
  };
  const rest = d.h - light;
  panel(d.y + light + rest * 0.1, rest * 0.46);
  panel(d.y + light + rest * 0.66, rest * 0.25);
  pen.fillStyle = "#e6ddcf";
  pen.beginPath();
  pen.arc(d.x + d.w - 12, d.y + light + rest * 0.6, 4.4, 0, 7);
  pen.fill();
  pen.fillStyle = ramp(
    pen,
    [0, d.y, 0, d.y + 26],
    [
      [0, black(0.75)],
      [1, black(0)],
    ],
  );
  pen.fillRect(d.x, d.y, d.w, 26);
  // One bell for every floor
  const bell = { x: d.x + d.w + 40, y: d.y + d.h * 0.34, w: 36 };
  const gap = 12;
  const tall = p.rows * gap + 12;
  soft(
    pen,
    { x: bell.x + 2, y: bell.y + 3, w: bell.w, h: tall },
    3,
    black(0.7),
  );
  pen.fillStyle = ramp(
    pen,
    [bell.x, bell.y, bell.x + bell.w, bell.y + tall],
    [
      [0, "#f3eee6"],
      [0.5, "#aaa49b"],
      [1, "#d8d2c8"],
    ],
  );
  pen.fillRect(bell.x, bell.y, bell.w, tall);
  for (let k = 0; k < p.rows; k++) {
    const y = bell.y + 12 + k * gap;
    pen.fillStyle = "#4b4642";
    pen.fillRect(bell.x + 6, y - 2.5, 15, 5);
    pen.beginPath();
    pen.arc(bell.x + 28, y, 2.9, 0, 7);
    pen.fill();
  }
  // Doorstep and pavement
  const y = p.vh - KERB;
  pen.fillStyle = "#e5e0d8";
  pen.fillRect(d.x - 30, y - 12, d.w + 60, 12);
  pen.fillStyle = "rgba(10,8,7,.55)";
  pen.fillRect(d.x - 30, y - 3, d.w + 60, 3);
  pen.fillStyle = ramp(
    pen,
    [0, y, 0, p.vh + 40],
    [
      [0, "#4f4b47"],
      [0.12, "#a39d95"],
      [1, "#c2bcb3"],
    ],
  );
  pen.fillRect(p.x0, y, p.x1 - p.x0, 90);
}

/** Night or dusk, and a few roofs far away where the house leaves room for them. */
export function paintSky(pen: Pen, p: Plan, dark: boolean) {
  const { vw, vh } = p;
  const line = clamp(p.roof / vh, 0.06, 0.62);
  const tones = dark
    ? ["#131314", "#3d3b3a", "#64605c", "#34322f"]
    : ["#6f6e70", "#9a9793", "#c9c0b4", "#96908a"];
  pen.fillStyle = ramp(
    pen,
    [0, 0, 0, vh],
    [
      [0, tones[0]],
      [line * 0.66, tones[1]],
      [clamp(line + 0.14), tones[2]],
      [1, tones[3]],
    ],
  );
  pen.fillRect(0, 0, vw, vh);
  const roofs: [number, number, number, string][] = [];
  const far = dark ? "#45423f" : "#8f8983";
  const near = dark ? "#2b2927" : "#736e69";
  for (let k = 0; k < 14; k++) {
    const back = k % 2 === 0;
    const w = mix(90, 210, hash(k, 3));
    roofs.push([
      ((k + 0.6 * hash(k, 5)) / 14) * (vw + 200) - 120,
      vh * (back ? 0.36 : 0.24) * (0.72 + 0.5 * hash(k, 7)),
      w,
      back ? far : near,
    ]);
  }
  for (const layer of [far, near])
    for (const [x, h, w, tone] of roofs)
      if (tone === layer) {
        pen.fillStyle = tone;
        pen.fillRect(x, vh - h, w, h);
        pen.fillRect(x + w * 0.2, vh - h - 15, 13, 15);
      }
  const dots = pen.createPattern(grain(), "repeat");
  if (dots) {
    pen.fillStyle = dots;
    pen.fillRect(0, 0, vw, vh);
  }
}

/** The blind of one window with the lamp on, and the same one in the dark. */
export interface Pane {
  lit: HTMLCanvasElement;
  halo?: HTMLCanvasElement;
}
/** How far the halo of a window reaches beyond it. */
export const HALO = 84;

const blind = (
  pen: Pen,
  w: number,
  h: number,
  seed: number,
  color: (share: number) => V3,
  lit: boolean,
  level: number,
) => {
  const frame = 5;
  const gap = 1.5 + 1.3 * hash(seed, 1);
  const hem = 5 + 4 * hash(seed, 2);
  const box = {
    x: frame + gap,
    y: 0,
    w: w - 2 * (frame + gap),
    h: h - frame - hem,
  };
  // The lamp itself shows in the gaps beside the blind.
  pen.fillStyle = css(color(1.75));
  pen.fillRect(0, 0, w, h);
  pen.save();
  pen.beginPath();
  pen.rect(box.x, box.y, box.w, box.h);
  pen.clip();
  const lx = w * 0.5;
  const ly = h * level;
  const reach = Math.max(lx, w - lx) * 1.04;
  const flat = clamp((h * 1.05) / reach, 0.5, 1.5);
  pen.translate(lx, ly);
  pen.scale(1, flat);
  const g = pen.createRadialGradient(0, 0, 0, 0, 0, reach);
  for (const [at, share] of [
    [0, 1.42],
    [0.16, 1.37],
    [0.36, 1.2],
    [0.58, 0.97],
    [0.8, 0.75],
    [1, 0.6],
  ])
    g.addColorStop(at, css(color(share)));
  pen.fillStyle = g;
  pen.fillRect(-lx, -ly / flat, w, h / flat);
  pen.scale(1, 1 / flat);
  pen.translate(-lx, -ly);
  // Threads, and the cloth hangs in soft waves.
  for (let x = box.x, k = 0; x < box.x + box.w; x += 1.5, k++) {
    const t = hash(k, seed + 50) - 0.5;
    pen.fillStyle =
      t > 0
        ? `rgba(255,${lit ? 220 : 255},${lit ? 170 : 255},${(t * (lit ? 0.09 : 0.03)).toFixed(3)})`
        : `rgba(10,2,0,${(-t * 0.24).toFixed(3)})`;
    pen.fillRect(x, 0, 1.5, h);
  }
  for (let y = 0, k = 0; y < h; y += 2, k++) {
    pen.fillStyle = `rgba(10,2,0,${(0.07 * hash(k, seed + 90)).toFixed(3)})`;
    pen.fillRect(0, y, w, 1);
  }
  // Every cloth loses the same amount of light on average, so that only the value decides how bright a window is.
  const folds = Array.from({ length: 10 }, (_, k) => hash(seed + 31, k));
  const even = folds.reduce((sum, v) => sum + v, 0) / folds.length;
  const wave = pen.createLinearGradient(box.x, 0, box.x + box.w, 0);
  folds.forEach((v, k) => {
    const alpha = Math.max(0, 0.06 + 0.12 * (v - even));
    wave.addColorStop(k / 9, `rgba(10,2,0,${alpha.toFixed(3)})`);
  });
  pen.fillStyle = wave;
  pen.fillRect(0, 0, w, h);
  // Hem
  pen.fillStyle = "rgba(10,2,0,.2)";
  pen.fillRect(box.x, box.h - 9, box.w, 1);
  pen.fillStyle = css(times(color(0.5), 0.5));
  pen.fillRect(box.x, box.h - 3.5, box.w, 3.5);
  pen.restore();
  const wood = plus(times(color(0.6), 0.09), [0.0075, 0.007, 0.0067]);
  pen.fillStyle = css(wood);
  pen.fillRect(0, 0, frame, h);
  pen.fillRect(w - frame, 0, frame, h);
  pen.fillRect(0, h - frame, w, frame);
  pen.fillRect(0, 0, w, 3);
  pen.fillStyle = css(plus(times(color(1), 0.5), [0.01, 0.01, 0.01]));
  pen.fillRect(frame, h - frame, w - 2 * frame, 0.9);
};

/** The color of a blind nobody has lit, from the light of the street. */
const cloth = (dark: boolean): V3 =>
  dark ? [0.0068, 0.0063, 0.006] : [0.021, 0.0192, 0.0178];

export function paintPanes(
  p: Plan,
  cells: Cells,
  glow: Glow,
  dark: boolean,
  density: number,
) {
  const { w, h } = p.open;
  const res = Math.min(
    2.2 * density,
    Math.sqrt(1.6e7 / (w * h * p.rows * p.cols)),
  );
  const make = (
    seed: number,
    color: (share: number) => V3,
    lit: boolean,
  ): HTMLCanvasElement => {
    const pen = sheet(w * res, h * res);
    pen.scale(pen.canvas.width / w, pen.canvas.height / h);
    blind(pen, w, h, seed, color, lit, p.level);
    return pen.canvas;
  };
  const off = cloth(dark);
  const unlit = make(
    3,
    (share) => times(off, share > 1.5 ? 0.6 : share),
    false,
  );
  const panes = cells.map((row, i) =>
    row.map((percent, j): Pane | undefined => {
      if (!percent) return undefined;
      const power = lampOf(percent);
      const lit = make(
        i * 13 + j * 5,
        (share) => plus(glow(power * share), times(off, 0.35)),
        true,
      );
      if (power < 0.1) return { lit };
      const pen = sheet((w + 2 * HALO) * 0.3, (h + 2 * HALO) * 0.3);
      pen.scale(0.3, 0.3);
      for (const [blur, share] of [
        [13, 0.3],
        [34, 0.26],
      ])
        soft(
          pen,
          { x: HALO, y: HALO, w, h },
          blur,
          css(glow(Math.min(1, power)), share * Math.min(1, power)),
        );
      return { lit, halo: pen.canvas };
    }),
  );
  return { unlit, panes };
}

/** Numbers are dark in front of a bright blind and light in front of a dim one, whichever reads better. */
export const darkInk = (glow: Glow, percent: number) =>
  brightness(glow(lampOf(percent) * 1.1)) > 0.178;

const STEP = 7;
/** How much light falls on the wall: from the street, and from every window on its own. */
export interface Lights {
  box: Box;
  pen: Pen;
  image: ImageData;
  base: Float32Array;
  sum: Float32Array;
  windows: {
    row: number;
    col: number;
    color: V3;
    /** First column and row of the patch it reaches, its width, and the light in it. */
    i: number;
    j: number;
    across: number;
    share: Float32Array;
  }[];
}

/** The light of the street and the sky at one point of the wall. */
export function streetLight(p: Plan, dark: boolean) {
  const lamp: [number, number] = p.ground
    ? doorOf(p).lamp
    : [p.x1 + 70, p.vh + 40];
  const wide = p.ground ? 300 : 620;
  return (x: number, y: number) => {
    const d = Math.hypot(x - lamp[0], (y - lamp[1]) * 1.1);
    const pool = Math.exp(-((d / wide) ** 1.4));
    const near = p.ground ? 0.34 * Math.exp(-((d / 90) ** 1.5)) : 0;
    const sky = clamp((x - p.x0) / (p.x1 - p.x0));
    return dark
      ? 0.036 + 0.014 * sky + (p.ground ? 0.14 : 0.22) * pool + near
      : 0.34 + 0.05 * sky + 0.13 * pool + near * 0.4;
  };
}

export function makeLights(
  p: Plan,
  cells: Cells,
  glow: Glow,
  dark: boolean,
): Lights {
  const box = { x: p.x0, y: p.roof, w: p.x1 - p.x0, h: p.vh - p.roof + 40 };
  const across = Math.ceil(box.w / STEP) + 1;
  const down = Math.ceil(box.h / STEP) + 1;
  const pen = sheet(across, down);
  const base = new Float32Array(across * down * 3);
  const street = streetLight(p, dark);
  const tint = dark ? [1, 0.965, 0.925] : [1, 0.975, 0.945];
  for (let j = 0, at = 0; j < down; j++)
    for (let i = 0; i < across; i++, at += 3) {
      const light = street(box.x + i * STEP, box.y + j * STEP);
      base.set([light * tint[0], light * tint[1], light * tint[2]], at);
    }
  const windows: Lights["windows"] = [];
  const far = 250;
  cells.forEach((line, row) => {
    line.forEach((percent, col) => {
      if (!percent) return;
      const o = windowAt(p, row, col);
      const power = lampOf(percent);
      const i0 = Math.max(0, Math.floor((o.x - far - box.x) / STEP));
      const j0 = Math.max(0, Math.floor((o.y - far - box.y) / STEP));
      const i1 = Math.min(
        across - 1,
        Math.ceil((o.x + o.w + far - box.x) / STEP),
      );
      const j1 = Math.min(
        down - 1,
        Math.ceil((o.y + o.h + far - box.y) / STEP),
      );
      const wide = i1 - i0 + 1;
      const share = new Float32Array(wide * (j1 - j0 + 1));
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const x = box.x + i * STEP;
          const y = box.y + j * STEP;
          const dx = Math.max(o.x - x, 0, x - o.x - o.w);
          const dy = Math.max(o.y - y, 0, y - o.y - o.h);
          const d = Math.hypot(dx, dy);
          const fade = clamp((far - d) / 60);
          // The sill keeps the light from the wall right below it.
          const shade =
            dy > 0 && y > o.y
              ? 1 - 0.72 * Math.exp(-dy / 34) * clamp(1 - dx / 30)
              : 1;
          share[(j - j0) * wide + i - i0] =
            fade *
            shade *
            (0.86 * Math.exp(-d / 12) +
              0.3 * Math.exp(-d / 40) +
              0.042 * Math.exp(-d / 120));
        }
      // Light on a wall is deeper in color than the lamp it comes from.
      const tone = glow(Math.min(1, power));
      const color = times(
        dark
          ? blend(tone, glow(0.55 * Math.min(1, power)), 0.35)
          : times(blend(glow(1), glow(1.7), 0.5), Math.min(1, power)),
        (dark ? 0.9 : 0.66) * Math.max(1, power) ** 0.5,
      );
      windows.push({ row, col, color, i: i0, j: j0, across: wide, share });
    });
  });
  return {
    box,
    pen,
    image: pen.createImageData(across, down),
    base,
    sum: new Float32Array(across * down * 3),
    windows,
  };
}

const TABLE = Array.from({ length: 2049 }, (_, i) => toSrgb((i / 2048) ** 2));

/** Adds up the lamps as strongly as each is on right now. */
export function shine(lights: Lights, on: number[][], dark: boolean) {
  const { base, sum, image, windows, pen } = lights;
  const across = image.width;
  sum.set(base);
  for (const { row, col, color, i, j, across: wide, share } of windows) {
    const power = on[row][col];
    if (power <= 0) continue;
    const [r, g, b] = times(color, power);
    const strong = Math.max(r, g, b);
    for (let k = 0, line = j; k < share.length; line++)
      for (
        let at = (line * across + i) * 3, end = k + wide;
        k < end;
        k++, at += 3
      ) {
        const s = share[k];
        // At dusk the eye settles on the lamp, and the gray next to it loses. Otherwise orange on gray turns pink.
        const rest = dark ? 1 : 1 - 0.55 * Math.min(1, s * strong);
        sum[at] = sum[at] * rest + s * r;
        sum[at + 1] = sum[at + 1] * rest + s * g;
        sum[at + 2] = sum[at + 2] * rest + s * b;
      }
  }
  const { data } = image;
  for (let o = 0, at = 0; at < sum.length; o += 4, at += 3) {
    data[o] = TABLE[Math.min(2048, Math.sqrt(sum[at]) * 2048) | 0];
    data[o + 1] = TABLE[Math.min(2048, Math.sqrt(sum[at + 1]) * 2048) | 0];
    data[o + 2] = TABLE[Math.min(2048, Math.sqrt(sum[at + 2]) * 2048) | 0];
    data[o + 3] = 255;
  }
  pen.putImageData(image, 0, 0);
}
