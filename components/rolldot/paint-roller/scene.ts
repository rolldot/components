import type { Act } from "./action";
import type { Coat, Lens, Part, Shot } from "./film";
import type { Letters, Piece } from "./letters";
import type { Look } from "./look";
import {
  add,
  basis,
  chain,
  clamp,
  dot,
  mix,
  mix3,
  move,
  mul,
  smooth,
  sub,
  turnX,
  turnY,
  turnZ,
  type V3,
} from "./math";
import {
  cover,
  grid,
  lathe,
  type Mesh,
  merge,
  placed,
  sheet,
  wire,
} from "./mesh";
import { type Plan, spot } from "./plan";

const ease = (k: number) => {
  const x = clamp(k);
  return x * x * x * (x * (x * 6 - 15) + 10);
};

/** A line that takes its corners round. */
const bent = (corners: readonly V3[], r: number): V3[] => {
  const toward = (p: V3, q: V3): V3 => {
    const d = sub(q, p);
    return add(p, mul(d, r / Math.hypot(...d)));
  };
  const out: V3[] = [corners[0] as V3];
  for (let k = 1; k + 1 < corners.length; k++) {
    const b = corners[k] as V3;
    const [p, q] = [
      toward(b, corners[k - 1] as V3),
      toward(b, corners[k + 1] as V3),
    ];
    for (let i = 0; i <= 12; i++) {
      const w = i / 12;
      out.push(mix3(mix3(p, b, w), mix3(b, q, w), w));
    }
  }
  out.push(corners[corners.length - 1] as V3);
  return out;
};

/** The bodies, each made when it is needed. */
export const meshesFor = (p: Plan): Record<string, () => Mesh> => {
  const { half, radius: r } = p;
  const arm = r + 0.4;
  const end = half + 0.4;
  return {
    wall: () => sheet(120, 120),
    foil: () => grid(30, 30, (u, v) => [u * 2 - 1, v * 2 - 1, 0]),
    tape: () =>
      p.shape === "tall"
        ? grid(150, 6, (u, v) => [u * 2 - 1, v * 2 - 1, 0])
        : grid(6, 150, (u, v) => [u * 2 - 1, v * 2 - 1, 0]),
    cover: () => cover(r, half, 420, Math.round(170 * half)),
    quick: () => cover(r, half, 112, Math.round(38 * half)),
    caps: () => {
      const rim = [
        [r - 0.14, -0.14],
        [r - 0.15, 0.004],
        [r - 0.18, 0.03],
        [r - 0.22, 0.03],
        [r - 0.25, 0.012],
      ] as const;
      // The far end is closed, on the near one sits the bearing the wire runs in.
      const shut = lathe([...rim, [0.2, 0.012], [0.17, 0.03], [0, 0.034]], 56);
      const bearing = lathe(
        [...rim, [0.2, 0.012], [0.18, 0.09], [0.16, 0.11], [0.06, 0.11]],
        56,
      );
      return merge(
        placed(bearing, move(0, half, 0)),
        placed(shut, chain(move(0, -half, 0), turnX(Math.PI))),
      );
    },
    frame: () =>
      wire(
        bent(
          [
            [0, half - 0.1, 0],
            [0, end, 0],
            [arm, end, 0],
            [arm, 0, 0],
            [arm + 0.85, 0, 0],
          ],
          0.3,
        ),
        0.074,
        18,
      ),
    grip: () =>
      placed(
        lathe(
          [
            [0, 0],
            [0.13, 0],
            [0.155, 0.03],
            [0.155, 0.2],
            [0.19, 0.22],
            [0.2, 0.27],
            [0.205, 0.5],
            [0.25, 0.78],
            [0.285, 1.1],
            [0.28, 1.45],
            [0.25, 1.8],
            [0.245, 2.05],
            [0.275, 2.4],
            [0.31, 2.72],
            [0.315, 2.9],
            [0.29, 3.05],
            [0.22, 3.15],
            [0.1, 3.19],
            [0, 3.2],
          ],
          56,
        ),
        chain(move(arm + 0.62, 0, 0), turnZ(-Math.PI / 2)),
      ),
  };
};

/** How the roller leaves the wall: past the end of the scale, and so far off the wall. */
const AWAY = { past: 2.2, out: 1.5 };

/** Seconds from one letter to the next while the foil comes off, how long that may take for all of them, and how long one takes. */
const PEEL = { next: 0.075, all: 0.5, long: 0.46, angle: 0.95, round: 0.2 };
/** Seconds from the first letter to the one after so many others. A text in many pieces comes off faster, because the film does not wait. */
const peelAfter = (k: number, letters: number) =>
  k * Math.min(PEEL.next, PEEL.all / Math.max(letters, 1));
/** The tape comes off last, in one pull along its length. */
const TAPE = { wait: 0.3, long: 0.5, slant: 0.16, round: 0.17 };
const tapeOff = (act: Act, letters: number) =>
  act.times.peel + peelAfter(letters, letters) + TAPE.wait;

/** The tape as a piece of its own. */
const tapeAt = ({ plan, act, look, pieces }: Setup, t: number): Part[] => {
  const { goal } = act;
  const [up, low] = plan.over;
  const [cx, cy] = spot(plan, goal + plan.tape / 2, (up - low) / 2);
  const [wide, high] = [plan.tape / 2, plan.half + (up + low) / 2 + 0.12];
  const [hw, hh] = plan.shape === "tall" ? [high, wide] : [wide, high];
  const own = t - tapeOff(act, pieces.length);
  const u = clamp(own / TAPE.long);
  const angle = Math.atan2(plan.across[1], plan.across[0]) + TAPE.slant;
  const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
  const reach = hw * Math.abs(dx) + hh * Math.abs(dy);
  const free = Math.max(0, own - TAPE.long * 0.9);
  if (free > 0.5) return [];
  const far = free * 12 + free * free * 40;
  return [
    {
      ...{ mesh: "tape", kind: "foil" },
      at: move(cx + dx * far, cy + dy * far, 0.013 + free * 3),
      colour: look.paints.tape,
      rough: 0.6,
      own: [
        own <= 0 ? -reach - 1 : -reach + (2 * reach + 0.3) * u ** 1.9,
        angle,
        TAPE.round,
        1,
      ],
      field: [cx, cy, hw, hh],
    } as Part,
  ];
};

/** Where the paint runs down the wall, how far, and whether only once the tape is gone. */
export type Drip = {
  at: readonly [number, number];
  long: number;
  late: boolean;
};
export type Setup = {
  plan: Plan;
  act: Act;
  look: Look;
  /** Width of the picture divided by its height. */
  aspect: number;
  letters: Letters;
  pieces: readonly Piece[];
  drip: Drip;
  views: Views;
  /** Where along the stripe the roller goes in the end. */
  away: number;
  /** How far from the middle the lamp has to throw shadows. */
  cover: number;
};

const partsAt = (setup: Setup, t: number, quick: boolean): Part[] => {
  const { plan, act, look, pieces, away } = setup;
  const pose = act.at(t);
  const { paints } = look;
  const { radius: r, half } = plan;
  const at = spot(
    plan,
    pose.s + (away - act.last) * pose.off,
    0,
    r - pose.press * (1 - pose.off) + AWAY.out * pose.off,
  );
  const body = chain(move(...at), turnZ(plan.turn + pose.cant));
  const roll = chain(body, turnY(pose.spin));
  const hold = chain(body, turnY(-pose.lean));
  const foil = pieces.flatMap((piece, k): Part[] => {
    const [cx, cy, hw, hh] = piece;
    const own = t - act.times.peel - peelAfter(k, pieces.length);
    const u = clamp(own / PEEL.long);
    const [dx, dy] = [Math.cos(PEEL.angle), Math.sin(PEEL.angle)];
    const reach = hw * dx + hh * dy;
    const front = -reach + (2 * reach + 0.3) * u ** 1.7;
    const free = Math.max(0, own - PEEL.long * 0.86);
    if (free > 0.7) return [];
    const far = free * 9 + free * free * 40;
    return [
      {
        mesh: "foil",
        kind: "foil",
        at: chain(
          move(cx + dx * far, cy + dy * far, 0.013 + free * 5),
          turnZ(-free * 1.6),
        ),
        colour: paints.foil,
        rough: 0.55,
        own: [own <= 0 ? -reach - 1 : front, PEEL.angle, PEEL.round, 0],
        field: [cx, cy, hw, hh],
      },
    ];
  });
  return [
    {
      ...{ mesh: "wall", kind: "wall", at: move(0, 0, 0) },
      ...{ colour: paints.wall, rough: 0.86 },
    } as Part,
    ...foil,
    ...tapeAt(setup, t),
    {
      ...{ mesh: quick ? "quick" : "cover", kind: "cover", at: roll },
      ...{ colour: paints.paint, rough: 0.3, own: [pose.wet, 0, 0, 0] },
    } as Part,
    {
      ...{ mesh: "caps", at: roll, colour: paints.cap, rough: 0.34 },
      smear: [0.8, 0, 1],
    },
    {
      ...{ mesh: "frame", at: hold, colour: paints.steel, metal: 1 },
      ...{ rough: 0.24, smear: [0.55, 0.2, half * 0.55] },
    } as Part,
    {
      ...{ mesh: "grip", at: hold, colour: paints.grip, rough: 0.4 },
      grain: [0.05, 2.2],
    },
  ];
};

/** Where wet paint shows the window: its lower left corner in the picture, from -1 to 1, and its size against half the height of the picture. Close by, and in the end. The narrower the picture, the smaller the window, and only flatter dents leave it in one piece. */
const WINDOW = {
  wide: { near: [-0.7, 0.4, 1.3, 0.42], far: [0.3, 0.12, 0.9, 0.36], dents: 1 },
  square: {
    near: [-0.8, 0.4, 0.85, 0.42],
    far: [0.22, 0.02, 0.7, 0.3],
    dents: 0.75,
  },
  tall: {
    near: [-0.42, 0.42, 0.6, 0.34],
    far: [0.04, -0.36, 0.36, 0.17],
    dents: 0.42,
  },
} as const;

const coatAt = (
  { plan, act, look, drip, pieces, away }: Setup,
  t: number,
): Coat => {
  const pose = act.at(t);
  const { hit } = act.times;
  const since = drip.late ? tapeOff(act, pieces.length) + 0.1 : hit + 0.12;
  const run = Math.max(0, t - since);
  return {
    along: [...plan.along, ...plan.across],
    stripe: [plan.long, plan.half, plan.radius, t],
    tape: [
      act.goal,
      act.goal + plan.tape,
      plan.half + plan.over[0],
      plan.half + plan.over[1],
    ],
    span: [...act.span, act.again, act.second ? act.soak : 0],
    drip: [
      ...drip.at,
      drip.long * (1 - Math.exp(-run * 1.15)) * smooth(clamp(run / 0.3)),
      0.085,
    ],
    swell: [
      act.goal - 0.06,
      (act.second ? 0.075 : 0.035) * smooth(clamp((t - hit + 0.05) / 0.3)),
      0.05 * (1 - pose.off),
      pose.s,
    ],
    dents: WINDOW[plan.shape].dents,
    roll: [
      pose.s + (away - act.last) * pose.off,
      plan.radius + AWAY.out * pose.off,
      plan.half,
      pose.wet,
    ],
    ink: look.paints.ink,
    paint: look.paints.paint,
    tapeColour: look.paints.tape,
  };
};

/* ------------------------------------------------------------------ camera */

/** Round the point it looks at, so many radians to the right and up, so far away. */
type View = {
  to: V3;
  yaw: number;
  pitch: number;
  far: number;
  angle: number;
  roll: number;
};
type Frame = readonly [
  left: number,
  right: number,
  bottom: number,
  top: number,
];
export type Views = {
  start: View;
  run: View;
  stuck: View;
  again: View;
  whole: View;
};

const eyeOf = ({ to, yaw, pitch, far }: View): V3 =>
  add(to, [
    far * Math.sin(yaw) * Math.cos(pitch),
    far * Math.sin(pitch),
    far * Math.cos(yaw) * Math.cos(pitch),
  ]);

/** The nearest place from which all points lie within the frame, given in halves of the picture from -1 to 1. */
const fit = (
  points: readonly V3[],
  aim: Omit<View, "to" | "far">,
  [l, r, b, t]: Frame,
  aspect: number,
): View => {
  const view: View = { ...aim, to: [0, 0, 0], far: 18 };
  const tan = Math.tan((aim.angle * Math.PI) / 360);
  for (let k = 0; k < 40; k++) {
    const eye = eyeOf(view);
    const axes = basis(eye, view.to, view.roll);
    let [x0, x1, y0, y1] = [9, -9, 9, -9];
    for (const p of points) {
      const v = sub(p, eye);
      const z = Math.max(0.2, -dot(v, axes.back)) * tan;
      const [x, y] = [dot(v, axes.right) / (z * aspect), dot(v, axes.up) / z];
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    const much = Math.max((x1 - x0) / (r - l), (y1 - y0) / (t - b));
    const half = view.far * tan;
    view.to = add(
      view.to,
      add(
        mul(axes.right, ((x0 + x1) / 2 - ((l + r) / 2) * much) * half * aspect),
        mul(axes.up, ((y0 + y1) / 2 - ((b + t) / 2) * much) * half),
      ),
    );
    view.far *= much;
    // What it looks at stays on the wall, or the next step would turn round a point somewhere behind it.
    const from = eyeOf(view);
    const { back } = basis(from, view.to);
    view.far = from[2] / back[2];
    view.to = sub(from, mul(back, view.far));
  }
  return view;
};

export const viewsFor = (
  p: Plan,
  act: Act,
  aspect: number,
  top: number,
  low: number,
  scale: number,
): Views => {
  const tall = p.shape === "tall";
  const box = (s0: number, s1: number, c0: number, c1: number, z = 0) =>
    [s0, s1].flatMap((s) => [c0, c1].map((c) => spot(p, s, c, z)));
  const f = act.first;
  const views = tall
    ? {
        start: fit(
          box(f - 1.1, f + 1.6, -1.9, 1.7, 0.5),
          { yaw: -0.3, pitch: 0.62, angle: 34, roll: 0.05 },
          [-1, 1, -0.75, 0.6],
          aspect,
        ),
        run: fit(
          box(f - 1.6, f + 2.4, -2.6, 2.4, 0.5),
          { yaw: -0.26, pitch: 0.4, angle: 32, roll: 0.03 },
          [-1, 1, -0.7, 0.7],
          aspect,
        ),
        stuck: fit(
          box(act.stuck - 2.2, act.goal + 0.6, -p.half - 2.2, 2, 0.3),
          { yaw: -0.2, pitch: 0.22, angle: 30, roll: 0.02 },
          [-0.96, 1, -0.7, 0.7],
          aspect,
        ),
        again: fit(
          box(act.again - 1.2, act.goal + 0.8, -p.half - 0.6, p.half, 0.4),
          { yaw: -0.18, pitch: 0.24, angle: 30, roll: 0.015 },
          [-1, 1, -0.8, 0.8],
          aspect,
        ),
        whole: fit(
          [
            ...box(0, p.long, -p.half - low, p.half),
            [-p.half, top, 0] as V3,
            spot(p, p.long + 3.4, p.half + 0.6, 2.1),
          ],
          { yaw: -0.1, pitch: 0.06, angle: 28, roll: 0 },
          [-0.92, 0.92, -0.92, 0.9],
          aspect,
        ),
      }
    : {
        start: fit(
          box(f - 1.7, f + 1.5, -p.half * 0.72, p.half * 0.5, 0.5),
          { yaw: -0.72, pitch: -0.2, angle: 34, roll: -0.05 },
          [-0.8, 0.8, -1, 1],
          aspect,
        ),
        run: fit(
          box(f - 3.4, f + 2.2, -p.half, p.half * 0.9, 0.5),
          { yaw: -0.5, pitch: -0.16, angle: 32, roll: -0.03 },
          [-1, 1, -1, 1],
          aspect,
        ),
        stuck: fit(
          box(
            act.stuck - 2.6,
            act.goal + 0.55,
            -p.half - 1.15,
            p.half * 0.6,
            0.2,
          ),
          { yaw: -0.3, pitch: -0.14, angle: 30, roll: -0.02 },
          [-1, 0.86, -0.9, 1],
          aspect,
        ),
        again: fit(
          box(act.again - 1.3, act.goal + 0.7, -p.half - 1, p.half * 0.9, 0.3),
          { yaw: -0.3, pitch: -0.15, angle: 30, roll: -0.02 },
          [-1, 0.96, -0.95, 1],
          aspect,
        ),
        whole: fit(
          [
            ...box(0, p.long + p.tape, -p.half - low, p.half),
            [-p.long / 2, top, 0] as V3,
          ],
          { yaw: -0.13, pitch: -0.07, angle: 27, roll: 0 },
          [-0.92, 0.92, -0.9, 0.9],
          aspect,
        ),
      };
  for (const v of Object.values(views)) v.far /= scale;
  return views;
};

const between = (a: View, b: View, k: number): View => ({
  to: mix3(a.to, b.to, k),
  yaw: mix(a.yaw, b.yaw, k),
  pitch: mix(a.pitch, b.pitch, k),
  far: Math.exp(mix(Math.log(a.far), Math.log(b.far), k)),
  angle: mix(a.angle, b.angle, k),
  roll: mix(a.roll, b.roll, k),
});

const lensAt = ({ plan, act, views }: Setup, t: number): Lens => {
  const { times, first, second } = act;
  const { go, stop, pull, hit, off, end } = times;
  const pose = act.at(t);
  const follow = (v: View): View => ({
    ...v,
    to: add(v.to, [
      plan.along[0] * (pose.seen - first),
      plan.along[1] * (pose.seen - first),
      0,
    ]),
  });
  const slow = (from: number, to: number) => clamp((t - from) / (to - from));
  let v = between(
    follow(views.start),
    follow(views.run),
    ease(slow(go, go + 1.1)),
  );
  if (second) {
    v = between(v, views.stuck, ease(slow(stop - 1.15, stop + 0.1)));
    // It leans in while nothing happens.
    v.far *= 1 - 0.07 * ease(slow(stop - 0.1, times.back + 0.1));
    v = between(
      v,
      views.again,
      ease(slow(times.back - 0.1, times.press + 0.12)),
    );
    v = between(v, views.whole, ease(slow(pull + 0.06, hit + 0.6)));
  } else v = between(v, views.whole, ease(slow(go + 0.7, hit + 0.4)));
  // The end is hit so hard that the picture feels it.
  const x = t - hit;
  if (x > 0) {
    const knock = Math.exp(-x * 11) * Math.sin(x * 44);
    v.roll += 0.004 * knock;
    v.to = add(v.to, [
      plan.along[0] * 0.05 * knock,
      plan.along[1] * 0.05 * knock,
      0,
    ]);
  }
  v.far *= 1 - 0.03 * slow(off, end);
  v.yaw += 0.035 * slow(off, end);
  const eye = eyeOf(v);
  const near = spot(plan, pose.s, 0, 0.25);
  const close = 1 - ease(slow(second ? pull - 0.1 : go + 0.7, hit + 0.5));
  return {
    ...{ eye, to: v.to, roll: v.roll, angle: v.angle },
    focus: mix3([v.to[0], v.to[1], 0], near, close),
    open: mix(0.02, 0.075, close),
  };
};

export const shotAt = (
  own: Setup,
  /** Before the start and after the end nothing moves, but the shutter may be open across either. */
  raw: number,
  shutter: number,
  quick: boolean,
): Shot => {
  const { act, look, plan } = own;
  const { end } = act.times;
  const t = clamp(raw, 0, end);
  const pose = act.at(t);
  const lens = lensAt(own, t);
  // The window stays where it is in the picture while the camera goes along the wall. Once it steps back, the light moves over to what was painted last.
  const tan = Math.tan((lens.angle * Math.PI) / 360);
  const deep = lens.eye[2] - lens.to[2];
  const { near, far } = WINDOW[plan.shape];
  const { go, pull, hit } = act.times;
  const [from, to] = act.second
    ? [pull + 0.06, hit + 0.6]
    : [go + 0.7, hit + 0.4];
  const [x, y, wide, high] = near.map((v, k) =>
    mix(v, far[k] ?? v, ease(clamp((t - from) / (to - from)))),
  ) as [number, number, number, number];
  const panes = [
    (lens.to[0] - lens.eye[0]) / deep + tan * own.aspect * x,
    (lens.to[1] - lens.eye[1]) / deep + tan * y,
    tan * wide,
    tan * high,
  ] as const;
  return {
    lens,
    lamp: {
      ...look.lamp,
      cover: Math.max(look.lamp.cover, own.cover),
      core: [
        ...(spot(plan, pose.s, 0).slice(0, 2) as [number, number]),
        plan.radius + AWAY.out * pose.off,
        plan.radius * 1.4,
      ],
    },
    room: { ...look.room, panes },
    coat: coatAt(own, t),
    parts: (within) =>
      partsAt(own, clamp(raw + within * shutter, 0, end), quick),
    moving: !quick,
    bloom: look.bloom,
    vignette: look.vignette,
  };
};

/** Where the roller goes in the end, so that it is out of the picture, and how far out there may be shadows. In a tall picture there is room for it below. */
export const farOf = (p: Plan, { whole }: Views, aspect: number) => {
  const eye = eyeOf(whole);
  const axes = basis(eye, whole.to, whole.roll);
  const tan = Math.tan((whole.angle * Math.PI) / 360);
  const side = add(mul(axes.right, tan * aspect), mul(axes.back, -1));
  // Where the right edge of the picture is, as near to the lens as the roller comes.
  const near = AWAY.out + p.radius * 2;
  const x = eye[0] + (side[0] * (eye[2] - near)) / -side[2];
  const rest = p.long + AWAY.past;
  const away =
    p.shape === "tall" ? rest : Math.max(rest, x + p.long / 2 + p.radius + 0.4);
  return { away, cover: away - p.long / 2 + 0.4 };
};
/** Where the drip runs so that it does not cross a figure of the scale: `figures` are their middles and half their widths. */
export const dripFor = (
  p: Plan,
  { goal }: Act,
  figures: readonly (readonly [number, number])[],
): Drip => {
  // Where the stripe runs down, the paint hangs at its lower end, and the tape holds it back.
  if (p.shape === "tall") {
    const [x, y] = spot(p, goal - 0.03, p.half * 0.62);
    return { at: [x, y], long: 0.9, late: true };
  }
  let [best, most] = [goal - 0.5, -1];
  for (let k = 0; k < 40; k++) {
    const s = goal - 0.3 - k * 0.04;
    const near = Math.min(0.4, ...figures.map(([m, w]) => Math.abs(m - s) - w));
    if (near > most + 0.004) [best, most] = [s, near];
  }
  const [x, y] = spot(p, best, -p.half + 0.02);
  // Between two figures close together it stops above them.
  return { at: [x, y], long: most > 0.26 ? 1.2 : 0.55, late: false };
};
