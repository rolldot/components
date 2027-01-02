import type { Lamp, Room } from "./film";
import { linear, luminance, mul, type V3 } from "./math";
import { groundOf, type Plan } from "./plan";

export type Theme = "light" | "dark";
export type Paint = {
  chrome: V3;
  steel: V3;
  dark: V3;
  tape: V3;
  enamel: V3;
  accent: V3;
  ground: V3;
  /** Enamel and painted row as bright as the light makes them. */
  shown: readonly [V3, V3];
};
export type Look = {
  lamp: Lamp;
  room: Room;
  table: { y: number; far: number; near: number; front: number; colour: V3 };
  inks: readonly [V3, V3, V3];
  paint: Paint;
  bloom: number;
  vignette: number;
};
/** Which of two inks reads better on a colour. */
const inkOn = (paint: V3, ...inks: [V3, V3]): V3 => {
  const [on, first, second] = [paint, ...inks].map(
    (c) => luminance(c) + 0.05,
  ) as [number, number, number];
  const apart = (ink: number) => Math.max(on, ink) / Math.min(on, ink);
  return inks[apart(first) >= apart(second) ? 0 : 1];
};
const grey = (k: number): V3 => [k, k, k * 0.99];
/** The dark studio has no tint at all: the curve of the film would make a brown of the slightest one. */
const plain = (k: number): V3 => [k, k, k];

export const lookOf = (
  theme: Theme,
  accent: string,
  p: Plan,
  background?: string,
): Look => {
  const light = theme === "light";
  const ground = linear(background ?? (light ? "#BDBBB7" : "#444444"));
  const back = background
    ? linear(background)
    : linear(light ? "#B0AEAA" : "#404040");
  const paper = linear("#F1EFEA");
  const fresh = linear(accent);
  const strength = light ? 1.12 : 1.2;
  const paint: Paint = {
    chrome: light ? [0.94, 0.94, 0.935] : plain(0.94),
    steel: light ? [0.8, 0.79, 0.77] : plain(0.79),
    dark: linear(light ? "#0E0D0D" : "#0D0D0D"),
    tape: linear(light ? "#131211" : "#121212"),
    enamel: paper,
    accent: fresh,
    ground,
    shown: [mul(paper, strength * 0.9), mul(fresh, strength * 0.9)],
  };
  const size = Math.max(p.a, p.b);
  return {
    paint,
    inks: [
      linear("#141312"),
      inkOn(fresh, linear("#1A0B06"), linear("#FFFFFF")),
      linear("#F6F4EF"),
    ],
    lamp: {
      at: [-5.8 - size * 0.1, 7.6 + size * 0.5, 8.2],
      half: 0.9,
      aim: [0, 0, 0],
      colour: light ? [1.15, 1.14, 1.12] : plain(1.29),
      cover: Math.max(p.a + 1.9, p.b + 1.7) * 1.12,
      fall: light ? 0.4 : 0.85,
      core: [0, -p.b * 0.3, 0, size * 0.8],
    },
    table: {
      y: groundOf(p),
      far: light ? 15 : 17,
      near: size * 1.1,
      front: p.shape === "tall" ? size * 2.7 : size * 0.4 + 4.4,
      colour: ground,
    },
    room: light
      ? {
          floor: grey(0.05),
          low: grey(0.2),
          wall: grey(0.55),
          high: grey(0.05),
          top: grey(0.22),
          back,
          panels: [
            // A second window far to the right, half behind a curtain.
            {
              to: [0.92, 0.42, 0.5],
              w: 0.24,
              h: 0.62,
              above: grey(1.9),
              below: grey(1.1),
              soft: 0.16,
              panes: [1, 3, 0.07],
            },
            // A long tube over the table: the bright line on everything that is round.
            {
              to: [0.05, 0.56, 0.83],
              w: 1.15,
              h: 0.035,
              above: grey(2.6),
              below: grey(2.6),
              soft: 0.014,
            },
            // A dark corner.
            {
              to: [-1, 0.16, 0.12],
              w: 0.3,
              h: 0.5,
              above: grey(0.05),
              below: grey(0.12),
              soft: 0.2,
            },
            // The window the light falls through.
            {
              to: [-0.6, 0.74, 0.62],
              w: 0.62,
              h: 0.5,
              above: grey(3.1),
              below: grey(1.7),
              soft: 0.035,
              panes: [3, 2, 0.05],
            },
            {
              to: [0.1, 0.8, -0.75],
              w: 1.1,
              h: 0.28,
              above: grey(1.3),
              below: grey(0.9),
              soft: 0.2,
            },
          ],
        }
      : {
          floor: plain(0.01),
          low: plain(0.05),
          wall: plain(0.12),
          high: plain(0.008),
          top: plain(0.03),
          back,
          panels: [
            {
              to: [0.93, 0.36, 0.42],
              w: 0.13,
              h: 1,
              above: plain(3.2),
              below: plain(1.1),
              soft: 0.12,
            },
            {
              to: [-0.98, 0.2, 0.12],
              w: 0.1,
              h: 0.9,
              above: plain(2.2),
              below: plain(0.8),
              soft: 0.2,
            },
            {
              to: [-0.55, 0.72, 0.66],
              w: 0.7,
              h: 0.46,
              above: plain(3.6),
              below: plain(1.2),
              soft: 0.04,
              panes: [3, 2, 0.05],
            },
            {
              to: [0.05, 0.56, 0.83],
              w: 1.15,
              h: 0.03,
              above: plain(2.8),
              below: plain(2.8),
              soft: 0.014,
            },
            {
              to: [0, 0.62, -0.8],
              w: 1.4,
              h: 0.22,
              above: plain(1.9),
              below: plain(1.2),
              soft: 0.2,
            },
          ],
        },
    bloom: 0.04,
    vignette: light ? 0.18 : 0.24,
  };
};
