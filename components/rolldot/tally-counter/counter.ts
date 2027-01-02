import {
  bounceAt,
  carryAt,
  countAt,
  leverAt,
  poseAt,
  type Times,
} from "./action";
import { type Dial, milestoneAt, type Turn, turnAt } from "./count";
import { type Pane, type Part, PRINT, type Rod } from "./film";
import type { Paint } from "./look";
import {
  chain,
  clamp,
  ease,
  grow,
  type M4,
  mix,
  move,
  norm,
  point,
  rad,
  sub,
  turnX,
  turnY,
  turnZ,
  type V3,
} from "./math";
import {
  arc,
  band,
  blade,
  fillet,
  hoop,
  lathe,
  loft,
  type Mesh,
  type P,
  patch,
  plate,
  put,
  rails,
  ridges,
  rounded,
  sheet,
  spring,
  weld,
} from "./mesh";
import {
  bow,
  COLLAR,
  crownAt,
  domeAt,
  FRAME,
  faceOf,
  groundOf,
  outward,
  PITCH,
  type Plan,
  RADIUS,
  ROUND,
  rimAt,
  STEP,
  WALL,
} from "./plan";

/** A printed strip: half its size, and half the size of the page its text is set on. */
export type Strip = { w: number; h: number; y: number };
export type Counter = {
  plan: Plan;
  dial: Dial;
  times: Times;
  label: Strip | null;
  line: Strip | null;
};

const TURN = Math.PI * 2;
const RAIL = 0.026;
/** The bow for the finger: its radius, and that of its wire. */
const FINGER = { r: 0.92, wire: 0.105 } as const;
const box = (w: number, h: number, r: number, n = 8) =>
  rounded(-w / 2, -h / 2, w / 2, h / 2, r, n);

/** Where the thumb rests, and where the pin pushes from below. */
const [THUMB, PIN] = [0.83, 0.52];

/** From a place `y` on the middle line out to the rim. Around any other middle the front would fold at the corners of the window. */
const rimFrom = (p: Plan, y: number, c: number, s: number): number => {
  let [near, far] = [0, 2 * (p.a + p.b)];
  for (let k = 0; k < 40; k++) {
    const half = (near + far) / 2;
    if (outward(p, c * half, y + s * half) < 1) near = half;
    else far = half;
  }
  return near;
};
/** A point over the front of the housing. */
const over = (p: Plan, x: number, y: number, high: number): V3 => {
  const e = 1e-3;
  const at = (u: number, v: number) => domeAt(p, u, v);
  const n = norm([
    (at(x - e, y) - at(x + e, y)) / (2 * e),
    (at(x, y - e) - at(x, y + e)) / (2 * e),
    1,
  ]);
  return [x + n[0] * high, y + n[1] * high, at(x, y) + n[2] * high];
};
/** Tape on the round front. */
const strip = (p: Plan, s: Strip, tilt: number, x = 0) =>
  patch(
    48,
    8,
    (u, v) => {
      const [a, b] = [(u - 0.5) * s.w, (v - 0.5) * s.h];
      return over(
        p,
        x + a * Math.cos(tilt) - b * Math.sin(tilt),
        s.y + a * Math.sin(tilt) + b * Math.cos(tilt),
        0.02,
      );
    },
    { part: 0, uv: (u, v) => [(u - 0.5) * s.w, (v - 0.5) * s.h] },
  );

export const counterMeshes = (
  p: Plan,
  label: Strip | null,
  line: Strip | null,
): Record<string, () => Mesh> => {
  const { window: w } = p;
  const rim = Array.from({ length: 160 }, (_, k) => rimAt(p, (k / 160) * TURN));
  const half = STEP * 0.78;
  return {
    ground: () => sheet(160, 160),
    shell: () => {
      const [hw, hh] = [w.w / 2 + 0.1, w.h / 2 + 0.1];
      const rays = new Map<number, number>();
      const front = patch(
        180,
        28,
        (u, v) => {
          const a = u * TURN;
          const [c, s] = [Math.cos(a), Math.sin(a)];
          // From the edge of the window out to the rim.
          const k = Math.min(
            hw / Math.max(1e-6, Math.abs(c)),
            hh / Math.max(1e-6, Math.abs(s)),
          );
          const far = rays.get(u) ?? rimFrom(p, w.y, c, s);
          rays.set(u, far);
          const l = Math.sin((v * Math.PI) / 2);
          const [x, y] = [mix(c * k, c * far, l), w.y + mix(s * k, s * far, l)];
          return [x, y, domeAt(p, x, y)];
        },
        { flip: true },
      );
      const back = fillet(0, 0, 0.3)
        .map(([i, z]): P => [i, -0.42 - z])
        .reverse();
      return weld(front, loft(rim, [...back, [0, WALL]]));
    },
    seam: () =>
      loft(rim, [
        [0.02, -0.15],
        [-0.05, -0.14],
        ...arc(0, 0, 0.07, -Math.PI / 2, Math.PI / 2, 8).map(
          ([c, s]): P => [-0.05 - c, s * 2],
        ),
        [-0.05, 0.14],
        [0.02, 0.15],
      ]),
    frame: () => {
      const inner = arc(0, 0, 0.09, Math.PI / 2, 0, 7).map(
        ([x, z]): P => [0.13 + x, 0.01 + z],
      );
      return loft(box(w.w + 2 * FRAME, w.h + 2 * FRAME, 0.3, 10), [
        [0, -0.7],
        [0, 0],
        ...fillet(0, 0, 0.1),
        [0.13, 0.1],
        ...inner,
        [FRAME, -0.42],
      ]);
    },
    pit: () => sheet(w.w + 0.3, w.h + 0.3),
    ...Object.fromEntries(
      [...new Set(p.rings.map((r) => r.w))].flatMap((wide) => [
        [`ring ${wide}`, () => band(wide - RAIL * 2.6, RADIUS, half)],
        [
          `rails ${wide}`,
          () => rails(wide - RAIL * 2.4, RADIUS + 0.012, half, RAIL),
        ],
      ]),
    ),
    lever: () =>
      blade((u) => {
        const [x, y] = bow(p, u);
        return [
          x,
          y,
          mix(0.15, 0.19, u),
          mix(0.62, 1.2, ease((u - 0.22) / 0.5)),
        ];
      }),
    thumb: () => {
      const rings: P[] = [
        [0.46, 0],
        [0.46, 0.04],
        ...arc(0.43, 0.04, 0.03, 0, Math.PI / 2, 4),
      ];
      for (let k = 0; k < 6; k++) {
        const r = 0.38 - k * 0.058;
        rings.push(
          [r + 0.018, 0.065],
          [r + 0.006, 0.035],
          [r - 0.014, 0.035],
          [r - 0.026, 0.065],
        );
      }
      return lathe([...rings, [0, 0.065]]);
    },
    post: () =>
      weld(
        ...[0.42, -0.42].map((z) =>
          put(
            plate(rounded(-0.2, -0.75, 0.2, 0.2, 0.19, 8), 0.13, 0.03),
            0,
            0,
            z,
          ),
        ),
      ),
    axle: () =>
      put(
        plate(arc(0, 0, 0.115, 0, TURN, 32).slice(0, 32), 1.08, 0.025),
        0,
        0,
        0,
      ),
    collar: () =>
      lathe(
        [
          [0.4, -0.25],
          [0.4, 0.04],
          ...arc(0.36, 0.04, 0.04, 0, Math.PI / 2, 4),
          [0.24, 0.08],
          [0.24, 0.13],
          [0.2, 0.15],
          [0, 0.15],
        ],
        48,
      ),
    pin: () =>
      lathe(
        [
          [0.12, 0],
          [0.12, 1],
        ],
        32,
      ),
    spring: () => spring(0.22, 0.032, 5),
    finger: () => hoop(FINGER.r, FINGER.wire, hingeOf(p).open),
    lug: () => plate(rounded(-0.42, -0.2, 0.2, 0.2, 0.19, 8), 0.26, 0.05),
    knob: () =>
      weld(
        lathe(
          [
            [0.2, -0.3],
            [0.2, 0.2],
          ],
          40,
        ),
        put(knurled(), 0, 0, 0),
      ),
    screw: () =>
      lathe(
        [
          [0.17, -0.1],
          [0.17, 0.015],
          ...arc(0.14, 0.02, 0.03, 0, Math.PI / 2, 4),
          [0, 0.055],
        ],
        40,
      ),
    slot: () => plate(box(0.26, 0.042, 0.006, 1), 0.006, 0.002),
    ...(label ? { label: () => strip(p, label, rad(1.6), -0.08) } : {}),
    ...(line ? { line: () => strip(p, line, rad(-1.2), 0.12) } : {}),
  };
};
/** A knob with ridges, turned round y. */
const knurled = (): Mesh => {
  const m = loft(ridges(0.45, 0.028, 40), [
    [0.03, 0],
    [0, 0.03],
    ...fillet(0, 0.3, 0.05, 4),
    [0.1, 0.36],
    [0.12, 0.34],
    [0.46, 0.34],
  ]);
  const data = new Float32Array(m.data);
  // From z to y.
  for (let k = 0; k < data.length; k += 9)
    for (const i of [k, k + 3]) {
      const [y, z] = [data[i + 1] ?? 0, data[i + 2] ?? 0];
      data[i + 1] = z;
      data[i + 2] = -y;
    }
  return put({ data, index: m.index }, 0, 0.16, 0);
};

/** The housing rolls on its belly: the foot stays where it is. */
const bodyAt = (p: Plan, times: Times, t: number): M4 => {
  const k = poseAt(times, t);
  const ground = groundOf(p);
  return chain(
    move(k.x - k.roll * p.b, ground + k.hop, 0),
    turnY(k.yaw),
    turnZ(k.roll),
    turnX(k.tip),
    move(0, -ground, 0),
  );
};
/** Where the bow for the finger turns, from its upper lug to its lower one. It takes some width, so only a wide counter has it. */
const hingeOf = (p: Plan) => {
  const [up, low] = [0.5, -1.15].map(
    (y) =>
      [
        -p.a * (1 - (Math.abs(y) / p.b) ** ROUND) ** (1 / ROUND) - 0.27,
        y,
      ] as const,
  ) as [P, P];
  const half = Math.hypot(up[0] - low[0], up[1] - low[1]) / 2;
  const out = Math.sqrt(FINGER.r ** 2 - half ** 2);
  return {
    up,
    low,
    out,
    lean: Math.atan2(low[0] - up[0], up[1] - low[1]),
    open: Math.atan2(half, out),
  };
};
const fingerM = (p: Plan, times: Times, t: number) => {
  const { up, low, out, lean } = hingeOf(p);
  return chain(
    bodyAt(p, times, t),
    move((up[0] + low[0]) / 2, (up[1] + low[1]) / 2, -0.1),
    turnZ(lean),
    turnY(-0.5 + poseAt(times, t).swing * 1.2),
    move(-out, 0, 0),
  );
};
const leverM = (p: Plan, times: Times, t: number) =>
  chain(
    bodyAt(p, times, t),
    move(p.hinge[0], p.hinge[1], 0),
    turnZ(-p.swing * leverAt(times, t)),
  );

/** What every ring shows at a moment. `frame` is how long one picture of the film lasts. */
const turnsAt = (
  { dial, times }: Counter,
  t: number,
  frame: number,
): Turn[] => {
  if (t < times.stop) {
    const pace = Math.max(
      0,
      countAt(times, Math.min(t + frame / 2, times.stop)) -
        countAt(times, t - frame / 2),
    );
    return dial.rings.map((r) => turnAt(dial, r, countAt(times, t), pace));
  }
  return dial.rings.map((r) => {
    const own = milestoneAt(
      dial,
      r,
      times.to,
      carryAt(times, r.place, t) +
        (r.separator ? 0 : bounceAt(times, r.place, t)),
    );
    return { ...own, painted: t > times.dare };
  });
};
/** No ring stands quite like its neighbour. */
const play = (place: number, separator: boolean) =>
  separator
    ? 0.004
    : ([0.012, -0.014, 0.006, -0.009, 0.014, -0.005, 0.01][place % 7] ?? 0);

export const counterParts = (
  c: Counter,
  paint: Paint,
  t: number,
  frame: number,
): Part[] => {
  const { plan: p, times, dial } = c;
  const { window: w, a } = p;
  const base = bodyAt(p, times, t);
  const on = (...m: M4[]) => chain(base, ...m);
  const lever = leverM(p, times, t);
  const face = faceOf(p);
  const chrome = {
    colour: paint.chrome,
    metal: 1,
    rough: 0.05,
    own: [1, 0, 0, 0] as const,
  };
  const steel = { colour: paint.steel, metal: 1, rough: 0.2 };
  const thumb = bow(p, THUMB);
  // Where the hand holds it, right under the lever: there it is worn most.
  const grip = [
    p.hinge[0] + thumb[0],
    crownAt(p, p.hinge[0] + thumb[0]) - 0.5,
    2,
  ] as const;
  const [before, after] = [bow(p, THUMB - 0.02), bow(p, THUMB + 0.02)];
  const lean = Math.atan2(after[1] - before[1], after[0] - before[0]);
  const x0 = COLLAR.at * p.a;
  const up = crownAt(p, x0);
  // From the collar up to the lever, whatever its angle.
  const under = point(turnZ(-p.swing * leverAt(times, t)), [
    ...bow(p, PIN),
    0,
  ] as unknown as V3);
  const high = Math.max(0.1, p.hinge[1] + under[1] - up - 0.16);
  const parts: Part[] = [
    {
      mesh: "ground",
      at: chain(move(0, groundOf(p), 0), turnX(-Math.PI / 2)),
      colour: paint.ground,
      rough: 0.5,
      fade: Math.max(26, a * 7),
      grain: [0.014, 0.8],
    },
    { mesh: "shell", at: base, ...chrome, own: [1, ...grip] },
    { mesh: "seam", at: base, ...chrome, rough: 0.08 },
    {
      mesh: "frame",
      at: on(move(0, w.y, face)),
      ...chrome,
      rough: 0.07,
      own: [0.6, 0, 0, 0],
    },
    {
      mesh: "pit",
      at: on(move(0, w.y, face - 0.62)),
      colour: paint.dark,
      rough: 0.7,
    },
    {
      mesh: "post",
      at: on(move(p.hinge[0], p.hinge[1], 0)),
      ...steel,
      rough: 0.34,
    },
    { mesh: "axle", at: on(move(p.hinge[0], p.hinge[1], 0)), ...steel },
    {
      mesh: "lever",
      at: lever,
      ...chrome,
      rough: 0.06,
      own: [1, ...thumb, 1.5],
      front: PRINT.thumb,
      field: [0.34, 0.066],
      off: 0.93,
    },
    {
      mesh: "thumb",
      at: chain(
        lever,
        move(
          thumb[0] - Math.sin(lean) * 0.08,
          thumb[1] + Math.cos(lean) * 0.08,
          0,
        ),
        turnZ(lean),
      ),
      ...steel,
      rough: 0.15,
    },
    { mesh: "collar", at: on(move(x0, up, 0)), ...chrome, rough: 0.1 },
    {
      mesh: "pin",
      at: on(move(x0, up + 0.12, 0), grow(1, high, 1)),
      ...steel,
      rough: 0.12,
    },
    {
      mesh: "spring",
      at: on(move(x0, up + 0.12, 0), grow(1, high, 1)),
      ...steel,
      rough: 0.16,
    },
    {
      mesh: "knob",
      at: on(move(a - 0.03, 0.1, 0), turnZ(-Math.PI / 2)),
      ...chrome,
      rough: 0.12,
    },
  ];
  // Where there is little width it does without the ring for the finger.
  if (p.shape === "wide") {
    parts.push(
      ...[hingeOf(p).up, hingeOf(p).low].map(([x, y]) => ({
        mesh: "lug",
        at: on(move(x + 0.21, y, -0.1), turnX(Math.PI / 2)),
        ...chrome,
        rough: 0.12,
      })),
      { mesh: "finger", at: fingerM(p, times, t), ...chrome, rough: 0.06 },
    );
  }
  for (const [strip, name, k] of [
    [c.label, "label", PRINT.label],
    [c.line, "line", PRINT.line],
  ] as const)
    if (strip)
      parts.push({
        mesh: name,
        at: base,
        colour: paint.tape,
        rough: 0.3,
        front: k,
        field: [strip.w / 2, strip.h / 2],
        tiny: true,
      });
  for (const [sx, turn] of [
    [-1, 0.5],
    [1, 2.1],
  ] as const) {
    const [foot, tip] = [
      over(p, sx * p.screw.x, p.screw.y, 0),
      over(p, sx * p.screw.x, p.screw.y, 1),
    ];
    const d = sub(tip, foot);
    const m = on(
      move(...foot),
      turnY(Math.atan2(d[0], d[2])),
      turnX(-Math.asin(d[1])),
    );
    parts.push(
      {
        mesh: "screw",
        at: chain(m, turnX(Math.PI / 2)),
        ...steel,
        rough: 0.16,
      },
      {
        mesh: "slot",
        at: chain(m, move(0, 0, 0.053), turnZ(turn)),
        colour: paint.dark,
        rough: 0.8,
        tiny: true,
      },
    );
  }
  const turns = turnsAt(c, t, frame);
  dial.rings.forEach((r, k) => {
    const [place, own] = [p.rings[k], turns[k]];
    if (!place || !own) return;
    const [now, next, turn, spin] = own.own;
    const at = on(move(place.x, w.y, face - 0.1));
    parts.push(
      {
        mesh: `ring ${place.w}`,
        at,
        colour: paint.enamel,
        rough: 0.2,
        front: r.separator ? PRINT.separator : PRINT.figures,
        field: [p.figure / 2, p.figure / 2],
        off: PITCH,
        core: paint.accent,
        fresh: own.painted ? 1 : undefined,
        own: [now, next, turn + play(r.place, r.separator), spin],
        thin: true,
      },
      { mesh: `rails ${place.w}`, at, ...steel, rough: 0.22, tiny: true },
    );
  });
  return parts;
};

/** The outermost points of everything that has to stay in the picture. */
export const edgesAt = (p: Plan, times: Times, t: number): V3[] => {
  const { window: w } = p;
  const [body, lever] = [bodyAt(p, times, t), leverM(p, times, t)];
  const round = Array.from({ length: 24 }, (_, k) => (k / 24) * TURN);
  const both = (n: number) => [-n, n] as const;
  return [
    ...round.flatMap((a) => {
      const [x, y] = rimAt(p, a);
      return [-0.4, 0.14].map((z) => point(body, [x * 1.03, y * 1.03, z]));
    }),
    ...both(w.w / 2 + FRAME).flatMap((x) =>
      both(w.h / 2 + FRAME).map((y) =>
        point(body, [x, w.y + y, faceOf(p) + 0.1]),
      ),
    ),
    ...both(0.48).flatMap((y) =>
      both(0.48).map((z) => point(body, [p.a + 0.43, 0.1 + y, z])),
    ),
    ...[0, 0.5, 0.7, 0.85, 1].flatMap((u) =>
      both(0.6).map((z) =>
        point(lever, [
          bow(p, u)[0] + (u === 1 ? 0.15 : 0),
          bow(p, u)[1] + 0.2,
          z,
        ]),
      ),
    ),
    ...(p.shape === "wide"
      ? round
          .slice(5, 20)
          .map((a) =>
            point(fingerM(p, times, t), [
              Math.cos(a) * (FINGER.r + FINGER.wire),
              Math.sin(a) * (FINGER.r + FINGER.wire),
              0,
            ]),
          )
      : []),
  ];
};

/** What the inside of the window frame mirrors. */
export const paneAt = (c: Counter, paint: Paint, t: number): Pane => {
  const { plan: p, times } = c;
  const m = bodyAt(p, times, t);
  const middle = point(m, [0, 0, 0]);
  const way = (v: V3) => norm(sub(point(m, v), middle));
  const [w, h] = [p.window.w / 2 + 0.3, p.window.h / 2 + 0.2];
  return {
    at: point(m, [0, p.window.y, faceOf(p) - 0.46]),
    x: way([1, 0, 0]),
    y: way([0, 1, 0]),
    w,
    h,
    old: paint.shown[0],
    fresh: paint.shown[1],
    rings: p.rings.map((r, k) => {
      const turned =
        t < times.dare ? -1 : carryAt(times, c.dial.rings[k]?.place ?? 0, t);
      // As on the ring itself: hidden at rest, before and after.
      return [
        (r.x + r.w / 2) / w,
        ((turned - mix(0.58, 0.42, clamp(turned))) * PITCH * 1.12) / h,
      ] as const;
    }),
  };
};
/** The lever, as the housing under it mirrors it. */
export const rodsAt = ({ plan: p, times }: Counter, t: number): Rod[] => {
  const m = leverM(p, times, t);
  const at = [0.1, 0.4, 0.66, 0.95].map((u) =>
    point(m, [...bow(p, u), 0] as unknown as V3),
  );
  return [0, 1, 2].map((k) => ({
    from: at[k] as V3,
    to: at[k + 1] as V3,
    r: 0.18 + k * 0.08,
  }));
};
