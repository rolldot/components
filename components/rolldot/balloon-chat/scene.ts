import type { SceneTheme } from "@/lib/rolldot/scene-style";
import { type Body, ball, columns, type Shot } from "./film";
import {
  add,
  clamp,
  cross,
  linear,
  luminance,
  mix3,
  mul,
  norm,
  smooth,
  type V3,
} from "./math";
import {
  eyeOf,
  halfOf,
  type Key,
  type Pose,
  placed,
  poseOf,
  type Timing,
  turned,
  viewAt,
} from "./motion";
import type { Balloon, Plan } from "./plan";

export type Look = {
  dark: boolean;
  room: V3;
  accent: V3;
  accentInk: V3;
};

const WHITE = linear("#f1f0ec");
const BLACK = linear("#141312");
const DARK_INK = linear("#121110");
const PALE_INK = linear("#f4f3ef");

/**
 * Foil mirrors the dark parts of the room as well, and a light color looks dirty by that. So it gets more of the light
 * back. Darker ones like the orange stay as they are, and so do white and gray, which have no color to lose.
 */
const lifted = (c: V3) => {
  const [low, high] = [Math.min(...c), Math.max(...c, 1e-6)];
  const light = smooth((luminance(c) - 0.3) / 0.25);
  return mul(c, 1 + 0.7 * light * smooth(((high - low) / high) * 2));
};

export const lookOf = (
  theme: SceneTheme,
  accent: string,
  background?: string,
): Look => {
  const dark = theme === "dark";
  const signal = linear(accent);
  // Dark print on every colour that can carry it.
  const pale = luminance(signal) < 0.14;
  return {
    dark,
    room: background
      ? mul(linear(background), 0.8)
      : dark
        ? [0.165, 0.163, 0.16]
        : [0.5, 0.496, 0.487],
    accent: lifted(signal),
    accentInk: pale ? PALE_INK : mul(signal, 0.025),
  };
};

/** What the foil of a balloon is made of. */
const skinOf = (b: Balloon, look: Look) =>
  b.accent
    ? {
        colour: look.accent,
        ink: look.accentInk,
        skin: [0.52, 0.3, 1, 0.07] as const,
      }
    : b.side < 0
      ? { colour: WHITE, ink: DARK_INK, skin: [0.42, 0.28, 1, 0.07] as const }
      : { colour: BLACK, ink: PALE_INK, skin: [0.4, 0.32, 1, 0.07] as const };

const cordOf = (b: Balloon, tip: V3): readonly [V3, V3, V3] => {
  // Whoever speaks holds the other end, somewhere outside the picture.
  const end: V3 = [b.side * (Math.abs(b.floor[0]) + 9), 0, b.floor[2] + 1.5];
  const slack = clamp(1 - (tip[1] - 0.3) / 2.2);
  const middle: V3 = [
    tip[0] * 0.55 + end[0] * 0.45,
    tip[1] * 0.42 * (1 - slack) - 0.4 * slack,
    (tip[2] + end[2]) / 2 + slack * 1.6,
  ];
  return [tip, middle, end];
};

const bodyOf = (b: Balloon, pose: Pose, look: Look): Body => {
  const [x, y, z] = [
    turned(pose, [1, 0, 0]),
    turned(pose, [0, 1, 0]),
    turned(pose, [0, 0, 1]),
  ];
  const [low, high] = [
    placed(b, pose, [0, b.box.bottom, 0]),
    placed(b, pose, [0, b.box.top, 0]),
  ];
  const tall = norm(add(high, mul(low, -1)));
  const air = clamp(pose.air, 0.12, 1);
  return {
    air: pose.air,
    ahead: 0.5 * 4 * clamp(pose.air) * (1 - clamp(pose.air)) * 0.55,
    thick: pose.thick,
    mouth: b.tip,
    lean: pose.lean,
    bend: pose.bend,
    tip: pose.tip,
    turn: columns(x, y, z),
    cord: cordOf(b, add(pose.tip, turned(pose, [0, 0.02, 0]))),
    ...skinOf(b, look),
    seen: clamp((Math.max(...pose.thick) - 0.2) / 0.8),
    at: mul(add(low, high), 0.5),
    into: ball(x, tall, cross(x, tall), [
      ((b.box.right - b.box.left) / 2) * 1.08,
      ((b.box.top - b.box.bottom) / 2) * 1.06,
      Math.max(0.1, b.thick * air),
    ]),
  };
};

/** The scene at a moment, as the camera is given it. `at` is the moment of a part of the exposure. */
export const shotOf = (
  plan: Plan,
  timing: Timing,
  keys: readonly Key[],
  look: Look,
  now: number,
  at: (within: number) => number,
  scale: number,
): Shot => {
  const view = viewAt(keys, now);
  // Sharp is whoever is speaking, wherever the balloon is by now.
  const sharp = (i: number): V3 => {
    const b = plan.balloons[i];
    if (!b) return view.to;
    const pose = poseOf(plan, timing, i, now);
    return placed(b, pose, [
      0,
      (b.box.bottom + b.box.top) / 2,
      b.thick * clamp(pose.air),
    ]);
  };
  const away = view.away / scale;
  const eye = eyeOf({ ...view, away });
  const half = halfOf(plan.aspect);
  const size = away * half * Math.max(1, plan.aspect);
  // The lights stand around what is being looked at, as far off as the whole group needs them.
  const far = clamp((keys[keys.length - 1]?.away ?? 24) / 24, 0.6, 1.5);
  const centre: V3 = [0, view.to[1] * 0.8, plan.wall + 3];
  const lit = (v: V3): V3 => add(centre, mul(v, far));
  const day = look.dark ? 1 : 0.92;
  return {
    eye,
    to: view.to,
    roll: view.roll,
    half,
    focus: mix3(sharp(view.who), sharp(view.next), view.turn),
    open: view.open * away,
    lamp: {
      at: lit([-11, 15, 13]),
      size: 4.2 * far,
      colour: mul([1, 0.988, 0.965], 0.98 * day),
    },
    fill: { at: lit([13, 3, 15]), colour: mul([0.965, 0.98, 1], 0.27) },
    boxes: [
      {
        at: lit([-3, 15, 3.4]),
        u: mul([7.5, 0, 0.6], far),
        v: mul([0, 1.1, 2.5], far),
        colour: [3.4, 3.36, 3.3],
      },
      {
        at: lit([17, 1.5, 1]),
        u: mul([0.5, 0, -1.5], far),
        v: mul([0, 7, 0], far),
        colour: [1.5, 1.52, 1.55],
      },
    ],
    sky: look.dark ? [0.09, 0.091, 0.094] : [0.17, 0.17, 0.172],
    room: look.room,
    wall: plan.wall,
    // Bodies above the picture still throw their shadow into it.
    cover: Math.max(10, size * 2.1),
    gain: 1.5,
    glow: 0.05,
    vignette: look.dark ? 0.22 : 0.1,
    bodies: (within) =>
      plan.balloons.map((b, i) =>
        bodyOf(b, poseOf(plan, timing, i, at(within)), look),
      ),
    moving: now < timing.end - 0.2,
  };
};
