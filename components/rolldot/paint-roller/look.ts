import type { Lamp, Room } from "./film";
import { add, basis, linear, mul, solid, type V3 } from "./math";
import type { Plan } from "./plan";

export type Theme = "light" | "dark";
export type Paints = {
  wall: V3;
  foil: V3;
  ink: V3;
  tape: V3;
  paint: V3;
  steel: V3;
  grip: V3;
  cap: V3;
};
export type Look = {
  lamp: Lamp;
  room: Room;
  paints: Paints;
  bloom: number;
  vignette: number;
};

export const lookOf = (
  theme: Theme,
  accent: string,
  p: Plan,
  background?: string,
): Look => {
  const light = theme === "light";
  const plain = light ? "#D3D3D2" : "#343434";
  const ground = background ? solid(background, plain) : plain;
  const wall = linear(ground);
  const at: V3 = [-9.6, 8.6, 9.4];
  const aim: V3 = [0.4, -0.2, 0.4];
  const axes = basis(at, aim);
  const size = p.shape === "tall" ? 8.6 : 8.4;
  const lamp: Lamp = {
    ...{ at, aim, half: 0.55, cover: size, fall: 0.35 },
    core: [0, 0, 1, 1.2],
    colour: light ? [1.12, 1.11, 1.095] : [1.5, 1.49, 1.46],
    window: {
      on: [-0.6, 0.5, 0],
      right: mul(axes.right, p.shape === "tall" ? 7.4 : 7.6),
      up: mul(axes.up, p.shape === "tall" ? 10.4 : 4.7),
      bar: 0.07,
      rows: 2,
      columns: 3,
      dim: light ? 0.5 : 0.16,
    },
  };
  const k = light ? 1 : 0.5;
  const board = (colour: number): V3 => [colour * k, colour * k, colour * k];
  return {
    lamp,
    room: {
      sky: light ? [0.46, 0.462, 0.47] : [0.17, 0.17, 0.175],
      side: light ? [0.31, 0.312, 0.32] : [0.1, 0.1, 0.104],
      floor: light ? [0.26, 0.258, 0.255] : [0.06, 0.06, 0.06],
      back: mul(wall, light ? 0.8 : 0.4),
      fade: 60,
      panes: [0, 0, 1, 1],
      boards: [
        // The window, as the wet paint shows it.
        {
          to: [-0.42, 0.3, 0.86],
          w: 0.26,
          h: 0.2,
          soft: 0.05,
          colour: board(2.3),
        },
        {
          to: [0.5, 0.12, 0.86],
          w: 0.08,
          h: 0.7,
          soft: 0.05,
          colour: board(0.9),
        },
        {
          to: [0.95, 0.4, 0.2],
          w: 0.2,
          h: 1.1,
          soft: 0.05,
          colour: board(0.9),
        },
        {
          to: [-1, 0.1, 0.15],
          w: 0.25,
          h: 1.2,
          soft: 0.05,
          colour: board(1.1),
        },
        // Where the handle hangs down, its long rod lies across and needs light from above.
        ...(p.shape === "tall"
          ? [
              {
                to: [0.1, 0.86, 0.5] as V3,
                w: 2,
                h: 0.12,
                soft: 0.05,
                colour: board(3),
              },
              {
                to: [0.1, 0.42, 0.9] as V3,
                w: 2,
                h: 0.05,
                soft: 0.04,
                colour: board(1.6),
              },
            ]
          : []),
      ],
    },
    paints: {
      wall,
      foil: add(mul(wall, light ? 1.07 : 1.12), [0.004, 0.004, 0.004]),
      ink: linear(light ? "#1C1B1A" : "#EDEBE6"),
      tape: linear(light ? "#E9E4D8" : "#B9B4A8"),
      // Paint one can see through shows the wall.
      paint: linear(solid(accent, ground)),
      steel: linear("#D6D5D2"),
      grip: linear("#171717"),
      cap: linear(light ? "#EFEDE8" : "#C9C7C2"),
    },
    bloom: light ? 0.035 : 0.05,
    vignette: light ? 0.16 : 0.24,
  };
};
