/** The lettering of the plates, kept as distances to the edge of every letter: sharp from far away and right in front of the lens. */
import type { Size } from "./layout";
import { distancesOf, type Steps, sheet } from "./map";
import type { Ink } from "./relief";

/** Pixels of the ink picture per plate unit. */
const PX = 1150;
const NAME = 0.09;
const NOTE = 0.061;
const PAD = { x: 0.036, top: 0.03, bottom: 0.032 };
const LEAD = 0.092;
const MOST = 0.86;
const RANGE = 24;

export type Lines = { name: string; note: string };
export type Lettering = { ink: Ink; sizes: Size[] };

export const letter = function* (
  rows: readonly Lines[],
  family: string,
  weight: number,
  mono: string,
): Steps<Lettering> {
  const c = sheet(1, 1);
  const { canvas } = c;
  const set = (note: boolean, size: number) => {
    const px = size * PX;
    c.font = note
      ? `500 ${px.toFixed(1)}px ${mono}`
      : `${weight} ${px.toFixed(1)}px ${family}`;
    c.letterSpacing = `${((note ? -0.01 : -0.02) * px).toFixed(2)}px`;
  };
  const widthOf = (text: string, note: boolean, size: number) => {
    set(note, size);
    return c.measureText(text).width / PX;
  };
  /** One line, or two when the text is longer than a plate should be, or smaller when it cannot be broken. */
  const fit = (text: string, note: boolean, size: number) => {
    const whole = widthOf(text, note, size);
    if (whole <= MOST) return { lines: [text], size, w: whole };
    const words = text.split(" ");
    let best = { lines: [text], size, w: whole };
    for (let i = 1; i < words.length; i++) {
      const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
      const w = Math.max(...lines.map((l) => widthOf(l, note, size)));
      if (w < best.w) best = { lines, size, w };
    }
    const k = Math.min(1, MOST / best.w);
    return { lines: best.lines, size: size * k, w: best.w * k };
  };
  const plates = rows.map(({ name, note }) => {
    const a = fit(name, false, NAME);
    const b = note ? fit(note, true, NOTE) : null;
    const w = Math.max(a.w, b?.w ?? 0, 0.06) + PAD.x * 2;
    const h =
      PAD.top +
      a.lines.length * LEAD * (a.size / NAME) +
      (b ? b.lines.length * b.size * 1.12 + 0.006 : -0.002) +
      PAD.bottom;
    return { a, b, w, h };
  });
  const gap = 8;
  canvas.width = Math.ceil(Math.max(...plates.map((p) => p.w)) * PX);
  canvas.height = plates.reduce((s, p) => s + Math.ceil(p.h * PX) + gap, 0);
  c.fillStyle = "#000";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = "#fff";
  c.textBaseline = "alphabetic";
  let y = 0;
  const at = plates.map((p): Ink["at"][number] => {
    let line = y + PAD.top * PX;
    for (const text of p.a.lines) {
      set(false, p.a.size);
      c.fillText(text, PAD.x * PX, line + p.a.size * PX * 0.8);
      line += LEAD * (p.a.size / NAME) * PX;
    }
    line += 0.006 * PX;
    for (const text of p.b?.lines ?? []) {
      set(true, p.b?.size ?? NOTE);
      c.fillText(
        text,
        (PAD.x + 0.002) * PX,
        line + (p.b?.size ?? NOTE) * PX * 0.84,
      );
      line += (p.b?.size ?? NOTE) * PX * 1.12;
    }
    const from = y;
    y += Math.ceil(p.h * PX) + gap;
    return [
      0,
      from / canvas.height,
      (p.w * PX) / canvas.width,
      (p.h * PX) / canvas.height,
    ];
  });
  const d = yield* distancesOf(c);
  const data = new Uint8Array(d.length);
  for (let i = 0; i < d.length; i++)
    data[i] = Math.max(0, Math.min(255, (d[i] / RANGE + 0.5) * 255));
  return {
    ink: { w: canvas.width, h: canvas.height, data, range: RANGE / PX, at },
    sizes: plates.map(({ w, h }) => ({ w, h })),
  };
};
