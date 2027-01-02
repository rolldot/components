import type { Page } from "./film";
import { inkOf, whiten } from "./letters";
import { type Plan, placeOf, spot } from "./plan";

type Font = (size: number) => string;
type Pen = CanvasRenderingContext2D;
export type Printed = Page & { draw: (c: Pen) => void };

/** Dots of a page: its lines run along the longer side. */
export const PAGE = [4096, 512] as const;
/** Letters are drawn this much larger than on the wall, because a canvas sets small type badly. */
const K = 1000;

/** Sets a line of type. `x` is where its ink begins, has its middle or ends. */
const write = (
  c: Pen,
  font: Font,
  text: string,
  x: number,
  y: number,
  size: number,
  hold: "left" | "middle" | "right",
  tight: number,
) => {
  const ink = inkOf(text, font, tight);
  c.font = font(size * K);
  c.letterSpacing = `${tight * size * K}px`;
  c.fontKerning = "normal";
  const from =
    hold === "left"
      ? x - ink.left * size
      : hold === "right"
        ? x - ink.right * size
        : x - ((ink.left + ink.right) / 2) * size;
  c.fillText(text, from * K, -y * K);
};
const stroke = (
  c: Pen,
  [x0, y0]: readonly [number, number],
  [x1, y1]: readonly [number, number],
  w: number,
) => {
  c.lineWidth = w * K;
  c.strokeStyle = "#fff";
  c.beginPath();
  c.moveTo(x0 * K, -y0 * K);
  c.lineTo(x1 * K, -y1 * K);
  c.stroke();
};

/** Clears the canvas and turns it so that everything is drawn in units of the wall. */
export const paintPage = (canvas: HTMLCanvasElement, page: Printed) => {
  const [w, h] = PAGE;
  [canvas.width, canvas.height] = [w, h];
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c) throw new Error("This browser has no canvas to print on.");
  const [cx, cy, hw, hh] = page.at;
  const [ux, uy, vx, vy] = page.axes;
  const [kx, ky] = [w / (2 * hw * K), h / (2 * hh * K)];
  c.setTransform(
    ux * kx,
    -vx * ky,
    -uy * kx,
    vy * ky,
    w / 2 - (ux * cx + uy * cy) * K * kx,
    h / 2 + (vx * cx + vy * cy) * K * ky,
  );
  c.fillStyle = "#fff";
  page.draw(c);
  whiten(c);
};

export type Title = { lines: string[]; size: number; top: number };
/** The title above the stripe: in one line if that stays large, in two if not. */
export const titleFor = (p: Plan, title: string, font: Font): Title => {
  const text = title.trim().replace(/\s+/g, " ");
  if (!text) return { lines: [], size: 0, top: 0 };
  const width = p.shape === "tall" ? 2 * p.half : p.long;
  const best = p.shape === "tall" ? 1.16 : p.shape === "square" ? 0.92 : 0.98;
  const wide = (line: string) => {
    const ink = inkOf(line, font, -0.025);
    return ink.right - ink.left;
  };
  const one = Math.min(best, width / wide(text));
  const words = text.split(" ");
  let two = { lines: [text], size: one };
  if (one < best * (p.shape === "tall" ? 0.99 : 0.72))
    for (let k = 1; k < words.length; k++) {
      const lines = [words.slice(0, k).join(" "), words.slice(k).join(" ")];
      const size = Math.min(best, width / Math.max(...lines.map(wide)));
      if (size > two.size * 1.12 || (two.lines.length > 1 && size > two.size))
        two = { lines, size };
    }
  return { ...two, top: 0 };
};

const LINE = 1.16;
/** Everything printed on the wall, and how far it reaches over and under the middle. */
export type Sheet = { pages: Printed[]; top: number; low: number };
/** The two pages on the wall: the title, and the scale with its marks. */
export const pagesFor = (
  p: Plan,
  title: Title,
  scale: boolean,
  marks: readonly number[],
  stretched: boolean,
  font: Font,
): Sheet => {
  const tall = p.shape === "tall";
  const left = tall ? -p.half : -p.long / 2;
  const edge = tall ? p.long / 2 : p.half;
  const gap = tall ? 0.72 : 0.6;
  const n = title.lines.length;
  const high = n ? gap + title.size * (0.74 + (n - 1) * LINE) : 0;
  const width = tall ? 2 * p.half : p.long;
  const half = Math.max((title.size * (n * LINE + 0.6)) / 2, 0.5);
  const base = edge + gap;
  const heads: Printed = {
    at: [
      left + width / 2,
      base + title.size * (((n - 1) * LINE + 0.5) / 2),
      width / 2 + 0.3,
      half,
    ],
    axes: [1, 0, 0, 1],
    draw: (c) =>
      title.lines.forEach((line, k) => {
        const y = base + (n - 1 - k) * LINE * title.size;
        write(c, font, line, left, y, title.size, "left", -0.025);
      }),
  };
  // The scale runs beside the stripe: under it, or left of it where it runs down.
  const deep = tall ? 2.1 : 1.5;
  const mid = spot(p, p.long / 2, -p.half - deep / 2);
  const size = tall ? 0.46 : 0.5;
  const ruler: Printed = {
    at: [mid[0], mid[1], p.long / 2 + 1, deep / 2],
    axes: tall ? [0, -1, 1, 0] : [1, 0, 0, 1],
    draw: (c) => {
      if (!scale) return;
      const tick = (at: number, long: number, w: number) => {
        const a = spot(p, at, -p.half - 0.26);
        const b = spot(p, at, -p.half - 0.26 - long);
        stroke(c, [a[0], a[1]], [b[0], b[1]], w);
      };
      const lines = stretched ? 99 : 100;
      const step = p.shape === "wide" ? 2.5 : 5;
      for (let k = 0; k * step <= lines + 1e-6; k++) {
        const at = k * step;
        if (stretched && 99 - at < 1.6) continue;
        if (!marks.includes(at)) tick(placeOf(p, at, stretched), 0.15, 0.018);
      }
      for (const m of marks) {
        const at = placeOf(p, m, stretched);
        tick(at, 0.3, 0.036);
        const text = m === 100 ? "100%" : String(m);
        if (tall) {
          const y = spot(p, at, 0)[1];
          write(
            c,
            font,
            text,
            -p.half - 0.68,
            y - size * 0.36,
            size,
            "right",
            0,
          );
        } else {
          const x = spot(p, at, 0)[0];
          const y = -p.half - 0.68 - size * 0.72;
          write(c, font, text, x, y, size, m ? "middle" : "left", 0);
        }
      }
    },
  };
  return {
    pages: [heads, ruler],
    top: edge + high,
    // The drip needs room as well, with or without a scale.
    low: !tall ? 1.1 : scale ? 1.9 : 0.2,
  };
};
