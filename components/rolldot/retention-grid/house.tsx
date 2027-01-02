import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useDelayRender, useRemotionEnvironment } from "remotion";
import {
  motionClamp,
  motionEase,
  type useProductMotion,
} from "@/lib/rolldot/product-motion";
import { SCENE_FONT } from "@/lib/rolldot/scene-font";
import type { ResolvedElement } from "@/lib/rolldot/timeline";
import { type CatPose, drawCat } from "./cat";
import {
  darkInk,
  doorOf,
  HALO,
  makeLights,
  paintPanes,
  paintSky,
  paintWall,
  ramp,
  shine,
  streetLight,
} from "./facade";
import { printed, printWords, type Word } from "./letters";
import {
  blend,
  css,
  type Glow,
  lampOf,
  makeGlow,
  plus,
  readColor,
  times,
} from "./light";
import {
  CAT,
  type Cells,
  clamp,
  DEPTH,
  makePlan,
  mix,
  NAME,
  NUMBER,
  nameAt,
  nameShows,
  nearOf,
  newestOf,
  type Pen,
  type Plan,
  project,
  restView,
  SILL,
  type Sign,
  setType,
  sizeAt,
  spotOn,
  TITLE,
  tripAt,
  type V3,
  type View,
  viewAt,
  windowAt,
} from "./plan";

type Point = [number, number];

const curve = (keys: readonly (readonly [number, number])[], t: number) => {
  let [from, a] = keys[0];
  if (t <= from) return a;
  for (const [to, b] of keys) {
    if (t < to) return mix(a, b, (t - from) / (to - from));
    [from, a] = [to, b];
  }
  return a;
};
/** A lamp that is on at once, a little too bright at first. */
const AT_ONCE = [
  [0, 0],
  [0.5, 0.9],
  [1.4, 1.16],
  [5, 1],
] as const;
/** One that stutters before it stays on. */
const SLOW = [
  [0, 0],
  [2, 0],
  [2.6, 0.62],
  [3.6, 0.05],
  [7.4, 0.04],
  [8, 0.8],
  [9, 0.24],
  [10.4, 0.3],
  [11.4, 1.08],
  [15, 1],
] as const;
/** The last one, counted from the moment the house is quiet. */
const FAILING = [
  [4, 1],
  [4.7, 0.42],
  [5.5, 0.96],
  [7.2, 1],
  [7.9, 0.24],
  [8.7, 0.66],
  [9.5, 0.1],
  [11.2, 0.035],
  [17.6, 0.03],
  [18.3, 0.5],
  [19.1, 0.16],
  [20.5, 0.86],
  [22.8, 1.07],
  [26.4, 1],
] as const;

interface Parts {
  plan: Plan;
  /** The window whose lamp nearly goes out. */
  failing?: Point;
  /** The one that hesitates, and the one somebody walks past. */
  slow?: Point;
  walked?: Point;
  /** Where the cat sits: in front of a window, or on the edge of the roof. */
  seat: { x: number; y: number; size: number; cell?: Point };
  /** How far a number steps aside for her. */
  aside: number;
}

/** Which window does something special, and where there is room for the cat. */
function cast(
  plan: Plan,
  cells: Cells,
  glow: Glow,
  family: string,
  pen: Pen,
): Parts {
  const find = (row: number, least: number): Point | undefined => {
    for (let col = plan.cols - 1; col >= 0; col--)
      if ((cells[row]?.[col] ?? -1) >= least) return [row, col];
  };
  let failing: Point | undefined;
  for (let row = 0; row < plan.rows && !failing; row++) failing = find(row, 10);
  const taken: (Point | undefined)[] = [failing];
  const pick = (
    order: number[],
    rows: number[],
    fits: (percent: number) => boolean,
  ) => {
    for (const row of rows)
      for (const col of order) {
        const percent = cells[row]?.[col];
        if (percent === undefined || !fits(percent)) continue;
        if (taken.some((point) => point?.[0] === row && point[1] === col))
          continue;
        const point: Point = [row, col];
        taken.push(point);
        return point;
      }
  };
  const slow =
    plan.rows > 2
      ? pick(
          [3, 2, 4, 1, 0, 5],
          [Math.floor((plan.rows - 1) / 2)],
          (v) => v >= 20,
        )
      : undefined;
  // Somebody walks past behind a light number if there is one, so that it stays easy to read.
  const walked =
    plan.rows > 3
      ? (pick(
          [2, 3, 1, 4, 0, 5],
          [1, 2, 3],
          (v) => v >= 45 && !darkInk(glow, v),
        ) ?? pick([2, 3, 1, 4, 0, 5], [1, 2, 3], (v) => v >= 45))
      : undefined;

  const cell = failing ?? find(0, 0);
  if (cell) {
    const [row, col] = cell;
    const o = windowAt(plan, row, col);
    setType(pen, family, NUMBER.weight, plan.number, NUMBER.tight);
    const wide = pen.measureText(`${cells[row][col]}%`).width;
    const room = o.w - 2 * 13 - wide;
    if (plan.level > 0.45) {
      const size = clamp(o.h / 106, 0.62, 1.7);
      if (room >= CAT.wide * size + 12)
        return {
          plan,
          failing,
          slow,
          walked,
          seat: {
            x: o.x + o.w - 11 - (CAT.wide * size) / 2,
            y: o.y + o.h,
            size,
            cell,
          },
          // Only as far as she needs: in a wide window the number stays where it is.
          aside: -clamp(
            CAT.wide * size + 25 + wide / 2 - o.w / 2,
            0,
            (CAT.wide * size) / 2 + 3,
          ),
        };
    } else {
      // An upright window: she sits below the number.
      const under = o.h * (1 - plan.level) - plan.number * 0.4 - 9;
      const size = Math.min(1.5, under / CAT.high);
      if (size >= 0.72)
        return {
          plan,
          failing,
          slow,
          walked,
          seat: {
            x: o.x + o.w - 10 - (CAT.wide * size) / 2,
            y: o.y + o.h,
            size,
            cell,
          },
          aside: 0,
        };
    }
  }
  // On the edge of the roof, between the chimney and the corner of the house
  return {
    plan,
    failing,
    slow,
    walked,
    seat: {
      x: plan.x1 - 104,
      y: plan.roof + 1,
      size: clamp(plan.cellH / 118, 0.95, 1.25),
    },
    aside: 0,
  };
}

interface Now {
  view: View;
  on: number[][];
  shown: number[][];
  walker?: number;
}

const polygon = (pen: Pen, points: Point[], fill: string | CanvasGradient) => {
  pen.beginPath();
  pen.moveTo(...points[0]);
  for (const point of points.slice(1)) pen.lineTo(...point);
  pen.closePath();
  pen.fillStyle = fill;
  pen.fill();
};

/** Chimney and aerial. They stand further back than the sign, so they move differently. */
function drawRoof(pen: Pen, p: Plan, view: View, dark: boolean) {
  const at = project(p, view);
  const iron = dark ? "#141312" : "#56524e";
  const signs = p.axis ?? p.title;
  if (signs.x + signs.wide < p.chimney - 128) {
    const z = 90;
    const q = sizeAt(view, z);
    const [x, y] = at(p.chimney - 74, p.roof + 6, z);
    const high = Math.min(122, p.roof - 22) * q;
    pen.strokeStyle = iron;
    pen.lineWidth = 2.6 * q;
    pen.beginPath();
    pen.moveTo(x, y);
    pen.lineTo(x, y - high);
    for (const [t, w] of [
      [0.98, 17],
      [0.87, 23],
      [0.76, 30],
    ]) {
      pen.moveTo(x - w * q, y - high * t);
      pen.lineTo(x + w * q, y - high * t);
    }
    pen.stroke();
  }
  const z = 110;
  const q = sizeAt(view, z);
  const [x, y] = at(p.chimney, p.roof + 6, z);
  const [w, h] = [78 * q, 78 * q];
  pen.fillStyle = ramp(
    pen,
    [x, 0, x + w, 0],
    dark
      ? [
          [0, "#45413e"],
          [0.5, "#2c2928"],
          [1, "#1c1a19"],
        ]
      : [
          [0, "#a8a29b"],
          [1, "#7d7872"],
        ],
  );
  pen.fillRect(x, y - h, w, h);
  pen.fillStyle = dark ? "rgba(0,0,0,.36)" : "rgba(60,54,50,.3)";
  const course = 8.6 * q;
  for (let j = 0; j * course < h; j++) {
    const top = y - h + j * course;
    pen.fillRect(x, top, w, 1.1 * q);
    for (let i = j % 2 ? 0.5 : 1; i < 4.6; i++)
      pen.fillRect(x + (i * w) / 4.6, top, 1.1 * q, Math.min(course, y - top));
  }
  pen.fillStyle = dark ? "#232120" : "#89837d";
  pen.fillRect(x - 6 * q, y - h - 4 * q, w + 12 * q, 11 * q);
  pen.fillStyle = dark ? "#6b6661" : "#c9c3bb";
  pen.fillRect(x - 6 * q, y - h - 4 * q, w + 12 * q, 1.8 * q);
  for (const t of [0.14, 0.6]) {
    pen.fillStyle = dark ? "#1d1b1a" : "#746f69";
    pen.fillRect(x + w * t, y - h - 23 * q, 19 * q, 20 * q);
    pen.fillRect(x + w * t - 2.5 * q, y - h - 26 * q, 24 * q, 5.5 * q);
  }
}

/** A finished piece of the picture that stands at one depth. */
interface Sprite {
  canvas: HTMLCanvasElement;
  /** Two opposite corners and the depth, on the house. */
  from: Point;
  to: Point;
  z: number;
}

/**
 * The title as a sign: letters that stand on a rail, and the iron that holds it below them. Iron and the sides of the
 * letters, painted as they look with the whole house in the frame. Their faces are words like all the others.
 */
function paintSign(
  p: Plan,
  sign: Sign,
  type: typeof TITLE,
  family: string,
  dark: boolean,
  density: number,
): Sprite[] {
  const view = restView(p);
  const at = project(p, view);
  const count = sign.lines.length;
  if (!count) return [];
  const paint = (z: number, draw: (pen: Pen) => void): Sprite => {
    const [x0, y0] = at(sign.x - 14, sign.y - count * sign.size * 1.1, z);
    const [x1, y1] = at(sign.x + sign.wide + 16, p.roof + 6, z);
    const canvas = printed(
      (x1 - x0) * 1.8 * density,
      (y1 - y0) * 1.8 * density,
      (pen) => {
        pen.setTransform(
          pen.canvas.width / (x1 - x0),
          0,
          0,
          pen.canvas.height / (y1 - y0),
          0,
          0,
        );
        pen.translate(-x0, -y0);
        draw(pen);
      },
    );
    return {
      canvas,
      from: [sign.x - 14, sign.y - count * sign.size * 1.1],
      to: [sign.x + sign.wide + 16, p.roof + 6],
      z,
    };
  };
  const rail = (z: number, tone: string) =>
    paint(z, (pen) => {
      const q = sizeAt(view, z);
      const [x, y] = at(sign.x - 9, sign.y + 2, z);
      const [, foot] = at(sign.x, p.roof + 3, z);
      const w = (sign.wide + 18) * q;
      const bays = Math.max(2, Math.round(sign.wide / 62));
      pen.fillStyle = tone;
      pen.fillRect(x, y, w, 4.4 * q);
      pen.strokeStyle = tone;
      pen.lineWidth = 2.5 * q;
      pen.beginPath();
      for (let k = 0; k <= bays; k++) {
        const a = x + 2 * q + ((w - 4 * q) * k) / bays;
        pen.moveTo(a, y);
        pen.lineTo(a, foot);
        if (k < bays) {
          const b = a + (w - 4 * q) / bays;
          pen.moveTo(k % 2 ? a : b, y + 3 * q);
          pen.lineTo(k % 2 ? b : a, foot);
        }
      }
      pen.stroke();
    });
  // Each letter is a thick plate. Its side, from back to front.
  const plate = sign.size / 54;
  const sides = paint(6 + 5.5 * plate, (pen) => {
    for (let k = 5; k >= 1; k--) {
      const z = 6 + k * 2.2 * plate;
      const q = sizeAt(view, z);
      const [x, y] = at(sign.x, sign.y, z);
      setType(pen, family, type.weight, sign.size * q, type.tight);
      pen.fillStyle = dark
        ? `rgb(${104 - k * 11},${100 - k * 11},${96 - k * 11})`
        : `rgb(${92 + k * 9},${88 + k * 9},${84 + k * 9})`;
      sign.lines.forEach((line, row) => {
        const up = (count - 1 - row) * sign.size * 1.08;
        pen.fillText(
          line,
          x + k * plate * (dark ? 0.5 : 0.25) * q,
          y + (k * plate * (dark ? 0.6 : 0.4) - up) * q,
        );
      });
    }
  });
  return [
    rail(64, dark ? "#242221" : "#8b857f"),
    rail(20, dark ? "#0f0e0e" : "#5d5954"),
    sides,
  ];
}

function drawSign(pen: Pen, p: Plan, sprites: Sprite[], view: View) {
  const at = project(p, view);
  for (const { canvas, from, to, z } of sprites) {
    const [x0, y0] = at(from[0], from[1], z);
    const [x1, y1] = at(to[0], to[1], z);
    if (x1 > 0 && x0 < p.vw && y1 > 0)
      pen.drawImage(canvas, x0, y0, x1 - x0, y1 - y0);
  }
}

/** Everything that is written on the house. */
function wordsOf(
  { plan: p, seat, aside }: Parts,
  cells: Cells,
  glow: Glow,
  accent: V3,
  dark: boolean,
  ink: string,
) {
  const faces = (sign: Sign | undefined, type: typeof TITLE): Word[] =>
    (sign?.lines ?? []).map((text, row, { length }) => ({
      text,
      type,
      size: sign?.size ?? 0,
      x: sign?.x ?? 0,
      y: (sign?.y ?? 0) - (length - 1 - row) * (sign?.size ?? 0) * 1.08,
      z: 6,
      tone: ink,
    }));
  // Names and months are letters that stand a little off the wall: the shadow first, then the face.
  const raised = (
    text: string,
    x: number,
    y: number,
    size: number,
    centered = false,
  ): [Word, Word] => [
    {
      text,
      type: NAME,
      size,
      x: x + 1.5,
      y: y + 2.4,
      z: 0,
      centered,
      tone: dark ? "rgba(5,4,3,.72)" : "rgba(70,62,55,.34)",
    },
    { text, type: NAME, size, x, y, z: -5, centered, tone: ink },
  ];
  return {
    signs: [...faces(p.title, TITLE), ...faces(p.axis, NAME)],
    months: Array.from({ length: p.cols }, (_, col) =>
      raised(
        `M${col}`,
        p.gx + (col + 0.5) * p.cellW,
        p.top - 15,
        p.month,
        true,
      ),
    ),
    names: p.names.map(({ text, size }, row) =>
      raised(text, ...nameAt(p, row), size),
    ),
    /** Each number in light ink, and in dark ink if its window gets bright enough for that. */
    numbers: cells.map((line, row) =>
      line.map((percent, col): Word[] => {
        if (percent === undefined) return [];
        const [x, y] = spotOn(p, windowAt(p, row, col));
        const step = seat.cell?.[0] === row && seat.cell[1] === col ? aside : 0;
        const light: Word = {
          text: `${percent}%`,
          type: NUMBER,
          size: p.number,
          centered: true,
          tone: "#fff4ea",
          x: x + step + (NUMBER.tight * p.number) / 2,
          y: y + p.number * 0.355,
          z: DEPTH,
        };
        return darkInk(glow, percent)
          ? [light, { ...light, tone: css(times(accent, 0.004)) }]
          : [light];
      }),
    ),
  };
}

interface Art {
  parts: Parts;
  signs: Sprite[][];
  words: ReturnType<typeof wordsOf>;
  write: ReturnType<typeof printWords>;
  glow: Glow;
  cells: Cells;
  wall: ReturnType<typeof paintWall>;
  panes: ReturnType<typeof paintPanes>;
  lights: ReturnType<typeof makeLights>;
  street: (x: number, y: number) => number;
  walker: HTMLCanvasElement;
}

/** Somebody on the other side of a blind, out of focus. */
function paintWalker() {
  const pen = document.createElement("canvas").getContext("2d");
  if (!pen) throw new Error("This browser has no canvas to draw on.");
  pen.canvas.width = 220;
  pen.canvas.height = 260;
  pen.shadowColor = "rgba(24,6,0,.74)";
  pen.shadowBlur = 15;
  pen.shadowOffsetX = 1000;
  pen.translate(-890, 0);
  pen.beginPath();
  pen.ellipse(0, 54, 25, 31, 0.08, 0, 7);
  pen.ellipse(8, 60, 21, 24, 0, 0, 7);
  pen.moveTo(-15, 76);
  pen.bezierCurveTo(-17, 98, -58, 98, -64, 134);
  pen.bezierCurveTo(-70, 176, -62, 220, -62, 280);
  pen.lineTo(58, 280);
  pen.bezierCurveTo(60, 220, 68, 172, 60, 132);
  pen.bezierCurveTo(54, 100, 18, 98, 16, 76);
  pen.fill();
  return pen.canvas;
}

function drawHouse(pen: Pen, art: Art, now: Now, dark: boolean) {
  const { parts, cells, wall, panes, lights, street, words, write } = art;
  const { plan: p } = parts;
  const { view, on, shown } = now;
  const at = project(p, view);
  const { glow } = art;
  const { vw, vh } = p;
  pen.clearRect(0, 0, vw, vh);
  // "high" would build a whole set of smaller copies of every picture for each frame, for no visible gain.
  pen.imageSmoothingQuality = "low";
  const [, eaves] = at(0, p.roof);
  if (eaves > 0) {
    drawRoof(pen, p, view, dark);
    for (const sign of art.signs) drawSign(pen, p, sign, view);
    for (const word of words.signs) write(pen, word, view);
  }

  // The wall: its plaster times the light that falls on it
  {
    const { box } = wall;
    const [x, y] = at(box.x, box.y);
    const [w, h] = [box.w * view.k, box.h * view.k];
    const light = lights.pen.canvas;
    pen.save();
    pen.beginPath();
    pen.rect(x, y, w, h);
    pen.clip();
    pen.drawImage(
      light,
      x - 3.5 * view.k,
      y - 3.5 * view.k,
      light.width * 7 * view.k,
      light.height * 7 * view.k,
    );
    pen.globalCompositeOperation = "multiply";
    pen.drawImage(wall.canvas, x, y, w, h);
    pen.restore();
  }

  for (const [shadow, face] of words.months) {
    write(pen, shadow, view);
    write(pen, face, view, 0.8);
  }
  for (const pair of words.names)
    for (const word of pair) write(pen, word, view);

  const inside = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    rim: number,
  ) => x1 > -rim && x0 < vw + rim && y1 > -rim && y0 < vh + rim;
  const stone: V3 = dark ? [0.5, 0.485, 0.465] : [0.7, 0.68, 0.655];
  for (let row = 0; row < p.rows; row++)
    for (let col = 0; col < p.cols; col++) {
      const o = windowAt(p, row, col);
      const [x0, y0] = at(o.x, o.y);
      const [x1, y1] = at(o.x + o.w, o.y + o.h);
      if (!inside(x0, y0, x1, y1, 60)) continue;
      const percent = cells[row][col];
      const power = on[row]?.[col] ?? 0;
      const lamp = percent === undefined ? 0 : lampOf(percent) * power;
      const air = street(o.x + o.w / 2, o.y + o.h);
      const base = times(stone, air);
      // At dusk the lamp wins over the gray of the stone, as it does on the wall.
      const loss = dark ? 0 : 0.5 * Math.min(1, lamp);
      const beam = (most: number, share: number) =>
        dark
          ? glow(Math.min(most, lamp * share))
          : times(blend(glow(1), glow(1.7), 0.5), Math.min(1, lamp * share));

      if (percent !== undefined) {
        const q = sizeAt(view, DEPTH);
        const [u0, v0] = at(o.x, o.y, DEPTH);
        const [u1, v1] = at(o.x + o.w, o.y + o.h, DEPTH);
        pen.save();
        pen.beginPath();
        pen.rect(x0, y0, x1 - x0, y1 - y0);
        pen.clip();
        const near = css(
          plus(times(beam(1.3, 0.95), 0.72), times(base, 0.6 - loss / 2)),
        );
        const far = css(
          plus(times(beam(1, 0.6), 0.34), times(base, 0.95 - loss)),
        );
        const side = (from: readonly [number, number, number, number]) =>
          ramp(pen, from, [
            [0, near],
            [1, far],
          ]);
        if (u0 > x0)
          polygon(
            pen,
            [
              [x0, y0],
              [u0, v0],
              [u0, v1],
              [x0, y1],
            ],
            side([u0, 0, x0 - 0.01, 0]),
          );
        if (u1 < x1)
          polygon(
            pen,
            [
              [x1, y0],
              [u1, v0],
              [u1, v1],
              [x1, y1],
            ],
            side([u1, 0, x1 + 0.01, 0]),
          );
        if (v0 > y0)
          polygon(
            pen,
            [
              [x0, y0],
              [x1, y0],
              [u1, v0],
              [u0, v0],
            ],
            side([0, v0, 0, y0 - 0.01]),
          );
        if (v1 < y1)
          polygon(
            pen,
            [
              [x0, y1],
              [x1, y1],
              [u1, v1],
              [u0, v1],
            ],
            side([0, v1, 0, y1 + 0.01]),
          );
        const pane = panes.panes[row][col];
        if (!pane || power < 1)
          pen.drawImage(panes.unlit, u0, v0, u1 - u0, v1 - v0);
        if (pane && power > 0) {
          pen.globalAlpha = Math.min(1, power) ** 0.62;
          pen.drawImage(pane.lit, u0, v0, u1 - u0, v1 - v0);
          pen.globalAlpha = 1;
          if (power > 1) {
            pen.globalCompositeOperation = "lighter";
            pen.globalAlpha = (power - 1) * 1.4;
            pen.drawImage(pane.lit, u0, v0, u1 - u0, v1 - v0);
            pen.globalAlpha = 1;
            pen.globalCompositeOperation = "source-over";
          }
        }
        if (
          now.walker !== undefined &&
          parts.walked?.[0] === row &&
          parts.walked[1] === col
        ) {
          const size = (o.h / 205) * q;
          const step = Math.abs(Math.sin(now.walker * Math.PI * 3));
          const x = mix(u0 - 62 * size, u1 + 62 * size, now.walker);
          pen.drawImage(
            art.walker,
            x - 110 * size,
            v0 + (o.h * 0.1 - step * 2.4) * q,
            220 * size,
            260 * size,
          );
        }
        // The edge above throws its shadow on the blind.
        pen.fillStyle = ramp(
          pen,
          [0, y0, 0, y0 + 20 * view.k],
          [
            [0, `rgba(8,3,1,${(0.62 - 0.4 * Math.min(1, lamp)).toFixed(3)})`],
            [1, "rgba(8,3,1,0)"],
          ],
        );
        pen.fillRect(x0, y0, x1 - x0, 20 * view.k);

        pen.restore();
      }

      // The sill, and the light that falls on it
      const reach = Math.min(9, (p.cellW - o.w) * 0.27);
      const [a0, b0] = at(o.x - reach, o.y + o.h);
      const [a1] = at(o.x + o.w + reach, o.y + o.h);
      const [c0, d0] = at(o.x - reach, o.y + o.h, -SILL);
      const [c1] = at(o.x + o.w + reach, o.y + o.h, -SILL);
      const thick = 9.5 * sizeAt(view, -SILL);
      const flat = times(stone, air * 1.25 + (dark ? 0.02 : 0.05));
      polygon(
        pen,
        [
          [a0, b0],
          [a1, b0],
          [c1, d0],
          [c0, d0],
        ],
        ramp(
          pen,
          [0, b0, 0, d0 + 0.01],
          [
            [0, css(plus(times(beam(1.35, 1), 0.9), times(flat, 0.8 - loss)))],
            [1, css(plus(times(beam(1.1, 0.85), 0.5), times(flat, 1 - loss)))],
          ],
        ),
      );
      pen.fillStyle = ramp(
        pen,
        [0, d0, 0, d0 + thick],
        [
          [
            0,
            css(plus(times(flat, 1.35), times(glow(Math.min(1, lamp)), 0.16))),
          ],
          [0.16, css(times(flat, 0.72))],
          [1, css(times(flat, 0.36))],
        ],
      );
      pen.fillRect(c0, d0, c1 - c0, thick);
      if (lamp > 0.02) {
        const line = pen.createLinearGradient(c0, 0, c1, 0);
        line.addColorStop(0, css(glow(dark ? 1 : 1.7), 0));
        line.addColorStop(
          0.5,
          css(
            dark ? glow(Math.min(1.5, lamp * 1.1)) : glow(1.7),
            0.85 * (dark ? 1 : Math.min(1, lamp)),
          ),
        );
        line.addColorStop(1, css(glow(dark ? 1 : 1.7), 0));
        pen.fillStyle = line;
        pen.fillRect(c0, d0 - 0.7 * view.k, c1 - c0, 1.5 * view.k);
      }
    }

  // Bright windows bleed into the night air.
  pen.globalCompositeOperation = "lighter";
  for (let row = 0; row < p.rows; row++)
    for (let col = 0; col < p.cols; col++) {
      const halo = panes.panes[row]?.[col]?.halo;
      const power = on[row]?.[col] ?? 0;
      if (!halo || power <= 0) continue;
      const o = windowAt(p, row, col);
      const [x0, y0] = at(o.x - HALO, o.y - HALO);
      const [x1, y1] = at(o.x + o.w + HALO, o.y + o.h + HALO);
      if (!inside(x0, y0, x1, y1, 0)) continue;
      pen.globalAlpha = Math.min(1, power) * (dark ? 0.42 : 0.3);
      pen.drawImage(halo, x0, y0, x1 - x0, y1 - y0);
    }
  pen.globalAlpha = 1;
  pen.globalCompositeOperation = "source-over";

  // The numbers come last, so that no light lies over them.
  for (let row = 0; row < p.rows; row++)
    for (let col = 0; col < p.cols; col++) {
      const percent = cells[row][col];
      const show = shown[row]?.[col] ?? 0;
      if (percent === undefined || show <= 0) continue;
      const o = windowAt(p, row, col);
      const [x0, y0] = at(o.x, o.y);
      const [x1, y1] = at(o.x + o.w, o.y + o.h);
      if (!inside(x0, y0, x1, y1, 0)) continue;
      const power = on[row]?.[col] ?? 0;
      const [light, heavy] = words.numbers[row][col];
      pen.save();
      pen.beginPath();
      pen.rect(x0, y0, x1 - x0, y1 - y0);
      pen.clip();
      // Without its lamp a dark number would sink into the blind: until the lamp is up, it is a light one.
      const dim = heavy ? clamp((power - 0.34) / 0.22) : 0;
      write(pen, light, view, show * (1 - dim));
      if (heavy) write(pen, heavy, view, show * dim);
      pen.restore();
    }
  if (p.ground) lantern(pen, p, view, dark);
}

/** The lantern beside the front door. Its light is plain: the color belongs to the windows. */
function lantern(pen: Pen, p: Plan, view: View, dark: boolean) {
  const [lx, ly] = doorOf(p).lamp;
  const at = project(p, view);
  const q = sizeAt(view, -18);
  const [x, y] = at(lx, ly, -18);
  const [wx, wy] = at(lx, ly - 24);
  pen.fillStyle = dark ? "#0e0d0c" : "#2b2826";
  pen.fillRect(wx - 5 * q, wy - 13 * q, 10 * q, 26 * q);
  pen.fillRect(
    Math.min(wx, x) - 2 * q,
    wy - 9 * q,
    Math.abs(wx - x) + 4 * q,
    4 * q,
  );
  const g = pen.createRadialGradient(x, y, 0, x, y, 92 * q);
  g.addColorStop(0, dark ? "rgba(255,240,216,.5)" : "rgba(255,244,226,.5)");
  g.addColorStop(0.2, dark ? "rgba(255,232,200,.17)" : "rgba(255,240,216,.2)");
  g.addColorStop(1, "rgba(255,232,200,0)");
  pen.fillStyle = g;
  pen.fillRect(x - 92 * q, y - 92 * q, 184 * q, 184 * q);
  polygon(
    pen,
    [
      [x - 12 * q, y - 16 * q],
      [x + 12 * q, y - 16 * q],
      [x + 8.5 * q, y + 18 * q],
      [x - 8.5 * q, y + 18 * q],
    ],
    ramp(
      pen,
      [0, y - 16 * q, 0, y + 18 * q],
      [
        [0, "#ffe9c8"],
        [0.5, "#fff8ea"],
        [1, "#f7d9ae"],
      ],
    ),
  );
  pen.fillStyle = dark ? "#0e0d0c" : "#2b2826";
  polygon(
    pen,
    [
      [x - 15 * q, y - 15 * q],
      [x + 15 * q, y - 15 * q],
      [x + 5 * q, y - 27 * q],
      [x - 5 * q, y - 27 * q],
    ],
    pen.fillStyle,
  );
  pen.fillRect(x - 10 * q, y + 17 * q, 20 * q, 4 * q);
  pen.fillRect(x - 1 * q, y - 16 * q, 2 * q, 34 * q);
}

const GENERIC = /^(system-ui|(ui-)?(sans-serif|serif|monospace))$/;
/** Holds the render until the letters are there. The house is drawn in the same step that lets go of it. */
function useLetters(name: string, text: string) {
  const { delayRender, continueRender } = useDelayRender();
  const { isRendering } = useRemotionEnvironment();
  const handle = useRef<number | null>(null);
  const family = /[,"']/.test(name) || GENERIC.test(name) ? name : `"${name}"`;
  const wanted = family + text;
  const [done, setDone] = useState({ wanted: "", round: 0 });
  useLayoutEffect(() => {
    let live = true;
    handle.current ??= delayRender(`Loading the letters on the house`);
    const setReady = () =>
      setDone(({ round }) => ({ wanted, round: round + 1 }));
    const bare = (from: string) =>
      from
        .split(",")[0]
        .trim()
        .replace(/^["']|["']$/g, "");
    const wait = async () => {
      for (let round = 0; live; round++) {
        if (
          [...document.fonts].some((face) => bare(face.family) === bare(family))
        ) {
          const files = await Promise.allSettled(
            [600, 700].map((weight) =>
              document.fonts.load(`${weight} 40px ${family}`, text),
            ),
          );
          if (!live) return;
          if (
            files.every(
              (file) => file.status === "fulfilled" && file.value.length > 0,
            )
          )
            return setReady();
          // A face that lacks one of the letters falls back for it, the same way every time.
          if (round > 60) return setReady();
        } else if (name !== SCENE_FONT && round > 20) {
          // Nothing of that name is on its way, so it is installed on this computer or set in the fallback.
          return setReady();
        }
        // The preview does not wait for a slow connection. It draws again once the letters arrive.
        if (!isRendering && round === 30) setReady();
        await new Promise((next) => setTimeout(next, 50));
      }
    };
    wait();
    return () => {
      live = false;
      if (handle.current !== null) continueRender(handle.current);
      handle.current = null;
    };
  }, [name, family, text, wanted, isRendering, delayRender, continueRender]);
  const drawn = useCallback(() => {
    if (handle.current !== null) continueRender(handle.current);
    handle.current = null;
  }, [continueRender]);
  // Letters that arrived for another typeface do not count.
  return { family, ready: done.wanted === wanted ? done.round : 0, drawn };
}

export function House({
  scene,
  title,
  labels,
  cells,
  rows,
  pace,
  latestOnly,
  fontFamily = SCENE_FONT,
}: {
  scene: ReturnType<typeof useProductMotion>;
  title: string;
  labels: string[];
  /** Whole percentages, and nothing where there is no data. */
  cells: Cells;
  rows: ResolvedElement[];
  /** Frames in which the whole house lights up. The camera takes its speed from them. */
  pace: number;
  latestOnly: boolean;
  fontFamily?: string;
}) {
  const { width, height, frame, dark, color, accent, background, scale } =
    scene;
  const { isRendering } = useRemotionEnvironment();
  const sky = useRef<HTMLCanvasElement>(null);
  const house = useRef<HTMLCanvasElement>(null);
  const cat = useRef<HTMLCanvasElement>(null);
  const given = JSON.stringify([cells, labels, title]);
  const { family, ready, drawn } = useLetters(
    fontFamily,
    `${labels.join("")}${title}0123456789%M…`,
  );
  const density =
    (Math.sqrt(width * height) / 1440) *
    (isRendering && typeof window !== "undefined"
      ? window.devicePixelRatio
      : 1);

  const art = useMemo(() => {
    if (!ready || typeof document === "undefined") return null;
    const [read, labels, title] = JSON.parse(given) as [
      (number | null)[][],
      string[],
      string,
    ];
    const cells = read.map((row) => row.map((v) => v ?? undefined));
    const plan = makePlan(width, height, cells, labels, title, {
      family,
      scale,
    });
    const pen = document.createElement("canvas").getContext("2d");
    if (!pen) return null;
    const tone = readColor(accent);
    const glow = makeGlow(tone);
    const parts = cast(plan, cells, glow, family, pen);
    const words = wordsOf(parts, cells, glow, tone, dark, color);
    const all = [
      ...words.signs,
      ...[...words.months, ...words.names, ...words.numbers.flat()].flat(),
    ];
    return {
      glow,
      parts,
      words,
      write: printWords(plan, all, family, nearOf(plan), density),
      /** How far back the camera has to be for each name. */
      shows: plan.names.map((_, row) => nameShows(plan, cells, row)),
      cells,
      wall: paintWall(plan, cells, dark, density),
      panes: paintPanes(plan, cells, glow, dark, density),
      lights: makeLights(plan, cells, glow, dark),
      street: streetLight(plan, dark),
      signs: [
        paintSign(plan, plan.title, TITLE, family, dark, density),
        plan.axis
          ? paintSign(plan, plan.axis, NAME, family, dark, density)
          : [],
      ],
      walker: paintWalker(),
    };
  }, [
    ready,
    given,
    width,
    height,
    family,
    scale,
    accent,
    color,
    dark,
    density,
  ]);

  useLayoutEffect(() => {
    // With a colour behind the house there is no sky to paint.
    if (background !== undefined) return;
    const pen = sky.current?.getContext("2d");
    if (!pen || !art) return;
    const { vw, vh } = art.parts.plan;
    pen.canvas.width = Math.round(vw * density);
    pen.canvas.height = Math.round(vh * density);
    pen.setTransform(pen.canvas.width / vw, 0, 0, pen.canvas.height / vh, 0, 0);
    paintSky(pen, art.parts.plan, dark);
  }, [art, density, dark, background]);

  const before = useRef<{ art: unknown; key: string } | null>(null);
  const seen = useRef<{ art: unknown; key: string } | null>(null);
  useLayoutEffect(() => {
    const pen = house.current?.getContext("2d");
    const top = cat.current?.getContext("2d");
    if (!pen || !top || !art) return;
    const { parts } = art;
    const { plan, failing, slow, walked, seat } = parts;
    const is = (point: Point | undefined, row: number, col: number) =>
      point?.[0] === row && point[1] === col;
    const { ride, back, still } = tripAt(frame, rows, art.shows, pace);
    const view = viewAt(plan, art.cells, ride, back, latestOnly);
    // All lamps are on and the camera stands. Now somebody walks past a window, if there is time for it, and after
    // that the last lamp fails.
    const end = Math.max(still, ...rows.map((row) => row.end));
    const walks = scene.length - end >= 73;
    const quiet = end + (walks ? (walked ? 31 : 12) : 0);
    const after = frame - quiet;
    // A scene cut right after the last row has no time for the lamp to come back, so it stays on.
    const plays = scene.length - quiet >= 42;
    const shown: number[][] = [];
    const on = art.cells.map((line, r) => {
      const row = rows[r];
      const last = latestOnly ? newestOf(line) : Math.max(0, line.length - 1);
      const progress = row.progress(frame);
      const beat = clamp(row.length / 15, 0.4, 2.2);
      // The top floor has the most time. Its lamps go on one by one, just ahead of the camera.
      const spread = r === 0 && !latestOnly ? 0.6 : 0.42;
      shown.push([]);
      return line.map((_, col) => {
        const offset = last ? (col / last) * spread : 0;
        const share =
          latestOnly && col < last
            ? 1
            : motionClamp(
                (progress - offset) / (last || spread > 0.5 ? 1 - spread : 1),
              );
        const reveal = motionEase(share);
        shown[r][col] = reveal;
        if (is(failing, r, col) && plays && after > 4)
          return curve(FAILING, after);
        if (latestOnly && col < last) return 1;
        const since = (frame - row.start - offset * row.length) / beat;
        if (r === 0 && col === (latestOnly ? last : 0))
          return curve(AT_ONCE, since);
        if (is(slow, r, col)) return curve(SLOW, since);
        return reveal < 1 ? reveal * (1 + 0.5 * share * (1 - share)) : 1;
      });
    });
    const share = (frame - end - 7.5) / 22.5;
    const walker =
      walked && walks && share > 0 && share < 1 ? share : undefined;
    // Nothing is drawn twice: as long as all of this stays exactly the same, the picture stays too.
    const key = JSON.stringify([view, on, shown, walker, density]);
    const fit = (canvas: HTMLCanvasElement) => {
      const [w, h] = [
        Math.round(plan.vw * density),
        Math.round(plan.vh * density),
      ];
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        return true;
      }
    };
    const fresh = fit(pen.canvas);
    const resized = fit(top.canvas);
    const px = pen.canvas.width / plan.vw;
    if (fresh || before.current?.art !== art || before.current.key !== key) {
      pen.setTransform(px, 0, 0, px, 0, 0);
      shine(art.lights, on, dark);
      drawHouse(pen, art, { view, on, shown, walker }, dark);
      before.current = { art, key };
    }

    // She looks away, turns her head when the lamp fails, blinks once and flicks her tail.
    const turn = plays ? after - 8.4 : after + 4;
    const pose: CatPose = {
      yaw: -1 + motionEase(turn / 6),
      eyes:
        motionClamp((turn - 3) / 2) *
        (1 -
          curve(
            [
              [30, 0],
              [32, 1],
              [33.4, 1],
              [36, 0],
            ],
            after,
          )),
      tail:
        0.5 * Math.sin(frame / 11) * (1 - motionClamp(after / 8)) +
        curve(
          [
            [35, 0],
            [38, 1],
            [41.5, -0.7],
            [45, 0.4],
            [49, 0],
          ],
          after,
        ),
      ear: curve(
        [
          [60, 0],
          [61.5, 1],
          [63.5, 0],
          [65, 0.8],
          [67, 0],
        ],
        after,
      ),
      rim: 0,
    };
    const behind = seat.cell
      ? [
          on[seat.cell[0]][seat.cell[1]],
          lampOf(art.cells[seat.cell[0]][seat.cell[1]] ?? 0),
        ]
      : [0, 0];
    pose.rim = behind[0];
    const sitting = JSON.stringify([view, pose, density]);
    if (resized || seen.current?.art !== art || seen.current.key !== sitting) {
      const z = seat.cell ? -12 : -2;
      const [x, y] = project(plan, view)(seat.x, seat.y, z);
      const q = sizeAt(view, z) * seat.size * px;
      top.setTransform(1, 0, 0, 1, 0, 0);
      top.clearRect(0, 0, top.canvas.width, top.canvas.height);
      top.setTransform(q, 0, 0, q, x * px, y * px);
      drawCat(top, art.glow, behind[1], pose, dark, !seat.cell);
      seen.current = { art, key: sitting };
    }
    drawn();
  });

  const layer = {
    position: "absolute",
    inset: 0,
    width: "100%",
    height: "100%",
  } as const;
  return (
    <div
      role="img"
      aria-label={`${title}. ${labels.map((name, row) => `${name}: ${(cells[row] ?? []).map((v) => (v === undefined ? "no data" : `${v}%`)).join(", ")}`).join(". ")}`}
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        background: background ?? (dark ? "#34322f" : "#c9c2ba"),
      }}
    >
      {background === undefined && <canvas ref={sky} style={layer} />}
      <canvas ref={house} style={layer} />
      <canvas ref={cat} style={layer} />
    </div>
  );
}
