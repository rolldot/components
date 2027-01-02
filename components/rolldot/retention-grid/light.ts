import { clamp, mix, type V3 } from "./plan";

const lin = (c: number) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
export const toSrgb = (c: number) => {
  const x = clamp(c);
  return 255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);
};
export const css = (c: V3, alpha = 1) =>
  `rgba(${toSrgb(c[0]).toFixed(1)},${toSrgb(c[1]).toFixed(1)},${toSrgb(c[2]).toFixed(1)},${alpha})`;
export const times = (c: V3, k: number): V3 => [c[0] * k, c[1] * k, c[2] * k];
export const plus = (a: V3, b: V3): V3 => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];
export const blend = (a: V3, b: V3, t: number): V3 => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];
export const brightness = (c: V3) =>
  0.2126 * clamp(c[0]) + 0.7152 * clamp(c[1]) + 0.0722 * clamp(c[2]);

/** Any CSS color in linear light. */
export function readColor(color: string): V3 {
  const pen = document
    .createElement("canvas")
    .getContext("2d", { willReadFrequently: true });
  if (!pen) return [1, 0.098, 0.034];
  pen.canvas.width = pen.canvas.height = 1;
  pen.fillStyle = color;
  pen.fillRect(0, 0, 1, 1);
  const [r, g, b] = pen.getImageData(0, 0, 1, 1).data;
  return [lin(r / 255), lin(g / 255), lin(b / 255)];
}

/** How strong the lamp behind a blind is, 0 to about 1.35. It rises with every percent. */
export const lampOf = (percent: number) =>
  percent <= 0 ? 0 : 0.04 + 1.31 * (percent / 100) ** 2.25;

export type Glow = (power: number) => V3;
/**
 * The accent color as something that glows. At 1 it is the color itself. Below that it gets darker and deeper, like
 * embers. Above, it does not fade to white: the strongest part of the color stays, the second one follows, so orange
 * turns to amber and blue to a bright sky blue.
 */
export function makeGlow(accent: V3): Glow {
  const top = Math.max(...accent, 0.02);
  const order = [0, 1, 2].sort((a, b) => accent[b] - accent[a]);
  const hot: V3 = [0, 0, 0];
  hot[order[0]] = Math.max(top, 0.85);
  hot[order[1]] = Math.max((accent[order[1]] / top) ** 0.4, 0.08);
  hot[order[2]] = (accent[order[2]] / top) ** 0.82;
  const core = blend(hot, [1, 1, 1], 0.5);
  return (power) =>
    power <= 1
      ? (accent.map(
          (c) =>
            top * (c / top) ** (1 + 0.22 * (1 - power)) * Math.max(0, power),
        ) as V3)
      : power < 1.75
        ? blend(accent, hot, (power - 1) / 0.75)
        : blend(hot, core, clamp((power - 1.75) / 0.6));
}
