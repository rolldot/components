import { bodyAt, cardAt, heatAt, jumpOf, leverAt } from "./action";
import type { Part } from "./film";
import {
  chain,
  linear,
  type M4,
  move,
  mul,
  turnX,
  turnY,
  turnZ,
  type V3,
} from "./math";
import {
  box,
  crumb,
  fillet,
  lathe,
  loft,
  type Mesh,
  type P,
  plate,
  rounded,
  strap,
  wire,
} from "./mesh";
import type { Draw } from "./paper";
import { type Size, slotAt } from "./plan";

export type Paint = {
  steel: V3;
  coat: V3;
  lever: V3;
  dark: V3;
  wall: V3;
  ground: V3;
  crumb: V3;
  /** Where the ground has run into the background. */
  far: number;
  /** How strongly the wires shine, and how much of it the cards catch. */
  wire: V3;
  shine: number;
  /** The same for the front card, whose colour is warm by itself. */
  frontHeat: number;
  papers: readonly V3[];
};

/** Radius of the bend from the front over the top, and how far the ends stand out over the sheet metal. */
const BEND = 0.32;
const OVER = 0.045;

const shellPath = ({ d, h }: Size): P[] => {
  const z = d / 2;
  const o: P[] = [
    [-z, 0.05],
    [-z, 0.3],
    [-z, h - BEND],
  ];
  for (let k = 1; k <= 14; k++) {
    const a = (k / 14) * (Math.PI / 2);
    o.push([-z + BEND * (1 - Math.cos(a)), h - BEND + BEND * Math.sin(a)]);
  }
  return o;
};

/** The end of the toaster: round at the top, nearly square at the foot. */
const endShape = ({ d, h }: Size): P[] => {
  const [x, y0, y1, r, q] = [d / 2 + 0.05, 0.02, h + OVER, BEND + 0.04, 0.07];
  const bow = (cx: number, cy: number, rr: number, from: number) =>
    Array.from({ length: 17 }, (_, k): P => {
      const a = from + (k / 16) * (Math.PI / 2);
      return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)];
    });
  return [
    ...bow(-x + q, y0 + q, q, Math.PI),
    ...bow(x - q, y0 + q, q, Math.PI * 1.5),
    ...bow(x - r, y1 - r, r, 0),
    ...bow(-x + r, y1 - r, r, Math.PI / 2),
  ];
};

/** Lever and knob share the right end. A deep toaster carries them near its front. */
const controls = ({ d }: Size) => {
  const at = Math.max(0, d / 2 - 0.98);
  return { lever: at - 0.27, knob: at + 0.36 };
};
const DIAL = 0.155;

/** The cord leaves at the back and runs out of the picture on the left. */
const cord = ({ w, d }: Size): V3[] => {
  const z = -d / 2;
  const stops: V3[] = [
    [-w * 0.3, 0.2, z + 0.06],
    [-w * 0.3, 0.19, z - 0.05],
    [-w * 0.34, 0.06, z - 0.26],
    [-w * 0.5, 0.036, z - 0.5],
    [-w * 0.5 - 0.75, 0.036, z - 0.42],
    [-w * 0.5 - 1.25, 0.036, z + 0.35],
    [-w * 0.5 - 1.15, 0.036, z + 1.3],
    [-w * 0.5 - 1.75, 0.036, z + 2.1],
    [-w * 0.5 - 2.9, 0.036, z + 2.0],
    [-w * 0.5 - 4.6, 0.036, z + 1.1],
    [-w * 0.5 - 8, 0.036, z + 0.6],
  ];
  const out: V3[] = [];
  for (let k = 0; k + 1 < stops.length; k++) {
    const [a, b, c, e] = [k - 1, k, k + 1, k + 2].map(
      (i) => stops[Math.min(stops.length - 1, Math.max(0, i))],
    ) as [V3, V3, V3, V3];
    for (let i = 0; i < 14; i++) {
      const x = i / 14;
      const at = (j: 0 | 1 | 2) =>
        0.5 *
        (2 * b[j] +
          (c[j] - a[j]) * x +
          (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) * x * x +
          (3 * b[j] - a[j] - 3 * c[j] + e[j]) * x * x * x);
      out.push([at(0), Math.max(0.036, at(1)), at(2)]);
    }
  }
  return out;
};

/** The table runs up into the wall behind it in one soft bend. */
const WALL = 3.5;
const floorPath = (): P[] => {
  const r = 0.9;
  const o: P[] = [[-16, -0.01]];
  for (let k = 0; k <= 16; k++) {
    const a = (k / 16) * (Math.PI / 2);
    o.push([WALL - r + r * Math.sin(a), r - 0.01 - r * Math.cos(a)]);
  }
  o.push([WALL, 14]);
  return o;
};

const KINDS = 4;
export const toasterMeshes = (s: Size): Record<string, () => Mesh> => ({
  card: () =>
    plate(
      rounded(-s.card.w / 2, 0, s.card.w / 2, s.card.h, 0.13, 10),
      s.card.t,
      0.008,
      [0, s.card.h / 2],
    ),
  shell: () => strap(shellPath(s), s.w, 0.03),
  cap: () =>
    loft(
      endShape(s),
      [[0.02, -0.1], [0, -0.08], ...fillet(0, 0.05, 0.075, 8)],
      "front",
    ),
  bar: () => box(s.w, s.pitch - s.slot, 0.04, 0.012),
  end: () => box(s.w, endWidth(s), 0.04, 0.012),
  guide: () => box(s.w, 0.72, 0.012, 0.003),
  glow: () =>
    wire(
      [
        [-s.w / 2, 0, 0],
        [s.w / 2, 0, 0],
      ],
      0.012,
      6,
    ),
  slit: () => box(0.1, s.h * 0.62, 0.02, 0.008),
  lever: () =>
    loft(
      rounded(-0.21, -0.06, 0.21, 0.06, 0.058, 10),
      [[0.02, 0], ...fillet(0.02, 0.2, 0.035, 8)],
      "front",
    ),
  stem: () => box(0.12, 0.05, 0.16, 0.01),
  knob: () =>
    lathe(
      [
        [DIAL, 0],
        [DIAL, 0.085],
        [DIAL - 0.015, 0.105],
        [0, 0.105],
      ],
      64,
      2,
    ),
  mark: () => box(0.02, 0.09, 0.008, 0.003),
  foot: () =>
    lathe(
      [
        [0.1, -0.08],
        [0.1, 0],
      ],
      24,
    ),
  ground: () => strap(floorPath(), 44, 0.02),
  cord: () => wire(cord(s), 0.036, 10),
  ...Object.fromEntries(
    Array.from({ length: KINDS }, (_, k) => [`crumb${k}`, () => crumb(k + 1)]),
  ),
});

/** The sheet metal between the last slot and the bend. */
const endWidth = (s: Size) =>
  (s.d - s.n * s.pitch) / 2 + (s.pitch - s.slot) / 2 - BEND + 0.06;

/** The right end is printed: a scale from 1 to 5 round the knob. */
export const dialPage =
  (s: Size, font: (size: number) => string, paper: string, ink: string): Draw =>
  (c) => {
    const [w, h] = [c.canvas.width, c.canvas.height];
    c.fillStyle = paper;
    c.fillRect(0, 0, w, h);
    c.save();
    c.scale(w / (s.d + 0.1), h / (s.h + 0.025));
    // The page is seen from outside: the front of the toaster lies on its left.
    c.translate(s.d / 2 + 0.05 - controls(s).knob, s.h + OVER - 0.42);
    c.fillStyle = ink;
    c.strokeStyle = ink;
    c.lineWidth = 0.01;
    c.font = font(0.08);
    c.letterSpacing = "0px";
    c.textAlign = "center";
    c.textBaseline = "alphabetic";
    for (let k = 0; k < 5; k++) {
      const a = Math.PI * (0.85 + k * 0.325);
      const [x, y] = [Math.cos(a), Math.sin(a)];
      c.beginPath();
      c.moveTo(x * (DIAL + 0.045), y * (DIAL + 0.045));
      c.lineTo(x * (DIAL + 0.078), y * (DIAL + 0.078));
      c.stroke();
      c.fillText(String(k + 1), x * (DIAL + 0.135), y * (DIAL + 0.135) + 0.028);
    }
    c.restore();
    c.textAlign = "left";
  };

/** The same number for the same question, every time. */
const chance = (k: number, salt: number) => {
  const v = Math.sin(k * 127.1 + salt * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Lies on the table since breakfast. */
const table = (s: Size) =>
  Array.from({ length: 34 }, (_, k) => {
    const near = chance(k, 1) ** 1.6;
    // Around the front and the left, thick near the toaster and thin further out.
    const a = Math.PI * (0.32 + chance(k, 2) * 0.86);
    const [x, z] = [Math.cos(a), Math.sin(a)];
    const reach = 0.14 + near * 1.5;
    const size = 0.011 + 0.02 * chance(k, 3) ** 2;
    return {
      at: [
        x * (s.w / 2 + 0.2 + reach),
        size * 0.55,
        z * (s.d / 2 + reach),
      ] as V3,
      size,
      kind: k % KINDS,
      turn: chance(k, 4) * 6.3,
    };
  });

/** Comes out with the front card and falls in front of the toaster. */
const FALL = 30;
const shower = (s: Size, t: number) => {
  const x = t - jumpOf(s.n, 0).at - 0.035;
  return Array.from({ length: 18 }, (_, k) => {
    const size = 0.012 + 0.02 * chance(k, 13) ** 2;
    // More of them come out at the ends, so that the text stays clean.
    const from: V3 = [
      (k % 2 ? 0.47 : -0.47) * s.card.w * chance(k, 11) ** 0.4,
      s.h - 0.05,
      slotAt(s, 0) + 0.06,
    ];
    const v: V3 = [
      (k % 2 ? 1 : -1) * (0.4 + 2.2 * chance(k, 14)),
      4.2 + 4.6 * chance(k, 15),
      1.7 + 2.2 * chance(k, 16),
    ];
    const landing =
      (v[1] + Math.sqrt(v[1] ** 2 + 2 * FALL * (from[1] - size * 0.55))) / FALL;
    const w = Math.min(Math.max(x, 0), landing);
    return {
      at: [
        from[0] + v[0] * w,
        x < 0 ? s.h - 0.3 : from[1] + v[1] * w - (FALL * w * w) / 2,
        from[2] + v[2] * w,
      ] as V3,
      size,
      kind: k % KINDS,
      turn: chance(k, 4) * 6.3 + w * (chance(k, 17) - 0.5) * 40,
    };
  });
};

/** Every body of the scene at the second `t`. */
export const toasterParts = (
  s: Size,
  t: number,
  paint: Paint,
  pages: { front: number; back: (k: number) => number; dial: number },
): Part[] => {
  const shake = bodyAt(s, t);
  const { w, h, d, n } = s;
  // It rocks on its feet.
  const body = (...rest: M4[]) =>
    chain(move(0, shake.up, 0), turnZ(shake.roll), turnX(shake.nod), ...rest);
  const steel = { colour: paint.steel, rough: 0.3, metal: 1 } as const;
  const F = turnY(Math.PI / 2);
  const flat = turnX(-Math.PI / 2);
  const out: Part[] = [
    {
      mesh: "ground",
      at: F,
      colour: paint.ground,
      rough: 0.88,
      fade: paint.far,
      grain: [0.05, 0.6],
    },
    { mesh: "shell", at: body(F), ...steel, brushed: 2.72 },
    { mesh: "shell", at: body(turnY(Math.PI), F), ...steel, brushed: 2.72 },
    {
      mesh: "cord",
      at: move(0, 0, 0),
      colour: paint.coat,
      rough: 0.55,
      thin: true,
    },
  ];
  for (const side of [-1, 1]) {
    out.push({
      mesh: "cap",
      at: body(move(side * (w / 2 + 0.09), 0, 0), turnY((side * Math.PI) / 2)),
      colour: paint.coat,
      rough: 0.3,
      grain: [0.02, 2.2],
      ...(side > 0
        ? {
            front: pages.dial,
            field: [d / 2 + 0.05, (h + 0.025) / 2] as const,
            off: -(h + 0.065) / 2,
          }
        : {}),
    });
    for (const z of [-1, 1])
      out.push({
        mesh: "foot",
        at: body(move(side * (w / 2 - 0.05), 0.04, z * (d / 2 - 0.25))),
        colour: paint.coat,
        rough: 0.6,
      });
    out.push({
      mesh: "end",
      at: body(
        move(0, h - 0.005, side * (d / 2 - BEND + 0.06 - endWidth(s) / 2)),
        flat,
      ),
      ...steel,
      brushed: 0.72,
      heat: heatAt(n, side > 0 ? 0 : n - 1, t),
    });
  }
  const walls: Part[] = [];
  for (let k = 0; k < n; k++) {
    const z = slotAt(s, k);
    const hot = heatAt(n, k, t);
    if (k > 0)
      out.push({
        mesh: "bar",
        at: body(move(0, h - 0.005, z + s.pitch / 2), flat),
        ...steel,
        brushed: 0.72,
        heat: (hot + heatAt(n, k - 1, t)) / 2,
      });
    for (const side of [-1, 1]) {
      const wall = z + (side * s.slot) / 2 + side * 0.016;
      walls.push({
        mesh: "guide",
        at: body(move(0, h - 0.39, wall)),
        colour: paint.wall,
        rough: 0.6,
        heat: 1.1 * hot,
      });
      for (let i = 0; i < 4; i++)
        out.push({
          mesh: "glow",
          at: body(move(0, h - 0.1 - i * 0.12, wall - side * 0.02)),
          colour: paint.wire,
          rough: 1,
          emit: paint.shine * hot ** 1.6,
          tiny: true,
        });
    }
  }
  out.push(...walls);

  for (let k = 0; k < n; k++) {
    const { up, roll, lean } = cardAt(s, k, t);
    // It leans in its slot, and once it is out of it, round its own lower edge.
    const hold = Math.max(s.card.h - s.up, s.card.h - up);
    const colour = paint.papers[k] ?? paint.steel;
    out.push({
      mesh: "card",
      at: chain(
        move(
          (k % 2 ? 1 : -1) * 0.007 * k,
          h + up - s.card.h + hold,
          slotAt(s, k),
        ),
        turnZ(roll),
        turnX(lean),
        move(0, -hold, 0),
      ),
      colour,
      core: colour,
      rough: 0.55,
      front: k === 0 ? pages.front : pages.back(k),
      field: [s.card.w / 2, s.card.h / 2],
      off: -s.card.h / 2,
      grain: [0.03, 1.4],
      heat: (k === 0 ? paint.frontHeat : 0.95) * heatAt(n, k, t),
    });
  }

  const edge = w / 2 + 0.215;
  const { lever, knob } = controls(s);
  const up = h * (0.36 + 0.46 * leverAt(n, t));
  out.push(
    {
      mesh: "slit",
      at: body(move(edge - 0.006, h * 0.56, lever), F),
      colour: paint.dark,
      rough: 0.9,
      tiny: true,
    },
    { mesh: "stem", at: body(move(edge + 0.06, up, lever), F), ...steel },
    {
      mesh: "lever",
      at: body(move(edge + 0.12, up, lever), F),
      colour: paint.lever,
      rough: 0.3,
    },
    {
      mesh: "knob",
      at: body(move(edge - 0.01, h + OVER - 0.42, knob), turnZ(-Math.PI / 2)),
      ...steel,
      turned: 0.7,
    },
    {
      mesh: "mark",
      at: body(
        move(edge + 0.1, h + OVER - 0.42, knob),
        F,
        turnZ(-0.62),
        move(0, DIAL - 0.06, 0),
      ),
      colour: paint.dark,
      rough: 0.5,
      tiny: true,
    },
  );

  for (const c of [...table(s), ...shower(s, t)])
    out.push({
      mesh: `crumb${c.kind}`,
      at: chain(
        move(...c.at),
        turnY(c.turn),
        turnX(c.turn * 1.7),
        new Float32Array([
          c.size,
          0,
          0,
          0,
          0,
          c.size,
          0,
          0,
          0,
          0,
          c.size,
          0,
          0,
          0,
          0,
          1,
        ]),
      ),
      colour: mul(paint.crumb, 0.6 + c.size * 18),
      rough: 0.85,
      thin: true,
    });
  return out;
};

export const paintOf = (
  css: Record<"steel" | "coat" | "lever" | "ground" | "crumb", string>,
) => ({
  steel: linear(css.steel),
  coat: linear(css.coat),
  lever: linear(css.lever),
  ground: linear(css.ground),
  crumb: linear(css.crumb),
});
