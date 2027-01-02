import type { Lamp, Room } from "./film";
import { add, basis, linear, luminance, mul, type V3 } from "./math";
import type { Paper } from "./paper";
import type { Size } from "./plan";
import { type Paint, paintOf } from "./toaster";

export type Theme = "light" | "dark";
export const inkOn = (paper: string) =>
  luminance(linear(paper)) > 0.23 ? "#160B07" : "#FFFFFF";

/** The cards behind the front one, from white to black. */
export const BACK_PAPERS: readonly Paper[] = [
  { paper: "#F6F5F2", ink: "#161514" },
  { paper: "#C9C8C4", ink: "#161514" },
  { paper: "#77756F", ink: "#FFFFFF" },
  { paper: "#1D1C1B", ink: "#FAF8F3" },
];
/** The front card in the accent, and the ones behind it. */
export const papersFor = (accent: string): [Paper, ...Paper[]] => [
  { paper: accent, ink: inkOn(accent) },
  ...BACK_PAPERS,
];
export const DIAL_PAPER = { light: "#191817", dark: "#1F1E1D" } as const;

const HEAT = "#FF7A2A";

export const lookOf = (
  theme: Theme,
  accent: string,
  size: Size,
  background?: string,
): {
  lamp: Lamp;
  room: Room;
  paint: Paint;
  bloom: number;
  vignette: number;
} => {
  const papers = papersFor(accent).map((p) => linear(p.paper));
  const at: V3 = [-5.3, 4.9, 5.7];
  const aim: V3 = [0, 0.9, 0];
  const axes = basis(at, aim);
  /** A tall window with two sashes: its bars run over the table and up the toaster. */
  const window = (dim: number) => ({
    on: add([-0.5, 0, 0.1], add(mul(axes.right, 1.3), mul(axes.up, 0.85))),
    right: mul(axes.right, 3.9),
    up: mul(axes.up, 3.35),
    bar: 0.1,
    rows: 4,
    columns: 3,
    dim,
  });
  const core = [0, size.h, 0, size.w * 0.45] as const;
  const lamp = { at, aim, half: 0.3, cover: 4.6, fall: 0.6, core };
  const heat = { y: size.h - 0.02 };
  /** In a tall picture the steel fills the lower third. There the two sashes of the window are mirrored in it. */
  const sashes = (colour: V3) =>
    size.shape === "tall"
      ? [-0.205, -0.095].map((x) => ({
          to: [x, 0, 1] as V3,
          w: 0.044,
          h: 2,
          soft: 0.16,
          roll: 0.3,
          colour,
        }))
      : [];
  if (theme === "light")
    return {
      lamp: {
        ...lamp,
        colour: [0.95, 0.925, 0.87],
        window: window(0.18),
      },
      room: {
        sky: [0.35, 0.355, 0.365],
        side: [0.21, 0.213, 0.22],
        floor: [0.28, 0.278, 0.27],
        back: linear(background ?? "#B4B3B0"),
        boards: [
          {
            to: [-0.8, 0.55, 0.55],
            w: 0.5,
            h: 0.35,
            soft: 0.12,
            colour: [1.1, 1.1, 1.08],
          },
          {
            to: [0.5, 0.22, 0.85],
            w: 0.16,
            h: 0.6,
            soft: 0.1,
            colour: [0.9, 0.9, 0.9],
          },
          {
            to: [0, 1, -0.3],
            w: 0.9,
            h: 0.3,
            soft: 0.2,
            colour: [0.8, 0.8, 0.8],
          },
          // The sunlit table in front of the steel.
          {
            to: [-0.3, -0.32, 0.9],
            w: 0.6,
            h: 0.5,
            soft: 0.3,
            colour: [0.46, 0.452, 0.43],
          },
          ...sashes([0.29, 0.286, 0.273]),
        ],
        heat: { ...heat, colour: mul(linear(HEAT), 1.5), fall: 4.4 },
      },
      paint: {
        ...paintOf({
          steel: "#CFCECB",
          coat: DIAL_PAPER.light,
          lever: "#F2F1EE",
          ground: background ?? "#D8D6D2",
          crumb: "#6B4A2C",
        }),
        dark: linear("#050505"),
        wall: linear("#6B6964"),
        far: 24,
        wire: linear("#FF6A3C"),
        shine: 3.4,
        frontHeat: 0.5,
        papers,
      },
      bloom: 0.05,
      vignette: 0.2,
    };
  return {
    lamp: {
      ...lamp,
      colour: [0.72, 0.735, 0.77],
      window: window(0.03),
    },
    room: {
      sky: [0.05, 0.05, 0.052],
      side: [0.03, 0.03, 0.031],
      floor: [0.012, 0.012, 0.012],
      back: linear(background ?? "#030303"),
      boards: [
        {
          to: [-0.8, 0.55, 0.55],
          w: 0.5,
          h: 0.35,
          soft: 0.12,
          colour: [0.42, 0.42, 0.44],
        },
        {
          to: [0.5, 0.22, 0.85],
          w: 0.12,
          h: 0.6,
          soft: 0.1,
          colour: [0.34, 0.34, 0.35],
        },
        {
          to: [0, 1, -0.3],
          w: 0.9,
          h: 0.3,
          soft: 0.2,
          colour: [0.2, 0.2, 0.2],
        },
        ...sashes([0.066, 0.067, 0.071]),
      ],
      heat: { ...heat, colour: mul(linear(HEAT), 2.6), fall: 2.7 },
    },
    paint: {
      ...paintOf({
        steel: "#CFCECB",
        coat: DIAL_PAPER.dark,
        lever: "#E4E3E0",
        ground: background ?? "#5C5B58",
        crumb: "#6B4A2C",
      }),
      dark: linear("#020202"),
      wall: linear("#6B6964"),
      far: 11,
      wire: linear("#FF6A3C"),
      shine: 5,
      frontHeat: 0.4,
      papers,
    },
    bloom: 0.11,
    vignette: 0.3,
  };
};
