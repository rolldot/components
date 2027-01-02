"use client";

import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  AbsoluteFill,
  Freeze,
  HtmlInCanvas,
  type HtmlInCanvasOnInit,
  type HtmlInCanvasOnPaint,
  Internals,
  isHtmlInCanvasSupported,
  useDelayRender,
  useRemotionEnvironment,
} from "remotion";
import {
  SCENE_FPS,
  useCompositionFrames,
  useSceneConfig,
  useSceneFrame,
} from "@/lib/rolldot/frame-rate";
import { SampleApp, sampleFilm } from "./sample-app";

/**
 * Films your interface in one continuous camera move: macro lens, one lamp, real depth of field.
 *
 * Your interface stays ordinary React. Mark elements in it with attributes:
 *   data-shot="name"   the camera and the pointer can go there
 *   data-lift={60}     the element floats that many pixels above the screen (may change every frame)
 *   data-glow          the element throws its colour on its surroundings, optional strength: data-glow="0.8"
 *
 * Everything that moves has to come from the frame. CSS transitions and timers do not render.
 */

export type Place = "all" | (string & {}) | readonly [x: number, y: number];

export type Shot = {
  /** Second at which the camera arrives. */
  at: number;
  /** Seconds it stays with the target. It drifts slowly instead of standing still. Default: a third of the time until the next shot, longer if the pointer clicks. */
  hold?: number;
  /** A data-shot name, a point [x, y] in pixels of your interface, or "all" for the whole screen. */
  on: Place;
  /** Pixels of your interface that fit across the picture. Smaller is closer. Default: fits the target. */
  wide?: number;
  /** Move the target out of the middle, in pixels of your interface. */
  shift?: readonly [x: number, y: number];
  /** Degrees the camera stands to the right of the screen. Negative is left. */
  turn?: number;
  /** Degrees the screen leans back. */
  tilt?: number;
  /** Degrees the camera is rolled. */
  roll?: number;
  /** Depth of field. 0 is all sharp, 1 is the default. */
  blur?: number;
  /** How much of the screen around the target stays sharp, 0 to 1. */
  sharp?: number;
  /** Brightness of the lamp. 1 is the default. */
  light?: number;
};

export type Stop = {
  /** Second at which the pointer is there. */
  at: number;
  /** A data-shot name or a point [x, y] in pixels of your interface. */
  on: Exclude<Place, "all">;
  click?: boolean;
};

type Look = {
  /** Colour of the room behind the screen. Default: near black for a dark interface, neutral grey for a light one. */
  room?: string;
  /** Corner radius of the screen in pixels. */
  radius?: number;
  /** Depth of field of the whole film. 0 is all sharp, 1 is the default. Multiplies with the shots. */
  blur?: number;
  /** Brightness of the whole film. 1 is the default. Multiplies with the shots. */
  light?: number;
  /** Seconds until the lamp is fully on. 0 starts lit. */
  lightsOn?: number;
  /** How much fast movement blurs, from 0 to 1. 0.5, the default, is as much as a shutter that is open for half of every frame. 1 suits videos with 30 frames a second or less. */
  shutter?: number;
  /** Pictures averaged into every frame. More is smoother and slower. */
  samples?: number;
};

type Subject = {
  /** Your interface, filmed as the screen. Without it a sample app is shown, and `size`, `shots` and `pointer` must be left out. */
  children: ReactNode;
  /** Width and height of your interface in pixels. */
  size: readonly [width: number, height: number];
  /** Where the camera goes and when. Needed with `children`, and no two shots may have the same `at`. */
  shots: readonly Shot[];
  /** Stops of the mouse pointer in seconds: `at`, `on` and optional `click`. It fades out after the last stop. */
  pointer?: readonly Stop[];
};

/** Without children it films the app in sample-app.tsx, which shows how the attributes are used. */
export type CameraMoveProps = Look &
  (Subject | { [K in keyof Subject]?: undefined });
type FilmProps = Omit<Look, "blur" | "light"> & Subject;

/* ------------------------------------------------------------------ numbers */

type V3 = [number, number, number];
type Box = { x: number; y: number; w: number; h: number; z: number };

const pick = <T,>(list: readonly T[], i: number) => list[i] as T;
/** For what only fails when the graphics card or the page is gone. */
const must = <T,>(value: T | null | undefined): T => {
  if (value == null)
    throw new Error(
      "Camera Move: the browser has no graphics context left. Close other tabs or render with --concurrency=1.",
    );
  return value;
};
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const progress = (t: number, a: number, b: number) =>
  b <= a ? (t < a ? 0 : 1) : clamp((t - a) / (b - a));
const smooth = (k: number) => k * k * (3 - 2 * k);
/** Free space around a floating element in its texture. */
const PAD = 4;
/** The most pixels your interface may have on the graphics card: in a render or a paused preview, and while the preview plays. With more, a large interface would not hold 60 pictures a second. */
const DETAIL = { still: 6.4e7, playing: 1.2e7 };
/** The most texture pixels across one pixel of a floating part while the preview plays, unless the picture shows it larger. With more, the browser draws every letter of your interface so large that it takes longer than a picture lasts. */
const PART = 3.2;
/** Those textures grow in blocks, so an element that grows does not need a new one every frame. */
const BLOCK = 64;
const up = (x: number, step: number) => Math.ceil(x / step) * step;
const smoother = (k: number) => k * k * k * (k * (k * 6 - 15) + 10);
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const blend = (a: V3, ka: number, b: V3, kb: number): V3 => [
  a[0] * ka + b[0] * kb,
  a[1] * ka + b[1] * kb,
  a[2] * ka + b[2] * kb,
];
const minus = (a: V3, b: V3) => blend(a, 1, b, -1);
const normal = (v: V3): V3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** Points that fill the square evenly, however many are taken. */
const scatter = (i: number, s: number): [number, number] => [
  (s + i * 0.7548776662) % 1,
  (s * 1.7 + i * 0.569840291) % 1,
];
/** When a shutter that opens and closes softly takes its light, around the middle of the frame. A hard one turns every fast stroke into two. */
const exposure = (k: number) =>
  0.9 * Math.sign(k - 0.5) * (1 - Math.sqrt(1 - Math.abs(2 * k - 1)));
const linear = (v: number) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const toLight = ([r, g, b]: V3): V3 => [linear(r), linear(g), linear(b)];
const luma = (c: V3) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** A smooth curve through all values. It never stops at a shot, barely overshoots, and rolls out after the last one. */
const track = (points: readonly (readonly [time: number, value: number])[]) => {
  const n = points.length;
  const [t0, v0] = pick(points, 0);
  if (n === 1) return () => v0;
  const pieces = points.slice(1).map(([t, v], i) => {
    const [from, start] = pick(points, i);
    return { from, start, end: v, h: t - from, s: (v - start) / (t - from) };
  });
  const first = pick(pieces, 0);
  const last = pick(pieces, n - 2);
  // Slopes of the natural cubic spline, solved from left to right and back.
  const c = [0.5];
  const m = [1.5 * first.s];
  for (let i = 1; i < n; i++) {
    const before = pick(pieces, i - 1);
    const after = i < n - 1 ? pick(pieces, i) : null;
    const low = after ? after.h : 1;
    const right = after
      ? 3 * (after.h * before.s + before.h * after.s)
      : 3 * before.s;
    const w = (after ? 2 * (after.h + before.h) : 2) - low * pick(c, i - 1);
    c.push(after ? before.h / w : 0);
    m.push((right - low * pick(m, i - 1)) / w);
  }
  for (let i = n - 2; i >= 0; i--)
    m[i] = pick(m, i) - pick(c, i) * pick(m, i + 1);
  for (let i = 1; i < n - 1; i++) {
    const [before, after] = [pick(pieces, i - 1), pick(pieces, i)];
    const [a, b] = [Math.abs(before.s), Math.abs(after.s)];
    // Where the camera waits, it may drift by a few percent of the way ahead, however long it waits.
    const [waits, way] =
      a < b ? [before.h, b * after.h] : [after.h, a * before.h];
    const most =
      (before.s * after.s > 0 ? 3 * Math.min(a, b) : 0) +
      Math.min(0.25 * Math.max(a, b), (0.18 * way) / waits);
    m[i] = clamp(pick(m, i), -most, most);
  }
  // Leaves gently and lands gently.
  const start = clamp(pick(m, 0), -Math.abs(first.s), Math.abs(first.s));
  const land = clamp(
    pick(m, n - 1),
    -0.2 * Math.abs(last.s),
    0.2 * Math.abs(last.s),
  );
  m[0] = start;
  m[n - 1] = land;
  const roll = (x: number) => 0.9 * (1 - Math.exp(-x / 0.9));
  const tEnd = last.from + last.h;
  return (x: number) => {
    if (x <= t0) return v0 - start * roll(t0 - x);
    if (x >= tEnd) return last.end + land * roll(x - tEnd);
    let i = 0;
    while (i < n - 2 && x > pick(pieces, i).from + pick(pieces, i).h) i++;
    const piece = pick(pieces, i);
    const k = (x - piece.from) / piece.h;
    const k2 = k * k;
    const k3 = k2 * k;
    return (
      (2 * k3 - 3 * k2 + 1) * piece.start +
      (k3 - 2 * k2 + k) * piece.h * pick(m, i) +
      (3 * k2 - 2 * k3) * piece.end +
      (k3 - k2) * piece.h * pick(m, i + 1)
    );
  };
};

/* --------------------------------------------------------------- the camera */

/** Half the picture height at distance 1. The same feel in every format: 30 degrees in 16:9. */
const lens = (aspect: number) => Math.sqrt(0.12764 / aspect);
/** How much is in view at distance 1, whatever the format. */
const VIEW = 0.9527;
const POINTER_HEIGHT = 12;

type Film = ReturnType<typeof direct>;

/** Turns shots into functions of time. Lengths are in "units": the screen always has the same area, so every look is the same at every size. */
const direct = (input: {
  size: readonly [number, number];
  aspect: number;
  shots: readonly Shot[];
  boxes: (Box | null)[];
  /** How high each target floats right now, if it exists right now. The focus follows it. */
  heights: (number | null)[];
  stops: readonly Stop[];
  stopBoxes: (Box | null)[];
  lightsOn: number;
  bright: number;
}) => {
  const {
    size: [W, H],
    aspect,
    bright,
  } = input;
  const unit = Math.sqrt(W * H) / 1265;
  const place = (x: number, y: number): [number, number] => [
    (x - W / 2) / unit,
    (H / 2 - y) / unit,
  ];
  const half = lens(aspect);
  const wideToDistance = (wide: number) => wide / unit / (2 * half * aspect);

  const order = input.shots
    .map((shot, i) => ({ shot, box: input.boxes[i], height: input.heights[i] }))
    .sort((a, b) => a.shot.at - b.shot.at);
  const views = order.map(({ shot, box, height }, i) => {
    const all = shot.on === "all";
    const k = order.length > 1 ? i / (order.length - 1) : 0;
    const b = box ?? { x: 0, y: 0, w: W, h: H, z: 0 };
    const fit = all
      ? Math.max(W * (aspect >= 1 ? 1.25 : 1.12), H * 1.15 * aspect)
      : Array.isArray(shot.on)
        ? W * 0.52
        : Math.max(b.w * 1.3, b.h * 1.38 * aspect, W * 0.36);
    const d = wideToDistance(shot.wide ?? fit);
    const view = (d * VIEW) / 1265;
    const open = smooth(progress(view, 0.66, 1.5));
    const [sx, sy] = shot.shift ?? [0, 0];
    const [x, y] = place(b.x + b.w / 2 - sx, b.y + b.h / 2 - sy);
    const [fx, fy] = place(b.x + b.w / 2, b.y + b.h / 2);
    const z = b.z / unit;
    const side = i === 0 ? -1 : 1;
    const next = (order[i + 1]?.shot.at ?? shot.at) - shot.at;
    // Whoever clicks wants to see what it does: the camera waits for it.
    const clicks = input.stops
      .filter(
        (s) =>
          s.click &&
          s.at >= shot.at &&
          s.at < (order[i + 1]?.shot.at ?? shot.at),
      )
      .map((s) => s.at + 0.4 - shot.at);
    return {
      t: shot.at,
      stay: clamp(shot.hold ?? Math.max(next * 0.34, ...clicks), 0, next * 0.8),
      d,
      open,
      aim: [x, y, all ? 0 : z] as V3,
      turn: shot.turn ?? (all ? -9 * side : mix(24, -12, k)),
      tilt: shot.tilt ?? (all ? 15 : mix(41, 26, k)),
      roll: shot.roll ?? (all ? 0.8 * side : mix(-4.5, 1.6, k)),
      focus: [fx, fy, all ? 10 : (height ?? b.z) / unit] as V3,
      lens: 29 * Math.min(1, d / 800) * mix(1, 0.82, open) * (shot.blur ?? 1),
      sharp: clamp(shot.sharp ?? mix(0.66, 0.6, open)),
      lamp: {
        x: fx - open * 0.1 * (W / unit),
        y: fy + open * 0.19 * (H / unit),
        rx: 0.553 * d * (aspect >= 1 ? 1 : 0.85),
        ry: d * (aspect >= 1 ? 0.32 : 0.48),
      },
      // A white screen needs even light, a dark one needs a lamp.
      power:
        mix(mix(1.15, 1.5, open), mix(0.6, 0.45, open), bright) *
        (shot.light ?? 1),
      ambient:
        mix(mix(0.032, 0.17, open), mix(0.4, 0.5, open), bright) *
        mix(1, shot.light ?? 1, bright),
    };
  });
  // While it stays, the camera creeps closer and already leans towards the next shot.
  const keys = views.flatMap((v, i) => {
    const next = views[i + 1];
    if (!next || v.stay < 0.05) return [v];
    const lean = (a: number, b: number) => mix(a, b, 0.16);
    return [
      v,
      {
        ...v,
        t: v.t + v.stay,
        d: v.d * 0.975,
        turn: lean(v.turn, next.turn),
        tilt: lean(v.tilt, next.tilt),
        roll: lean(v.roll, next.roll),
      },
    ];
  });
  type View = (typeof views)[number];
  const curve = (get: (v: View) => number) =>
    track(keys.map((v) => [v.t, get(v)] as const));
  const path = {
    x: curve((v) => v.aim[0]),
    y: curve((v) => v.aim[1]),
    z: curve((v) => v.aim[2]),
    d: curve((v) => Math.log(v.d)),
    turn: curve((v) => v.turn),
    tilt: curve((v) => v.tilt),
    roll: curve((v) => v.roll),
  };

  /** Focus and light leave after the camera has left and are there before it arrives. */
  const between = (
    t: number,
    get: (v: View) => number,
    from: number,
    to: number,
  ) => {
    let value = get(pick(views, 0));
    views.slice(1).forEach((v, i) => {
      const before = pick(views, i);
      const start = before.t + before.stay;
      const k = smoother(
        progress(t, start + (v.t - start) * from, start + (v.t - start) * to),
      );
      if (k > 0) value = mix(value, get(v), k);
    });
    return value;
  };
  const rad = Math.PI / 180;

  const camera = (t: number) => {
    const target: V3 = [path.x(t), path.y(t), path.z(t)];
    const d = Math.exp(path.d(t));
    const [turn, tilt, roll] = [
      path.turn(t) * rad,
      path.tilt(t) * rad,
      path.roll(t) * rad,
    ];
    const eye: V3 = [
      target[0] + d * Math.sin(turn) * Math.cos(tilt),
      target[1] - d * Math.sin(tilt),
      target[2] + d * Math.cos(turn) * Math.cos(tilt),
    ];
    const forward = normal(minus(target, eye));
    const right0 = normal(cross(forward, [0, 1, 0]));
    const up0 = cross(right0, forward);
    const [c, s] = [Math.cos(roll), Math.sin(roll)];
    const right = blend(right0, c, up0, s);
    const up = blend(up0, c, right0, -s);
    return { eye, forward, right, up, d };
  };
  const focus = (t: number) => {
    const f = (get: (v: View) => number) => between(t, get, 0.2, 0.62);
    return {
      point: [
        f((v) => v.focus[0]),
        f((v) => v.focus[1]),
        f((v) => v.focus[2]),
      ] as V3,
      lens: f((v) => v.lens),
      sharp: f((v) => v.sharp),
    };
  };
  const light = (t: number) => {
    const f = (get: (v: View) => number) => between(t, get, 0.18, 0.92);
    // A light interface starts in dim daylight, a dark one in the dark.
    const on =
      input.lightsOn > 0
        ? mix(
            0.55 * bright,
            1,
            smooth(progress(t, -0.2 * input.lightsOn, input.lightsOn)),
          )
        : 1;
    return {
      x: f((v) => v.lamp.x),
      y: f((v) => v.lamp.y),
      rx: f((v) => v.lamp.rx),
      ry: f((v) => v.lamp.ry),
      power: on * f((v) => v.power),
      ambient: on * f((v) => v.ambient),
      open: on * f((v) => v.open),
      on,
    };
  };

  const stops = input.stops
    .map((stop, i) => {
      const b = input.stopBoxes[i] ?? { x: 0, y: 0, w: 0, h: 0, z: 0 };
      // Down and right of the middle, so the pointer does not cover the label. It floats, which lifts it in the picture.
      const [x, y] = place(
        b.x + b.w / 2 + Math.min(b.w * 0.34, 58 * unit),
        b.y + b.h / 2 + Math.min(b.h * 0.42, 15 * unit),
      );
      return { t: stop.at, x, y, z: b.z / unit, click: stop.click ?? false };
    })
    .sort((a, b) => a.t - b.t);
  const [enter, exit] = [stops[0], stops[stops.length - 1]];
  const pointerSize = exit
    ? clamp(Math.exp(path.d(exit.t)) * VIEW * 0.065, 34, 96)
    : 0;
  const pointer = (t: number) => {
    if (!enter || !exit || t < enter.t) return null;
    let { x, y, z } = enter;
    for (let i = 1; i < stops.length; i++) {
      const [a, b] = [pick(stops, i - 1), pick(stops, i)];
      const far = Math.hypot(b.x - a.x, b.y - a.y);
      const quarter = (b.t - a.t) / 4;
      const arrive = b.t - Math.min(b.click ? 0.22 : 0, quarter);
      const leave = Math.max(
        a.t + Math.min(a.click ? 0.28 : 0, quarter),
        arrive - clamp(0.62 + far / 1300, 0.62, 1.3),
      );
      const k = smoother(progress(t, leave, arrive));
      if (k <= 0) break;
      const bend = Math.sin(Math.PI * k) * far * 0.1;
      x = mix(a.x, b.x, k) + (bend * (b.y - a.y)) / (far || 1);
      y = mix(a.y, b.y, k) - (bend * (b.x - a.x)) / (far || 1);
      z = mix(a.z, b.z, k);
    }
    const gone = smooth(progress(t, exit.t + 0.35, exit.t + 1.45));
    const press = clamp(
      stops.reduce(
        (sum, s) => sum + (s.click ? Math.exp(-(((t - s.t) / 0.08) ** 2)) : 0),
        0,
      ),
    );
    return {
      x: x + gone * 40,
      y: y - gone * 60,
      floor: z,
      z: z + POINTER_HEIGHT - press * 8,
      alpha: smooth(progress(t, enter.t, enter.t + 0.25)) * (1 - gone),
      size: pointerSize * (1 - press * 0.12),
    };
  };

  const closest = Math.min(...views.map((v) => v.d));
  return {
    unit,
    place,
    half,
    camera,
    focus,
    light,
    pointer,
    /** Output pixels per interface pixel at the closest shot, for an output 1 pixel wide. */ zoom:
      1 / (closest * 2 * half * aspect * unit),
  };
};

/* -------------------------------------------------------------- the picture */

const LAYER_VERTEX = `#version 300 es
in vec2 p;
uniform vec4 uRect;      // left, top, width, height
uniform float uZ;
uniform mat4 uView;
uniform vec2 uProj;
uniform vec3 uPlane;     // the plane that is sharp, as 1/depth = x + y*sx + z*sy
uniform vec2 uLens;
uniform vec2 uJitter;
out vec2 vPx; out vec3 vWorld; out float vDepth; out float vSharp;
void main(){
  vPx = p * uRect.zw;
  vWorld = vec3(uRect.x + vPx.x, uRect.y - vPx.y, uZ);
  vec4 v = uView * vec4(vWorld, 1.);
  float d = -v.z;
  vDepth = d;
  vSharp = uPlane.x * d + uPlane.y * v.x + uPlane.z * v.y;
  gl_Position = vec4((v.xy - uLens + uLens * vSharp) * uProj + uJitter * d, 0., d);
}`;

const LAYER_FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vPx; in vec3 vWorld; in float vDepth; in float vSharp;
out vec4 o;
uniform sampler2D uTex;
uniform vec4 uUv;
uniform vec2 uSize;
uniform float uRadius;
uniform int uKind;           // 0 surface, 1 side wall, 2 pointer, 3 pointer shadow, 4 shadow in the room
uniform float uUp;           // 0 lies on the screen .. 1 floats
uniform float uScreen;       // 1 for the screen itself
uniform vec4 uBack;          // what is behind transparent parts, opacity of the element
uniform float uAlpha;
uniform vec3 uEye;
uniform vec2 uFocus;         // lens radius in output pixels at distance 1, 1/sqrt(samples)
uniform vec4 uLamp;
uniform vec2 uPower;         // lamp, ambient
uniform int uOver;           // how many layers float above this one
uniform vec4 uOverRect[16];
uniform vec3 uOverMore[16];  // radius, height, opacity
uniform float uShadow;
uniform int uGlows;
uniform vec4 uGlow[4];       // x, y, z, strength
uniform vec4 uGlowColor[4];  // colour, size
uniform vec4 uWall;          // colour, 0 top edge .. 1 bottom
uniform float uPale;         // 0 black surface .. 1 white

vec3 lin(vec3 c){ return mix(c/12.92, pow((max(c,0.)+.055)/1.055, vec3(2.4)), step(.04045, c)); }
float box(vec2 q, vec2 b, float r){ vec2 d = abs(q) - b + r; return length(max(d,0.)) + min(max(d.x,d.y),0.) - r; }
float sq(float x){ return x*x; }

float lamp(vec2 w){
  vec2 q = (w - uLamp.xy) / uLamp.zw;
  float r = dot(q,q);
  return exp(-r * 1.15) * .86 + .14 / (1. + r * 1.6);
}
// The lamp stands up and to the left: whatever floats throws its shadow down and to the right.
float shade(vec2 w, vec4 rect, float r, float z){
  if (z < .01) return 0.;
  vec2 mid = vec2(rect.x + rect.z*.5, rect.y - rect.w*.5);
  float wide = box(w - mid - vec2(.22,-.5)*z, rect.zw*.5 + z*.1, r + z*.1);
  float close = box(w - mid - vec2(.06,-.14)*z, rect.zw*.5, r);
  float s = .66 * (1. - smoothstep(-z*.9, z*1.15, wide)) + .34 * (1. - smoothstep(-z*.2, z*.3, close));
  return clamp(s, 0., 1.) * smoothstep(0., 3., z);
}

void main(){
  float blur = uFocus.x * abs(1. - vSharp) / vDepth;
  float k = max(1., blur * uFocus.y * 1.9);
  vec2 q = vPx - uSize*.5;
  float d = box(q, uSize*.5, uRadius);
  float px = max(length(vec2(dFdx(vPx.x), dFdy(vPx.x))), length(vec2(dFdx(vPx.y), dFdy(vPx.y))));
  float soft = px * k * .75;
  float a = uKind >= 2 ? 1. : 1. - smoothstep(-soft, soft, d);
  if (a <= 0.) discard;
  if (uKind == 4) { o = vec4(0., 0., 0., uAlpha * shade(vWorld.xy, uOverRect[0], uOverMore[0].x, -vWorld.z)); return; }

  vec2 e = vec2(1.5, 0.);
  vec2 edge = normalize(vec2(box(q+e.xy,uSize*.5,uRadius)-box(q-e.xy,uSize*.5,uRadius), -(box(q+e.yx,uSize*.5,uRadius)-box(q-e.yx,uSize*.5,uRadius))) + 1e-5);
  float facing = clamp(dot(edge, normalize(vec2(-.35, .94))) * .5 + .5, 0., 1.);
  float key = lamp(vWorld.xy);
  float light = uPower.y + uPower.x * key;
  // White has to stay white. Dark surfaces may take the warmth of the lamp.
  vec3 warm = mix(vec3(1.0, .974, .957), vec3(1.0, .995, .99), uPale);

  if (uKind == 1) {
    if (d < -uRadius - 30.) discard;
    vec3 wall = (uWall.rgb * mix(.66, .42, uWall.w) + mix(.055, .012, uWall.w) * (1. - uPale)) * mix(.25 + 1.5*facing*facing, .8 + .3*facing*facing, uPale);
    o = vec4(warm * wall * (light + uPower.x * .1), 1.) * a * uAlpha;
    return;
  }

  vec2 uv = uUv.xy + uUv.zw * (vPx / uSize);
  if (uKind == 3) { float s = textureLod(uTex, uv, 5.2).a * .5 + textureLod(uTex, uv, 6.4).a * .5; o = vec4(0., 0., 0., s * .5 * uAlpha); return; }
  vec4 tex = textureGrad(uTex, uv, dFdx(uv)*k, dFdy(uv)*k);
  if (uKind == 2) { o = vec4(lin(tex.rgb / max(tex.a, .001)) * (uPower.y + uPower.x * .92), 1.) * tex.a * uAlpha; return; }

  float seen = clamp(tex.a / uBack.a, 0., 1.);
  vec3 base = lin(tex.rgb / uBack.a + uBack.rgb * (1. - seen));
  float dark = 1.;
  for (int i = 0; i < 16; i++) {
    if (i >= uOver) break;
    dark *= 1. - uShadow * uOverMore[i].z * shade(vWorld.xy, uOverRect[i], uOverMore[i].x, uOverMore[i].y - vWorld.z);
  }
  // Dark surfaces catch a little more light when they rise.
  if (uScreen < .5) {
    float top = 1. - vPx.y / uSize.y;
    base += vec3(.0064,.0061,.0058) * uUp * (.5 + .5*top*top);
    light *= 1. + .1 * uUp;
  }
  vec3 c = base * light * dark * warm;

  // A soft box reflected in the surface. It slides over the glass as the camera moves.
  vec3 V = normalize(uEye - vWorld);
  vec3 R = vec3(-V.xy, V.z);
  float fresnel = .035 + .5 * sq(sq(clamp(1. - V.z, 0., 1.)));
  float softbox = exp(-sq((R.x + .30) / .34)) * exp(-sq((R.y - .62) / .30));
  c += warm * fresnel * (softbox * .15 + .005) * dark * (uPower.x * (.35 + .65*key));

  for (int i = 0; i < 4; i++) {
    if (i >= uGlows) break;
    vec3 g = uGlow[i].xyz - vWorld;
    float reach = 900. * sq(uGlowColor[i].w);
    c += uGlowColor[i].rgb * uGlow[i].w * reach / (reach + dot(g,g)) * (.012 + base * .9) * dark;
  }

  // Polished edge.
  float w = mix(1.25, 1.5, uScreen);
  float rim = smoothstep(-w - soft, -w*.35, d);
  c += warm * rim * (.10 + facing * facing * facing) * mix(.26 * uUp, .20, uScreen) * (light + .03);

  o = vec4(max(c, 0.), 1.) * a * uAlpha;
}`;

const FULL_VERTEX = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = p; gl_Position = vec4(p*2.-1., 0., 1.); }`;

const ROOM_FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform vec3 uRoom; uniform float uPool; uniform float uAspect;
void main(){
  vec2 q = (uv - vec2(.4,.86)) * vec2(uAspect, 1.) / .5;
  float g = exp(-dot(q,q));
  o = vec4(uRoom * (1. + .1*g) + vec3(1.,.955,.925) * g * uPool, 1.);
}`;

const COPY_FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform float uGain;
void main(){ o = texture(uTex, uv) * uGain; }`;

const FINISH_FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D uTex; uniform vec2 uRes; uniform float uTime; uniform float uVignette;
vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(max(c,0.),vec3(1./2.4))-.055, step(.0031308, c)); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 ring(float lod){
  vec2 s = exp2(lod) / uRes; vec3 c = textureLod(uTex, uv, lod).rgb * .25;
  for (int i = 0; i < 8; i++){ float a = float(i)*.7854; c += textureLod(uTex, uv + vec2(cos(a),sin(a))*s*1.15, lod).rgb * .09375; }
  return c;
}
void main(){
  vec3 c = texture(uTex, uv).rgb;
  float up = log2(min(uRes.x, uRes.y) / 1080.);
  vec3 b = ring(2.+up)*.30 + ring(3.+up)*.26 + ring(4.+up)*.20 + ring(5.+up)*.14 + ring(6.+up)*.10;
  c = mix(c, b, .085) + b * .05;
  vec2 v = (uv-.5) * vec2(1.05,.95);
  c *= 1. - smoothstep(.16, .72, dot(v,v)*1.55) * uVignette;
  c = min(c, .82 + (1. - exp(-(max(c-.82,0.))/.24)) * .2);
  vec3 s = srgb(c);
  s = mix(s, s*s*(3.-2.*s), .34);
  vec2 cell = floor(uv * uRes);
  float n = hash(cell + fract(uTime*7.13)*917.) + hash(cell*1.31 + fract(uTime*3.77)*533.) - 1.;
  float lum = dot(s, vec3(.3,.6,.1));
  s += n * (.010 + .012 * sqrt(max(lum,0.)) * (1.-lum));
  // Separate dither per channel, or dark greys round to olive.
  s += (vec3(hash(cell+11.3+fract(uTime*5.1)*311.), hash(cell+47.7+fract(uTime*5.1)*311.), hash(cell+83.1+fract(uTime*5.1)*311.)) - .5) / 255.;
  o = vec4(s, 1.);
}`;

type Layer = Box & {
  radius: number;
  alpha: number;
  back: V3;
  /** Where to find it on the sheet. */
  from: [number, number];
};
type Glow = {
  x: number;
  y: number;
  z: number;
  strength: number;
  color: V3;
  size: number;
};
type Picture = {
  t: number;
  fps: number;
  film: Film;
  size: readonly [number, number];
  screenAt: [number, number];
  /** Pixels of the sheet under one pixel of the canvas. */
  step: number;
  /** The most pixels your interface may have on the graphics card. */
  detail: number;
  screen: { back: V3; bright: number; radius: number };
  layers: Layer[];
  glows: Glow[];
  room: V3;
  shutter: number;
  samples: number;
  /** Wait until the graphics card has drawn the picture, and ask whether that went well. */
  sure: boolean;
};

const LOST =
  "Camera Move: the graphics card let go of the picture while it was drawn. Render again with --concurrency=1 or a smaller --scale.";
const MAX_LAYERS = 16;
const POINTER =
  "M14 8.6v38.2c0 1.7 2 2.6 3.3 1.4l8.3-7.7 6 13.6c.5 1.2 1.9 1.7 3.1 1.2l4.6-2c1.2-.5 1.7-1.9 1.2-3.1l-5.9-13.4 11.2-.6c1.8-.1 2.6-2.3 1.3-3.5L17.4 7.2C16.1 6 14 6.9 14 8.6z";

const createStage = (canvas: OffscreenCanvas) => {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  });
  if (gl?.isContextLost()) throw new Error(LOST);
  if (!gl || !gl.getExtension("EXT_color_buffer_float"))
    throw new Error(
      'Camera Move needs WebGL 2 and a graphics card. Render with --gl=angle (on Linux --gl=angle-egl), or put Config.setChromiumOpenGlRenderer("angle") in remotion.config.ts.',
    );
  gl.getExtension("OES_texture_float_linear");
  const precise = gl.getExtension("EXT_float_blend") !== null;
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
  const [W, H] = [canvas.width, canvas.height];
  const garbage: (() => void)[] = [];

  // biome-ignore lint/correctness/useHookAtTopLevel: gl.useProgram is a WebGL method, not a React hook
  const run = (program: WebGLProgram) => gl.useProgram(program);
  // A shader that fails without a word: the graphics card is gone and the browser has not said so yet.
  const broken = (log: string | null) =>
    new Error(log?.trim() ? `Camera Move: ${log}` : LOST);
  const build = (vs: string, fs: string) => {
    const p = must(gl.createProgram());
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const s = must(gl.createShader(type));
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost())
        throw broken(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
      gl.deleteShader(s);
    }
    gl.bindAttribLocation(p, 0, "p");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
      throw broken(gl.getProgramInfoLog(p));
    const found = new Map<string, WebGLUniformLocation | null>();
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const name = must(gl.getActiveUniform(p, i)).name;
      found.set(name.replace("[0]", ""), gl.getUniformLocation(p, name));
    }
    garbage.push(() => gl.deleteProgram(p));
    return { p, u: (name: string) => found.get(name) ?? null };
  };
  const programs = {
    layer: build(LAYER_VERTEX, LAYER_FRAGMENT),
    room: build(FULL_VERTEX, ROOM_FRAGMENT),
    copy: build(FULL_VERTEX, COPY_FRAGMENT),
    finish: build(FULL_VERTEX, FINISH_FRAGMENT),
  };

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  garbage.push(() => gl.deleteBuffer(buffer));

  type Tex = { t: WebGLTexture; w: number; h: number };
  const texture = (
    w: number,
    h: number,
    format: number,
    levels: number,
    min: number,
    mag: number,
  ): Tex => {
    const t = must(gl.createTexture());
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h);
    for (const [key, value] of [
      [gl.TEXTURE_MIN_FILTER, min],
      [gl.TEXTURE_MAG_FILTER, mag],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ] as const)
      gl.texParameteri(gl.TEXTURE_2D, key, value);
    return { t, w, h };
  };
  const picture = (w: number, h: number) => {
    const tex = texture(
      w,
      h,
      gl.RGBA8,
      Math.floor(Math.log2(Math.max(w, h))) + 1,
      gl.LINEAR_MIPMAP_LINEAR,
      gl.LINEAR,
    );
    if (aniso)
      gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 16);
    return tex;
  };
  const target = (format: number, levels: number) => {
    const tex = texture(
      W,
      H,
      format,
      levels,
      levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST,
      levels > 1 ? gl.LINEAR : gl.NEAREST,
    );
    const f = must(gl.createFramebuffer());
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      tex.t,
      0,
    );
    garbage.push(() => {
      gl.deleteFramebuffer(f);
      gl.deleteTexture(tex.t);
    });
    return { t: tex.t, f };
  };
  const pass = target(gl.RGBA16F, 1);
  const sum = target(precise ? gl.RGBA32F : gl.RGBA16F, 1);
  const done = target(
    gl.RGBA16F,
    Math.min(8, Math.floor(Math.log2(Math.max(W, H))) + 1),
  );

  /** One texture per layer, reused as long as the size fits. */
  const kept = new Map<string, Tex>();
  const upload = (
    name: string,
    image: ElementImage,
    x: number,
    y: number,
    w: number,
    h: number,
    density: number,
    step: number,
  ) => {
    const d = Math.min(density, limit / w, limit / h);
    const [tw, th] = [
      Math.max(1, Math.floor(w * d)),
      Math.max(1, Math.floor(h * d)),
    ];
    let tex = kept.get(name);
    if (!tex || tex.w !== tw || tex.h !== th) {
      if (tex) gl.deleteTexture(tex.t);
      tex = picture(tw, th);
      kept.set(name, tex);
    }
    gl.bindTexture(gl.TEXTURE_2D, tex.t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, image, {
      sx: x,
      sy: y,
      // A hair less than whole canvas pixels, or a rounding error in the browser adds one more.
      swidth: w - 0.01 * step,
      sheight: h - 0.01 * step,
      width: tw,
      height: th,
    });
    gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  };
  const drawPointer = (light: boolean) => {
    const name = light ? "pointer light" : "pointer dark";
    const old = kept.get(name);
    if (old) return old;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const flat = new OffscreenCanvas(512, 512);
    const c = must(flat.getContext("2d"));
    c.scale(8, 8);
    c.lineWidth = 2.6;
    c.lineJoin = "round";
    c.fillStyle = light ? "#FAF8F3" : "#141312";
    c.strokeStyle = light ? "#0E0D0C" : "#FFFFFF";
    const shape = new Path2D(POINTER);
    c.fill(shape);
    c.stroke(shape);
    const tex = picture(512, 512);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, flat);
    gl.generateMipmap(gl.TEXTURE_2D);
    kept.set(name, tex);
    return tex;
  };

  const paint = (image: ElementImage, scene: Picture) => {
    const { film, layers, glows, samples, screen } = scene;
    const { unit } = film;
    const [w, h] = scene.size;
    const { step } = scene;
    // Enough texture pixels for the closest shot, plus a reserve for what leans towards the lens.
    const wanted = clamp(film.zoom * W * 1.5, 1, 12);
    const [sw, sh] = [up(w, step), up(h, step)];
    const screenTex = upload(
      "screen",
      image,
      scene.screenAt[0],
      scene.screenAt[1],
      sw,
      sh,
      Math.min(wanted, Math.sqrt(scene.detail / (sw * sh))),
      step,
    );
    const { eye, forward } = film.camera(scene.t);
    const plates = layers.map((layer, i) => {
      const [ox, oy] = layer.from.map(
        (v) => Math.floor((v - PAD) / step) * step,
      ) as [number, number];
      const [dx, dy] = [layer.from[0] - ox, layer.from[1] - oy];
      const [rw, rh] = [
        up(dx + layer.w + PAD, up(BLOCK, step)),
        up(dy + layer.h + PAD, up(BLOCK, step)),
      ];
      const [x, y] = film.place(layer.x, layer.y);
      const [pw, ph, z] = [layer.w / unit, layer.h / unit, layer.z / unit];
      let density = Math.min(wanted * 1.25, Math.sqrt(3.2e7 / (rw * rh)));
      if (!scene.sure) {
        // `wanted` is for the closest shot of the film, but this part may only float in a wider one. What counts is
        // how large it is now, where it is nearest to the lens. In steps of two, or it would need a new texture every frame.
        const near = Math.min(
          ...[x, x + pw].flatMap((px) =>
            [y, y - ph].map((py) => dot(minus([px, py, z], eye), forward)),
          ),
        );
        const shown = (1.25 * H) / (2 * film.half * unit * Math.max(near, 1));
        density = Math.min(
          density,
          PART * 2 ** Math.max(0, Math.ceil(Math.log2(shown / PART))),
        );
      }
      const tex = upload(`layer ${i}`, image, ox, oy, rw, rh, density, step);
      return {
        ...layer,
        x,
        y,
        w: pw,
        h: ph,
        z,
        radius: layer.radius / unit,
        tex,
        uv: [dx / rw, dy / rh, layer.w / rw, layer.h / rh] as const,
      };
    });
    for (const [name, tex] of kept)
      if (name.startsWith("layer ") && Number(name.slice(6)) >= layers.length) {
        gl.deleteTexture(tex.t);
        kept.delete(name);
      }
    const pointerTex = drawPointer(screen.bright < 0.4);

    gl.bindFramebuffer(gl.FRAMEBUFFER, sum.f);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (let i = 0; i < samples; i++) {
      // The step through time must not follow the steps around the lens and inside the pixel, or fast text falls apart into copies.
      const t =
        scene.t +
        (exposure((0.37 + i * 0.7320508076) % 1) * scene.shutter) / scene.fps;
      const cam = film.camera(t);
      const f = film.focus(t);
      const lamp = film.light(t);
      const { eye, forward, right, up } = cam;
      // The sharp plane leans with the screen, like a tilt lens: 0 faces the camera, 1 lies flat on the screen.
      const toFocus = minus(f.point, eye);
      const near = Math.max(20, dot(toFocus, forward));
      const flat =
        right[2] * dot(right, toFocus) +
        up[2] * dot(up, toFocus) +
        forward[2] * near;
      const plane: V3 = [
        (1 - f.sharp) / near + (f.sharp * forward[2]) / flat,
        (f.sharp * right[2]) / flat,
        (f.sharp * up[2]) / flat,
      ];
      // A lens that fades towards its rim blurs softly. The points are the same in every frame, so nothing flickers.
      const r =
        0.6 *
        Math.sqrt(-2 * Math.log(1 - (0.96 * (i + 0.5)) / samples)) *
        f.lens;
      const a = i * 2.399963229728653;
      const jitter = scatter(i, 0.11);
      const view = new Float32Array([
        right[0],
        up[0],
        -forward[0],
        0,
        right[1],
        up[1],
        -forward[1],
        0,
        right[2],
        up[2],
        -forward[2],
        0,
        -dot(right, eye),
        -dot(up, eye),
        dot(forward, eye),
        1,
      ]);
      const py = 1 / film.half;

      gl.bindFramebuffer(gl.FRAMEBUFFER, pass.f);
      gl.disable(gl.BLEND);
      run(programs.room.p);
      gl.uniform3f(
        programs.room.u("uRoom"),
        scene.room[0] * lamp.on,
        scene.room[1] * lamp.on,
        scene.room[2] * lamp.on,
      );
      gl.uniform1f(
        programs.room.u("uPool"),
        0.0012 * lamp.power + 0.006 * lamp.open,
      );
      gl.uniform1f(programs.room.u("uAspect"), W / H);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const { p, u } = programs.layer;
      run(p);
      gl.uniformMatrix4fv(u("uView"), false, view);
      gl.uniform2f(u("uProj"), (py * H) / W, py);
      gl.uniform3f(u("uPlane"), plane[0], plane[1], plane[2]);
      gl.uniform2f(u("uLens"), Math.cos(a) * r, Math.sin(a) * r);
      gl.uniform2f(
        u("uJitter"),
        ((jitter[0] - 0.5) * 2) / W,
        ((jitter[1] - 0.5) * 2) / H,
      );
      gl.uniform3f(u("uEye"), eye[0], eye[1], eye[2]);
      gl.uniform2f(u("uFocus"), f.lens * py * H * 0.5, 1 / Math.sqrt(samples));
      gl.uniform4f(u("uLamp"), lamp.x, lamp.y, lamp.rx, lamp.ry);
      gl.uniform2f(u("uPower"), lamp.power, lamp.ambient);
      gl.uniform1f(u("uShadow"), mix(0.9, 0.62, screen.bright));
      gl.uniform1i(u("uGlows"), glows.length);
      if (glows.length) {
        gl.uniform4fv(
          u("uGlow"),
          glows.flatMap((g) => [
            ...film.place(g.x, g.y),
            g.z / unit,
            g.strength * lamp.on,
          ]),
        );
        gl.uniform4fv(
          u("uGlowColor"),
          glows.flatMap((g) => [...g.color, g.size / unit / 46]),
        );
      }

      const quad = (
        kind: number,
        x: number,
        y: number,
        qw: number,
        qh: number,
        z: number,
        radius: number,
      ) => {
        gl.uniform1i(u("uKind"), kind);
        gl.uniform4f(u("uRect"), x, y, qw, qh);
        gl.uniform2f(u("uSize"), qw, qh);
        gl.uniform1f(u("uZ"), z);
        gl.uniform1f(u("uRadius"), radius);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
      const block = (
        tex: Tex,
        uv: readonly [number, number, number, number],
        b: {
          x: number;
          y: number;
          w: number;
          h: number;
          z: number;
          radius: number;
          alpha: number;
          back: V3;
        },
        thick: number,
        isScreen: boolean,
      ) => {
        const tone = toLight(b.back);
        const pale = luma(tone);
        gl.bindTexture(gl.TEXTURE_2D, tex.t);
        gl.uniform1f(u("uAlpha"), b.alpha);
        gl.uniform1f(u("uPale"), pale);
        const steps = Math.ceil(thick / 1.9);
        for (let k = steps; k > 0; k--) {
          gl.uniform4f(u("uWall"), tone[0], tone[1], tone[2], k / steps);
          quad(1, b.x, b.y, b.w, b.h, b.z - (thick * k) / steps, b.radius);
        }
        const over = plates.filter((o) => o.z > b.z + 0.02);
        gl.uniform1i(u("uOver"), over.length);
        if (over.length) {
          gl.uniform4fv(
            u("uOverRect"),
            over.flatMap((o) => [o.x, o.y, o.w, o.h]),
          );
          gl.uniform3fv(
            u("uOverMore"),
            over.flatMap((o) => [o.radius, o.z, o.alpha]),
          );
        }
        gl.uniform4f(u("uUv"), uv[0], uv[1], uv[2], uv[3]);
        gl.uniform4f(
          u("uBack"),
          b.back[0],
          b.back[1],
          b.back[2],
          Math.max(b.alpha, 0.004),
        );
        gl.uniform1f(u("uUp"), isScreen ? 1 : clamp(b.z / 19) * (1 - pale));
        gl.uniform1f(u("uScreen"), isScreen ? 1 : 0);
        quad(0, b.x, b.y, b.w, b.h, b.z, b.radius);
      };
      const [sx, sy] = film.place(0, 0);
      // In a bright room the screen throws a wide shadow on the wall behind it.
      const lit = clamp(luma(scene.room) * 2);
      if (lit > 0.05) {
        gl.bindTexture(gl.TEXTURE_2D, screenTex.t);
        gl.uniform4f(u("uOverRect"), sx, sy, w / unit, h / unit);
        gl.uniform3f(u("uOverMore"), screen.radius / unit, 0, 1);
        gl.uniform1f(u("uAlpha"), 0.34 * lit * lamp.on);
        quad(4, -9000, 9000, 18000, 18000, -230, 0);
      }
      block(
        screenTex,
        [0, 0, w / sw, h / sh],
        {
          x: sx,
          y: sy,
          w: w / unit,
          h: h / unit,
          z: 0,
          radius: screen.radius / unit,
          alpha: 1,
          back: screen.back,
        },
        18,
        true,
      );
      for (const plate of plates)
        block(
          plate.tex,
          plate.uv,
          plate,
          Math.min(plate.z, 4 + plate.z * 0.11),
          false,
        );

      const hand = film.pointer(t);
      if (hand && hand.alpha > 0.002) {
        const s = hand.size;
        const height = hand.z - hand.floor;
        gl.bindTexture(gl.TEXTURE_2D, pointerTex.t);
        gl.uniform4f(u("uUv"), 0, 0, 1, 1);
        gl.uniform1f(u("uAlpha"), hand.alpha);
        quad(
          3,
          hand.x - s * 0.21 + height * 0.25,
          hand.y + s * 0.145 - height * 0.45,
          s,
          s,
          hand.floor + 0.5,
          0,
        );
        quad(2, hand.x - s * 0.21, hand.y + s * 0.145, s, s, hand.z, 0);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, sum.f);
      gl.blendFunc(gl.ONE, gl.ONE);
      run(programs.copy.p);
      gl.uniform1f(programs.copy.u("uGain"), 1);
      gl.bindTexture(gl.TEXTURE_2D, pass.t);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, done.f);
    run(programs.copy.p);
    gl.uniform1f(programs.copy.u("uGain"), 1 / samples);
    gl.bindTexture(gl.TEXTURE_2D, sum.t);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindTexture(gl.TEXTURE_2D, done.t);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    run(programs.finish.p);
    gl.uniform2f(programs.finish.u("uRes"), W, H);
    gl.uniform1f(programs.finish.u("uTime"), scene.t);
    gl.uniform1f(
      programs.finish.u("uVignette"),
      mix(0.5, 0.16, clamp(luma(scene.room) * 2.2)),
    );
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (!scene.sure) return;
    // Both calls wait for the graphics card. A frame of a video has to: a card that lets go of the picture
    // half way would hand over an empty one. While the preview plays, that wait would cost half of every frame.
    const pixel = new Uint8Array(4);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    const error = gl.getError();
    // The picture has no transparent pixel. One that reads as empty was never drawn, and the browser
    // only says so after this frame has been handed over.
    if (gl.isContextLost() || pixel[3] === 0) throw new Error(LOST);
    if (error === gl.OUT_OF_MEMORY)
      throw new Error(
        "Camera Move: the graphics card ran out of memory. Render with --concurrency=1 or a smaller --scale.",
      );
    if (error) throw new Error(`Camera Move: WebGL error ${error}.`);
  };
  const dispose = () => {
    for (const tex of kept.values()) gl.deleteTexture(tex.t);
    kept.clear();
    for (const free of garbage) free();
  };
  return { paint, dispose, lost: () => gl.isContextLost() };
};

/* ------------------------------------------------- reading your interface */

type Colour = { rgb: V3; a: number };
const colours = new Map<string, Colour>();
let swatch: OffscreenCanvasRenderingContext2D | null = null;
/** Any CSS colour as sRGB, 0 to 1. The browser does the parsing, so oklch() works too. */
const readColour = (css: string): Colour => {
  const known = colours.get(css);
  if (known) return known;
  swatch ??= must(
    new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true }),
  );
  swatch.clearRect(0, 0, 1, 1);
  swatch.fillStyle = "#000";
  swatch.fillStyle = css;
  swatch.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0, a = 0] = swatch.getImageData(0, 0, 1, 1).data;
  const colour: Colour = { rgb: [r / 255, g / 255, b / 255], a: a / 255 };
  colours.set(css, colour);
  return colour;
};
const opaqueBackground = (el: Element): V3 | null => {
  const { rgb, a } = readColour(getComputedStyle(el).backgroundColor);
  return a > 0.98 ? rgb : null;
};

const ownLift = (el: Element) => {
  const v = Number(el.getAttribute("data-lift"));
  return Number.isFinite(v) ? clamp(v, 0, 2000) : 0;
};
/** An element without a lift of its own lies on whatever carries it. */
const liftOf = (el: Element | null): number => {
  for (let up = el; up; up = up.parentElement) {
    const v = ownLift(up);
    if (v >= 0.01) return v;
  }
  return 0;
};
/** Measured against its own copy, so it does not matter how the preview is scaled. */
const measure = (root: Element, el: Element, width: number): Box => {
  const r = root.getBoundingClientRect();
  const b = el.getBoundingClientRect();
  const k = width / (r.width || 1);
  return {
    x: (b.left - r.left) * k,
    y: (b.top - r.top) * k,
    w: b.width * k,
    h: b.height * k,
    z: liftOf(el),
  };
};

const COPY = "data-camera-copy";
const DECK = "data-camera-deck";
const MAX_DECKS = 4;
/** Copy 0 shows everything that lies on the screen. The others show only what floats. Hidden, not removed: your layout and your CSS stay intact. */
const HIDE = "{visibility:hidden!important}";
const SPLIT = [
  `[${COPY}="0"] [${DECK}],[${COPY}="0"] [${DECK}] *${HIDE}`,
  ...Array.from({ length: MAX_DECKS }, (_, i) => {
    const n = i + 1;
    const [copy, mine] = [`[${COPY}="${n}"]`, `[${DECK}="${n}"]`];
    const other = `${copy} ${mine} [${DECK}]:not(${mine})`;
    return `${copy} :not(${mine},${mine} *)${HIDE}${copy} ${mine}{visibility:visible}${other},${other} *${HIDE}`;
  }),
].join("\n");

/** Gives every floating element a copy in which nothing else covers it. Returns how many copies that takes. */
const sortByDeck = (sheet: Element, width: number) => {
  const copies = [...sheet.querySelectorAll(`[${COPY}]`)];
  const base = copies[0];
  if (!base) return 0;
  const decks: Box[][] = [];
  const where = [...base.querySelectorAll("[data-lift]")].map((el) => {
    const b = measure(base, el, width);
    if (ownLift(el) < 0.01 || b.w * b.h === 0) return 0;
    const free = decks.findIndex((deck) =>
      deck.every(
        (o) =>
          b.x > o.x + o.w + 8 ||
          o.x > b.x + b.w + 8 ||
          b.y > o.y + o.h + 8 ||
          o.y > b.y + b.h + 8,
      ),
    );
    const i = free < 0 ? decks.length : free;
    if (i >= MAX_DECKS)
      throw new Error(
        `Camera Move: more than ${MAX_DECKS} floating elements overlap at the same spot. Remove data-lift from some of them.`,
      );
    decks[i] = [...(decks[i] ?? []), b];
    return i + 1;
  });
  for (const copy of copies) {
    for (const el of copy.querySelectorAll(`[${DECK}]:not([data-lift])`))
      el.removeAttribute(DECK);
    copy.querySelectorAll("[data-lift]").forEach((el, i) => {
      const deck = where[i] ? String(where[i]) : null;
      if (el.getAttribute(DECK) === deck) return;
      if (deck) el.setAttribute(DECK, deck);
      else el.removeAttribute(DECK);
    });
  }
  return decks.length;
};

/** The first large surface that is not transparent. */
const pageColour = (root: Element): V3 => {
  const all = root.getBoundingClientRect();
  let el = root.firstElementChild;
  while (el) {
    const colour = opaqueBackground(el);
    if (colour) return colour;
    el =
      [...el.children].find((c) => {
        const b = c.getBoundingClientRect();
        return b.width * b.height > all.width * all.height * 0.6;
      }) ?? null;
  }
  return [1, 1, 1];
};

const readLayers = (
  sheet: Element,
  width: number,
  page: V3,
  at: (copy: number) => [number, number],
) => {
  const base = must(sheet.querySelector(`[${COPY}="0"]`));
  const layers: Layer[] = [];
  for (const el of base.querySelectorAll(`[${DECK}]`)) {
    const b = measure(base, el, width);
    const style = getComputedStyle(el);
    let alpha = 1;
    let back: V3 | null = null;
    for (
      let up: Element | null = el;
      up && up !== base;
      up = up.parentElement
    ) {
      alpha *= Number(getComputedStyle(up).opacity);
      back ??= opaqueBackground(up);
    }
    if (alpha < 0.004) continue;
    const corner = style.borderTopLeftRadius;
    const grown =
      el instanceof HTMLElement && el.offsetWidth ? b.w / el.offsetWidth : 1;
    const radius = corner.endsWith("%")
      ? (parseFloat(corner) / 100) * Math.min(b.w, b.h)
      : parseFloat(corner) * grown;
    const [x, y] = at(Number(el.getAttribute(DECK)));
    layers.push({
      ...b,
      alpha,
      back: back ?? page,
      radius: Math.min(radius || 0, b.w / 2, b.h / 2),
      from: [x + b.x, y + b.y],
    });
  }
  if (layers.length > MAX_LAYERS)
    throw new Error(
      `Camera Move: ${layers.length} elements float at the same time, the limit is ${MAX_LAYERS}. Lift the group instead of every item.`,
    );
  return layers.sort((a, b) => a.z - b.z);
};

const readGlows = (sheet: Element, width: number, bright: number): Glow[] => {
  const base = must(sheet.querySelector(`[${COPY}="0"]`));
  return [...base.querySelectorAll("[data-glow]")].slice(0, 4).flatMap((el) => {
    const b = measure(base, el, width);
    let strength =
      el.getAttribute("data-glow") === "" ||
      el.getAttribute("data-glow") === "true"
        ? 0.5
        : Number(el.getAttribute("data-glow")) || 0;
    for (let up: Element | null = el; up && up !== base; up = up.parentElement)
      strength *= Number(getComputedStyle(up).opacity);
    if (strength <= 0 || b.w * b.h === 0) return [];
    const style = getComputedStyle(el);
    const fill = readColour(style.backgroundColor);
    const tone = toLight((fill.a > 0.5 ? fill : readColour(style.color)).rgb);
    const top = Math.max(...tone, 0.001);
    return [
      {
        x: b.x + b.w / 2,
        y: b.y + b.h / 2,
        z: b.z + 16,
        strength: strength * mix(1, 0.3, bright),
        color: blend(tone, 1 / top, tone, 0),
        size: clamp(Math.min(b.w, b.h), 12, 120),
      },
    ];
  });
};

/* ------------------------------------------------------------- the component */

/**
 * Lays the copies out on one sheet with the proportions of the canvas.
 * What the browser hands over is rounded up to whole canvas pixels and squeezed to fit, and one canvas pixel
 * covers `step` pixels of the sheet. So every piece taken from it is a multiple of `step` wide and high.
 */
const layOut = (
  copies: number,
  [w, h]: readonly [number, number],
  [outW, outH]: readonly [number, number],
) => {
  for (let step = 1; step < 4096; step++) {
    // Wide enough that what is cut out around a floating element never reaches the next copy or the edge.
    const gap = up(BLOCK, step) + up(PAD, step);
    const [cw, ch] = [up(w, step) + 2 * gap, up(h, step) + 2 * gap];
    const cols = Math.min(copies, Math.floor((outW * step) / cw));
    if (cols < 1 || Math.ceil(copies / cols) * ch > outH * step) continue;
    return {
      w: outW * step,
      h: outH * step,
      step,
      at: (i: number): [number, number] => [
        gap + (i % cols) * cw,
        gap + Math.floor(i / cols) * ch,
      ],
    };
  }
  throw new Error("Camera Move: the video is too small to draw in.");
};

const roomFor = (bright: number) => (bright > 0.4 ? "#b3b2b0" : "#030303");

const isPoint = (place: Place): place is readonly [number, number] =>
  typeof place !== "string";
const paper = ([w, h]: readonly [number, number]): CSSProperties => ({
  position: "absolute",
  width: w,
  height: h,
  contain: "size layout style",
  overflow: "clip",
});

/** Everything named in shots and pointer, measured in a hidden copy that is frozen at that very moment. */
const useTargets = (props: FilmProps) => {
  const { shots, pointer = [], size } = props;
  const { durationInFrames } = useSceneConfig();
  const toFrames = useCompositionFrames();
  const { isRendering } = useRemotionEnvironment();
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const host = useRef<HTMLDivElement>(null);
  const [settled, setSettled] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const waiting = useRef<number | null>(null);

  const frameOf = (at: number) =>
    clamp(toFrames(at * SCENE_FPS), 0, toFrames(durationInFrames) - 1);
  const wanted = [...shots, ...pointer].filter((s) => s.on !== "all");
  const frames = [...new Set(wanted.map((s) => frameOf(s.at)))].sort(
    (a, b) => a - b,
  );
  const key = wanted.map((s) => `${s.on}@${frameOf(s.at)}`).join(" ");

  const find = (place: Place, at: number): Box | null | undefined => {
    if (place === "all") return null;
    const root = host.current?.querySelector(
      `[data-camera-probe="${frameOf(at)}"]`,
    );
    if (isPoint(place)) {
      // A point on a floating element is as high as that element.
      const [x, y] = place;
      const under = [...(root?.querySelectorAll("[data-lift]") ?? [])]
        .map((el) => measure(must(root), el, size[0]))
        .filter(
          (b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h,
        );
      return { x, y, w: 0, h: 0, z: Math.max(0, ...under.map((b) => b.z)) };
    }
    const el = root?.querySelector(`[data-shot="${CSS.escape(place)}"]`);
    if (!root || !el) return undefined;
    const box = measure(root, el, size[0]);
    return box.w * box.h > 0 ? box : undefined;
  };
  const complaint = () => {
    const missing = wanted.find((s) => find(s.on, s.at) === undefined);
    if (!missing) return null;
    const names = [
      ...new Set(
        [...(host.current?.querySelectorAll("[data-shot]") ?? [])].map((el) =>
          el.getAttribute("data-shot"),
        ),
      ),
    ];
    return `Camera Move: at ${missing.at} s there is no visible element with data-shot="${missing.on}". ${names.length ? `Found: ${names.join(", ")}.` : "Nothing in your interface has a data-shot attribute yet."}`;
  };
  const read = () => {
    const wrong = complaint();
    if (wrong) return { wrong };
    return {
      boxes: shots.map((s) => find(s.on, s.at) ?? null),
      stopBoxes: pointer.map((s) => find(s.on, s.at) ?? null),
    };
  };
  const latest = useRef({ complaint, cancelRender });
  latest.current = { complaint, cancelRender };

  const release = useCallback(() => {
    if (waiting.current !== null) continueRender(waiting.current);
    waiting.current = null;
  }, [continueRender]);

  // Fonts, images and data change positions. No frame leaves before they are in and painted.
  // biome-ignore lint/correctness/useExhaustiveDependencies: another target or time starts the wait again
  useLayoutEffect(() => {
    let live = true;
    waiting.current = delayRender(
      "Camera Move is waiting for fonts, images and data-shot elements",
    );
    setSettled(false);
    const wait = async () => {
      const end = Date.now() + (isRendering ? 10_000 : 1500);
      const late = new Promise((next) => setTimeout(next, end - Date.now()));
      while (live) {
        const images = [
          ...(host.current?.parentElement?.querySelectorAll("img") ?? []),
        ].map((img) => img.decode().catch(() => undefined));
        await Promise.race([
          late,
          Promise.all([document.fonts.ready, ...images]),
        ]);
        // Charts and other parts that measure themselves need two more frames until they show anything.
        await new Promise((next) => {
          setTimeout(next, 200);
          requestAnimationFrame(() => requestAnimationFrame(next));
        });
        const wrong = latest.current.complaint();
        if (!live) return;
        if (!wrong) {
          setProblem(null);
          setSettled(true);
          return;
        }
        if (Date.now() > end) {
          setProblem(wrong);
          if (isRendering) latest.current.cancelRender(new Error(wrong));
          else release();
          return;
        }
        await new Promise((next) => setTimeout(next, 40));
      }
    };
    void wait();
    return () => {
      live = false;
      release();
    };
  }, [key, isRendering, delayRender, release]);

  const probes = (
    <div
      ref={host}
      aria-hidden
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        visibility: "hidden",
        opacity: 0,
        pointerEvents: "none",
      }}
    >
      {frames.map((frame) => (
        <Freeze key={frame} frame={frame}>
          <div
            data-camera-probe={frame}
            style={{ ...paper(size), left: 0, top: 0 }}
          >
            {props.children}
          </div>
        </Freeze>
      ))}
    </div>
  );
  return { probes, read, settled, release, problem, setProblem };
};

const Note = ({ children }: { children: ReactNode }) => (
  <div
    style={{
      position: "absolute",
      left: "2.5%",
      bottom: "4%",
      maxWidth: "60%",
      padding: "0.7em 1em",
      borderRadius: 10,
      background: "rgba(20,19,18,.92)",
      color: "#FAF8F3",
      font: "500 22px/1.45 system-ui, sans-serif",
    }}
  >
    {children}
  </div>
);

const Film = (props: FilmProps) => {
  const {
    children,
    size,
    shots,
    pointer = [],
    room,
    radius = 20,
    lightsOn = 0.45,
  } = props;
  const t = useSceneFrame() / SCENE_FPS;
  const { width, height } = useSceneConfig();
  // The shutter is open for a part of one real frame, so it needs the video's own rate.
  const fps = useCompositionFrames()(SCENE_FPS);
  const { isRendering } = useRemotionEnvironment();
  const { probes, read, settled, release, problem, setProblem } =
    useTargets(props);
  const [decks, setDecks] = useState(0);
  // A paused preview has time: it shows the frame the way the render will.
  const [paused, setPaused] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: every new frame starts the clock again
  useEffect(() => {
    setPaused(false);
    if (isRendering) return;
    const timer = setTimeout(() => setPaused(true), 250);
    return () => clearTimeout(timer);
  }, [t, isRendering]);
  const stage = useRef<ReturnType<typeof createStage> | null>(null);
  // A canvas the graphics card has let go of never draws again. The preview takes a new one, a render stops.
  const [lost, setLost] = useState(0);
  const renew = useCallback(() => setLost((n) => Math.min(n + 1, 5)), []);
  const sheet = useRef<HTMLDivElement>(null);

  // Runs after every frame has been laid out and before the browser paints it.
  const sort = useRef(() => {});
  sort.current = () => {
    if (sheet.current) {
      const need = sortByDeck(sheet.current, size[0]);
      setDecks((have) => Math.max(have, need));
    }
  };
  useLayoutEffect(() => sort.current());
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new canvas brings a new sheet
  useLayoutEffect(() => {
    const late = new MutationObserver(() => sort.current());
    late.observe(must(sheet.current), {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-lift"],
    });
    return () => late.disconnect();
  }, [lost]);

  // --scale=2 makes the browser twice as sharp, and the picture follows. The preview is smaller, so it plays faster.
  const dpr = isRendering
    ? window.devicePixelRatio
    : Math.min(1, 1280 / Math.max(width, height));
  const canvas = [Math.round(width * dpr), Math.round(height * dpr)] as const;
  // Always room for every deck there can be. Sized for the decks in use, the sheet would change its scale when an element takes off, and the whole picture would twitch.
  const plan = layOut(MAX_DECKS + 1, size, canvas);

  const onInit = useCallback<HtmlInCanvasOnInit>(
    ({ canvas }) => {
      const made = createStage(canvas);
      stage.current = made;
      if (!isRendering) canvas.addEventListener("webglcontextlost", renew);
      return () => {
        canvas.removeEventListener("webglcontextlost", renew);
        made.dispose();
        if (stage.current === made) stage.current = null;
      };
    },
    [isRendering, renew],
  );
  const paint: HtmlInCanvasOnPaint = ({ elementImage, element }) => {
    if (!settled || !stage.current) return;
    if (!isRendering && stage.current.lost()) return renew();
    const found = read();
    if ("wrong" in found) {
      if (isRendering) throw new Error(found.wrong);
      setProblem(found.wrong ?? null);
      return;
    }
    if (problem) setProblem(null);
    const back = pageColour(must(element.querySelector(`[${COPY}="0"]`)));
    const bright = luma(toLight(back));
    const heights = shots.map((s) => {
      const el =
        isPoint(s.on) || s.on === "all"
          ? null
          : element.querySelector(
              `[${COPY}="0"] [data-shot="${CSS.escape(s.on)}"]`,
            );
      return el ? liftOf(el) : null;
    });
    const film = direct({
      size,
      aspect: width / height,
      shots,
      stops: pointer,
      lightsOn,
      bright,
      heights,
      ...found,
    });
    stage.current.paint(elementImage, {
      t,
      fps,
      film,
      size,
      screenAt: plan.at(0),
      step: plan.step,
      detail: isRendering || paused ? DETAIL.still : DETAIL.playing,
      screen: { back, bright, radius },
      layers: readLayers(element, size[0], back, plan.at),
      glows: readGlows(element, size[0], bright),
      room: toLight(readColour(room ?? roomFor(bright)).rgb),
      // Open for half the frame: soft movement without smearing the text.
      shutter: clamp(props.shutter ?? 0.5),
      samples: clamp(
        Math.round(props.samples ?? (isRendering || paused ? 56 : 10)) || 1,
        1,
        512,
      ),
      sure: isRendering || paused,
    });
    release();
  };
  const scale = width / plan.w;
  return (
    <AbsoluteFill style={{ background: room ?? "#030303" }}>
      <HtmlInCanvas
        key={lost}
        width={plan.w}
        height={plan.h}
        pixelDensity={(canvas[0] - 0.01) / plan.w}
        onInit={onInit}
        onPaint={paint}
        style={{ transform: `scale(${scale})`, transformOrigin: "0 0" }}
      >
        <div ref={sheet} style={{ position: "absolute", inset: 0 }}>
          <style>{SPLIT}</style>
          {Array.from({ length: decks + 1 }, (_, i) => {
            const [left, top] = plan.at(i);
            return (
              <div
                key={i}
                {...{ [COPY]: i }}
                style={{ ...paper(size), left, top }}
              >
                {children}
              </div>
            );
          })}
        </div>
      </HtmlInCanvas>
      {probes}
      {problem ? <Note>{problem}</Note> : null}
    </AbsoluteFill>
  );
};

/** The same camera drawn with CSS, for browsers that cannot hand HTML to the graphics card yet. */
const Rough = (props: FilmProps) => {
  const {
    children,
    size,
    shots,
    pointer = [],
    room,
    radius = 20,
    lightsOn = 0.45,
  } = props;
  const t = useSceneFrame() / SCENE_FPS;
  const { width, height } = useSceneConfig();
  const { probes, read, settled, release, problem } = useTargets(props);
  const [view, setView] = useState<{ film: Film; bright: number } | null>(null);
  const screen = useRef<HTMLDivElement>(null);
  const known = useRef("");
  const aim = useRef(() => {});
  aim.current = () => {
    if (!settled || !screen.current) return;
    const found = read();
    const key = JSON.stringify([
      found,
      shots,
      pointer,
      size,
      width,
      height,
      lightsOn,
    ]);
    if ("wrong" in found || key === known.current) return;
    known.current = key;
    const bright = luma(toLight(pageColour(screen.current)));
    setView({
      bright,
      film: direct({
        size,
        aspect: width / height,
        shots,
        stops: pointer,
        lightsOn,
        bright,
        heights: [],
        ...found,
      }),
    });
    release();
  };
  useLayoutEffect(() => aim.current());

  let transform = "scale(0)";
  let shade = "none";
  if (view) {
    const { film } = view;
    const { eye, forward, right, up } = film.camera(t);
    const lamp = film.light(t);
    const u = film.unit;
    const [ox, oy] = film.place(0, 0);
    // Screen position and depth are linear in x and y, so three points give the matrix.
    const at = (x: number, y: number): V3 => {
      const p = minus([ox + x / u, oy - y / u, 0], eye);
      const d = dot(p, forward);
      return [
        (width / 2) * (d + dot(p, right) / film.half / (width / height)),
        (height / 2) * (d - dot(p, up) / film.half),
        d,
      ];
    };
    const o = at(0, 0);
    const [a, b] = [minus(at(1, 0), o), minus(at(0, 1), o)];
    transform = `matrix3d(${[a[0], a[1], 0, a[2], b[0], b[1], 0, b[2], 0, 0, 1, 0, o[0], o[1], 0, o[2]].map((v) => v / o[2]).join(",")})`;
    const [lx, ly] = [(lamp.x - ox) * u, (oy - lamp.y) * u];
    const stops = [0, 0.5, 1, 1.5, 2, 3].map(
      (r) =>
        `rgba(0,0,0,${clamp(1 - lamp.ambient - lamp.power * (Math.exp(-r * r * 1.15) * 0.86 + 0.14 / (1 + r * r * 1.6))) ** 0.7}) ${(r / 3) * 100}%`,
    );
    shade = `radial-gradient(${lamp.rx * u * 3}px ${lamp.ry * u * 3}px at ${lx}px ${ly}px, ${stops.join(", ")})`;
  }
  return (
    <AbsoluteFill
      style={{
        background: room ?? roomFor(view?.bright ?? 0),
        overflow: "hidden",
      }}
    >
      <div
        ref={screen}
        style={{
          ...paper(size),
          left: 0,
          top: 0,
          borderRadius: radius,
          transform,
          transformOrigin: "0 0",
          backfaceVisibility: "visible",
        }}
      >
        {children}
        <div style={{ position: "absolute", inset: 0, background: shade }} />
      </div>
      {probes}
      <Note>
        {problem ??
          "Rough preview: camera only. Open this in an up-to-date Chrome to see light, depth and floating parts. Your rendered video has them either way."}
      </Note>
    </AbsoluteFill>
  );
};

export const CameraMove = ({
  blur = 1,
  light = 1,
  children,
  size,
  shots,
  pointer,
  ...look
}: CameraMoveProps) => {
  const { isRendering } = useRemotionEnvironment();
  const picture = Internals.useVideoEnabled();
  // null and false count as yours: an interface that waits for its data is empty at first.
  const own = children !== undefined;
  if (!own && (size || shots || pointer))
    throw new Error(
      "Camera Move: there is nothing to film. Put your interface between <CameraMove> and </CameraMove>.",
    );
  if (
    own &&
    (size?.length !== 2 ||
      !size.every((side) => side > 0 && Number.isFinite(side)))
  )
    throw new Error(
      "Camera Move: size has to be [width, height] of your interface in pixels.",
    );
  if (own && !shots?.length)
    throw new Error(
      'Camera Move: shots is empty. Start with shots={[{ at: 0, on: "all" }]}.',
    );
  if (shots && new Set(shots.map((shot) => shot.at)).size < shots.length)
    throw new Error("Camera Move: two shots have the same time in `at`.");
  // Exporting only the sound skips the picture, and nothing would end the wait for it.
  if (!picture) return <>{children}</>;
  const subject: Subject =
    own && size && shots
      ? { children, size, shots, pointer }
      : { ...sampleFilm, children: <SampleApp /> };
  const film: FilmProps = {
    ...look,
    ...subject,
    shots: subject.shots.map((shot) => ({
      ...shot,
      blur: (shot.blur ?? 1) * blur,
      light: (shot.light ?? 1) * light,
    })),
  };
  if (isHtmlInCanvasSupported()) return <Film {...film} />;
  if (isRendering)
    throw new Error(
      "Camera Move cannot draw in this browser. Render with the Chrome that comes with Remotion 4.0.542 or newer, without a custom browser executable.",
    );
  return <Rough {...film} />;
};
