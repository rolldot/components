import type { Lamp, Room, Shot } from "./film";
import { isColour, linear, luminance, mix3, mul, type V3 } from "./math";
import type { Shape } from "./shape";

export type Look = {
  lamp: Lamp;
  room: Room;
  table: Shot["table"];
  /** The three channels, and the bar before it has any. */
  soap: readonly V3[];
  raw: V3;
  inks: readonly V3[];
  /** The engraved title. */
  title: V3;
  iron: V3;
  bloom: number;
  vignette: number;
};

/** The first channel where `accent` is no colour at all. */
const USUAL = "#ff5834";

const grey = (k: number): V3 => [k, k, k];
/** Which of two inks reads better on a colour. */
const inkOn = (paint: V3, dark: V3, white: V3): V3 => {
  const on = luminance(paint) * 0.92 + 0.05;
  const apart = (ink: V3) => {
    const k = luminance(ink) + 0.05;
    return Math.max(on, k) / Math.min(on, k);
  };
  return apart(dark) >= apart(white) ? dark : white;
};

export const lookOf = (
  theme: "dark" | "light",
  accent: string,
  shape: Shape,
  ink?: string,
  background?: string,
): Look => {
  const light = theme === "light";
  const { stand, H, L } = shape;
  const own = background && isColour(background) ? linear(background) : null;
  const ground = own ?? linear(light ? "#A19E98" : "#3B3A3A");
  const back = own
    ? mul(own, light ? 0.92 : 0.25)
    : linear(light ? "#AAA7A1" : "#1B1B1B");
  const first = linear(isColour(accent) ? accent : USUAL);
  const bright = luminance(first);
  // The two others keep their distance to the accent, also where that is nearly white or nearly black.
  const others = light
    ? bright < 0.06
      ? ["#8D8B87", "#E4E1DB"]
      : ["#38373A", "#9B999C"]
    : bright > 0.62
      ? ["#8F8C86", "#47464B"]
      : ["#CBC7BF", "#6F6E74"];
  // Nothing is whiter than paper, or the light would have nothing left to show on it.
  const soap = [
    mul(first, Math.min(1, 0.8 / Math.max(...first, 1e-3))),
    ...others.map(linear),
  ];
  // Ink on a colour is never quite black: it takes a little of what it stands on.
  const inks = soap.map((c) =>
    inkOn(c, mix3(linear("#100E0D"), mul(c, 0.06), 0.5), linear("#F8F6F2")),
  );
  const mid = stand ? L / 2 : 0.3;
  return {
    soap,
    raw: linear(light ? "#DAD6CD" : "#B9B3A7"),
    inks,
    title:
      ink && isColour(ink)
        ? linear(ink)
        : linear(light ? "#1E1C1A" : "#D6D3CC"),
    iron: light ? grey(0.06) : grey(0.05),
    lamp: {
      at: stand ? [4.2, 9, 7.4] : [3.4, 7.6, 6.2],
      half: 0.75,
      aim: [0, mid, 0],
      colour: light ? [1.16, 1.15, 1.12] : grey(1.25),
      cover: 3.9,
      fall: light ? 0.45 : 0.8,
      core: stand ? [0, 0.4, 0, 1] : [0, 0.5, 0, 0.55],
    },
    table: {
      y: 0,
      far: light ? 22 : 15,
      near: stand ? H * 0.8 : 1.4,
      front: shape.front,
      colour: ground,
    },
    room: light
      ? {
          floor: grey(0.1),
          low: grey(0.3),
          wall: grey(0.5),
          high: grey(0.2),
          top: grey(0.34),
          back,
          panels: [
            {
              to: [0.95, 0.3, 0.25],
              w: 0.3,
              h: 0.7,
              above: grey(2.1),
              below: grey(1),
              soft: 0.16,
            },
            {
              to: [-0.98, 0.25, 0.1],
              w: 0.3,
              h: 0.8,
              above: grey(0.1),
              below: grey(0.2),
              soft: 0.2,
            },
            {
              to: [-0.5, 0.75, 0.6],
              w: 0.7,
              h: 0.46,
              above: grey(2.8),
              below: grey(1.5),
              soft: 0.05,
              panes: [3, 2, 0.05],
            },
            {
              to: [0.25, 0.16, 0.95],
              w: 0.5,
              h: 0.24,
              above: grey(1.1),
              below: grey(0.6),
              soft: 0.3,
            },
            {
              to: [0.1, 0.6, -0.8],
              w: 1.3,
              h: 0.2,
              above: grey(1.6),
              below: grey(1.1),
              soft: 0.2,
            },
          ],
        }
      : {
          floor: grey(0.01),
          low: grey(0.05),
          wall: grey(0.1),
          high: grey(0.02),
          top: grey(0.05),
          back,
          panels: [
            {
              to: [0.95, 0.3, 0.25],
              w: 0.3,
              h: 0.7,
              above: grey(2.6),
              below: grey(0.8),
              soft: 0.16,
            },
            {
              to: [-0.98, 0.25, 0.1],
              w: 0.12,
              h: 0.9,
              above: grey(1.8),
              below: grey(0.7),
              soft: 0.2,
            },
            {
              to: [-0.5, 0.75, 0.6],
              w: 0.7,
              h: 0.46,
              above: grey(3.4),
              below: grey(1.2),
              soft: 0.05,
              panes: [3, 2, 0.05],
            },
            {
              to: [0.25, 0.16, 0.95],
              w: 0.5,
              h: 0.24,
              above: grey(0.9),
              below: grey(0.35),
              soft: 0.3,
            },
            {
              to: [0.1, 0.6, -0.8],
              w: 1.3,
              h: 0.2,
              above: grey(2.1),
              below: grey(1.2),
              soft: 0.2,
            },
          ],
        },
    bloom: light ? 0.02 : 0.032,
    vignette: light ? 0.12 : 0.3,
  };
};
