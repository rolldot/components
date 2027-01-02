import type { Dial } from "./count";
import { CAP, type Plan, ROUND } from "./plan";
import { pen } from "./print";

/** Canvas rounds small type, so everything is set a thousand times as large. */
const K = 1000;
export type Font = (size: number) => string;
/** One page: its size in units of the counter, and what is drawn on it. White is ink, y points down. `words` may hold signs with colours of their own. */
export type Page = {
  w: number;
  h: number;
  words?: boolean;
  draw: (c: CanvasRenderingContext2D) => void;
};

export const printTo = (
  canvas: HTMLCanvasElement,
  { w, h, words, draw }: Page,
) => {
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c) throw new Error("This browser has no canvas to print on.");
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.globalCompositeOperation = "source-over";
  c.setTransform(
    canvas.width / (w * K),
    0,
    0,
    canvas.height / (h * K),
    canvas.width / 2,
    canvas.height / 2,
  );
  c.fillStyle = c.strokeStyle = "#fff";
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  draw(c);
  if (words) {
    // An emoji is pressed into the tape like a letter: its shape all over, and what is dark in it a little less.
    const picture = c.getImageData(0, 0, canvas.width, canvas.height);
    const d = picture.data;
    for (let k = 0; k < d.length; k += 4) {
      const ink =
        (d[k + 3] ?? 0) *
        (0.45 +
          (0.55 * Math.max(d[k] ?? 0, d[k + 1] ?? 0, d[k + 2] ?? 0)) / 255);
      d[k] = d[k + 1] = d[k + 2] = ink;
      d[k + 3] = 255;
    }
    c.putImageData(picture, 0, 0);
    return;
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = "destination-over";
  c.fillStyle = "#000";
  c.fillRect(0, 0, canvas.width, canvas.height);
};

const inkOf = (
  c: CanvasRenderingContext2D,
  font: Font,
  text: string,
  size: number,
  loose = 0,
) => {
  c.font = font(size * K);
  c.letterSpacing = `${loose * size * K}px`;
  const m = c.measureText(text);
  return {
    left: m.actualBoundingBoxLeft / K,
    right: m.actualBoundingBoxRight / K,
    up: m.actualBoundingBoxAscent / K,
    down: m.actualBoundingBoxDescent / K,
  };
};
/** Sets a text so that its ink is in the middle, standing on the line `y`. */
const middle = (
  c: CanvasRenderingContext2D,
  font: Font,
  text: string,
  y: number,
  size: number,
  loose = 0,
) => {
  const { left, right } = inkOf(c, font, text, size, loose);
  c.fillText(text, ((left - right) / 2) * K, y * K);
};

/** The ten figures and the separator, each on a square as large as the type. A broad typeface is set smaller, so that no figure touches the edge of its ring. */
export const figurePages = (dial: Dial, plan: Plan, font: Font): Page[] => {
  const wide = Math.max(
    ...Array.from("0123456789", (n) => {
      const b = inkOf(pen(), font, n, 1);
      return b.left + b.right;
    }),
  );
  const size = Math.min(1, 0.92 / plan.figure / wide);
  return [...Array.from("0123456789"), dial.mark].map((text) => ({
    w: 1,
    h: 1,
    draw: (c) => {
      if (text) middle(c, font, text, (CAP / 2) * size, size);
    },
  }));
};

const LOOSE = 0.02;
/** From one line to the next, and how high a tape with one line is, both measured in the type size. */
const [LEAD, TAPE] = [1.16, 1.42];
/** A text that would have to be set smaller than this part of its usual size goes on two lines. The small line below does so sooner. */
const SMALL = { label: 0.6, sublabel: 0.75 };
/** Two lines are set a little smaller than one, so that the tape stays a label. */
const PAIR = 0.8;
/** The corners of a tape stay on this part of the housing, the edge of it runs round. */
const FLAT = 0.9;
/** So far from the middle of a screw a tape ends. */
const CLEAR = 0.34;
/** The lines, their type size, the tape they need, and how high its middle lies on the housing. */
export type Setting = {
  lines: string[];
  size: number;
  w: number;
  h: number;
  y: number;
};
/** How large a text can be set, on one line or, where that gets small and there is a space, on two. `under` is where the tape has to end above. */
export const settingFor = (
  text: string,
  plan: Plan,
  name: "label" | "sublabel",
  under: number,
  wide: (line: string) => number,
): Setting | null => {
  if (!text) return null;
  const room = name === "label" ? plan.label : plan.line;
  /** As large as it goes, up to `size`: as wide as the housing has room for, with every corner on it, and clear of the screws. */
  const set = (lines: string[], size: number): Setting => {
    const most = Math.max(...lines.map(wide));
    for (let s = Math.min(size, room.wide / most); ; s *= 0.98) {
      const [w, h] = [
        most * s + s * 1.1,
        s * (TAPE + LEAD * (lines.length - 1)),
      ];
      const y = Math.min(room.y, under - h / 2);
      const far = Math.max(y + h / 2, h / 2 - y);
      const free =
        w / 2 < plan.screw.x - CLEAR ||
        y + h / 2 < plan.screw.y - CLEAR ||
        y - h / 2 > plan.screw.y + CLEAR;
      if (
        s < room.least ||
        (free && (w / 2 / plan.a) ** ROUND + (far / plan.b) ** ROUND < FLAT)
      )
        return { lines, size: s, w, h, y };
    }
  };
  let best = set([text], room.size);
  if (best.size < room.size * SMALL[name]) {
    // Broken where the longer half is as short as it gets.
    const words = text.split(" ");
    const pairs = words
      .slice(1)
      .map((_, k) => [
        words.slice(0, k + 1).join(" "),
        words.slice(k + 1).join(" "),
      ]);
    const long = pairs.map((pair) => Math.max(...pair.map(wide)));
    const pair = pairs[long.indexOf(Math.min(...long))];
    const two = pair && set(pair, room.size * PAIR);
    if (two && two.size > best.size) best = two;
  }
  if (best.size < room.least)
    throw new Error(
      `the ${name} ${JSON.stringify(text)} is too long for the housing. Make it shorter${text.includes(" ") ? "" : ", or give it a space to break at"}.`,
    );
  return best;
};
/** How wide a line is at a type size of 1. */
export const widthIn = (font: Font) => (line: string) => {
  const { left, right } = inkOf(pen(), font, line, 1, LOOSE);
  return left + right;
};
/** Capitals stand in the middle of the tape, with room for a ring above them and for a tail below. */
export const tapePage = ({ lines, size, w, h }: Setting, font: Font): Page => ({
  w,
  h,
  words: true,
  draw: (c) => {
    lines.forEach((line, k) => {
      middle(
        c,
        font,
        line,
        (size * CAP) / 2 + (k - (lines.length - 1) / 2) * LEAD * size,
        size,
        LOOSE,
      );
    });
  },
});

/** The print of a thumb: ridges that run round a middle, broken here and there. */
export const thumbPage = (): Page => ({
  w: 1,
  h: 1,
  draw: (c) => {
    c.lineCap = "round";
    for (let k = 0; k < 15; k++) {
      const r = 40 + k * 31;
      c.lineWidth = 13;
      for (let i = 0; i < 9; i++) {
        const [a, long] = [
          i * 0.698 + k * 1.31,
          0.42 + 0.2 * Math.sin(k * 5.1 + i * 2.7),
        ];
        // Pressed hardest in the middle.
        c.globalAlpha =
          Math.max(0, 0.85 - (k / 15) ** 2) *
          (0.55 + 0.45 * Math.sin(k * 3.7 + i * 1.9) ** 2);
        c.beginPath();
        c.ellipse(30 * Math.sin(k), 0, r * 0.82, r * 1.02, 0.15, a, a + long);
        c.stroke();
      }
    }
  },
});
