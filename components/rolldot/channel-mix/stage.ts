import { at, type Moment, seg, type Times } from "./action";
import { type Block, KIND, type Part, type Shot } from "./film";
import type { Look } from "./look";
import {
  add,
  chain,
  clamp,
  grow,
  type M4,
  mix,
  mix3,
  move,
  mul,
  point,
  turnX,
  turnY,
  turnZ,
  type V3,
} from "./math";
import {
  bar,
  box,
  circle,
  curl,
  loft,
  type Mesh,
  plate,
  prism,
  rounded,
} from "./mesh";
import type { Shape } from "./shape";
import { during, type Split } from "./split";
import { CARD, FASCIA, fieldOf, type Setting } from "./words";

/** How far the bead stands out at the fastest. */
const BEAD = 0.03;
const beadProfile = Array.from(
  { length: 13 },
  (_, k): readonly [number, number] => {
    const a = (k / 12 - 0.5) * 2;
    return [BEAD * 1.5 * a * a, a * 0.062];
  },
);

export const meshesFor = (s: Shape): Record<string, () => Mesh> => {
  const { thick, grind, high, wide } = s.blade;
  return {
    bar: () =>
      bar([s.D, s.H], 0.08, s.L, 0.07, {
        half: 0.014,
        deep: 0.024,
        down: 0.15,
      }),
    cap: () =>
      loft(
        rounded(-s.D / 2, -s.H / 2, s.D / 2, s.H / 2, 0.08, 7),
        [
          [0, 0],
          [0.003, 0.006],
          [0.008, 0.008],
        ],
        "front",
      ),
    // A soft bead all round the bar: what a seam pushes along while it runs.
    bead: () =>
      loft(
        rounded(
          -s.D / 2 - BEAD,
          -s.H / 2 - BEAD,
          s.D / 2 + BEAD,
          s.H / 2 + BEAD,
          0.08 + BEAD,
          7,
        ),
        beadProfile,
      ),
    blade: () =>
      prism(
        [
          [thick, grind],
          [thick, high],
          [-thick, high],
          [-thick, grind],
          [-0.003, 0],
          [0.003, 0],
        ],
        wide,
      ),
    head: () => box(0.5, 0.62, wide + 0.16, 0.05),
    collar: () => box(0.3, 0.14, wide + 0.02, 0.025),
    bolt: () => plate(circle(0.085, 6), 0.07, 0.012),
    washer: () => plate(circle(0.12, 40), 0.03, 0.008),
    bench: () => box(40, 3.4, 34, 0.018),
    curl: () => curl(0.03, 0.1, 2.1, 0.3, 0.01),
    flake: () => curl(0.016, 0.045, 1.4, 0.13, 0.007),
    card: () =>
      plate(
        rounded(-CARD.w / 2, -CARD.h / 2, CARD.w / 2, CARD.h / 2, 0.05, 6),
        0.045,
        0.01,
      ),
    pin: () => plate(circle(0.042, 28), 0.05, 0.016),
  };
};

/** Where the cards of the short pieces hang: the middle of each and its pin, in the room. */
export const cardsOf = (now: Moment, shape: Shape, setting: Setting) => {
  const { stand, H, L } = shape;
  const short = [0, 1, 2].filter((i) => setting.place[i] === "card");
  return short.map((i, order) => {
    const p = now.pieces[i] as Moment["pieces"][number];
    const mid = (p.a + p.b) / 2;
    const pair = short.includes(i - 1) || short.includes(i + 1);
    const left = pair && short.includes(i + 1);
    if (!stand) {
      const pin: V3 = [mid + p.x, H - 0.1, shape.D / 2 + p.z];
      const aside = pair ? (left ? -1 : 1) * (CARD.w / 2 - 0.09) : 0;
      return {
        i,
        order,
        pin,
        x: pin[0] + aside,
        y: pin[1] + CARD.h / 2 - CARD.pin,
      };
    }
    const high = L / 2 - mid;
    // Over the larger neighbour above, over the top of the bar, or beside it.
    const above =
      i === 0 || (i === 1 && short.includes(0))
        ? null
        : now.pieces[i === 2 && short.includes(1) ? 0 : i - 1];
    const room = above ? above.b - above.a : 9;
    const side = p.y;
    const x = pair
      ? (left ? -0.54 : 0.54) + side
      : room < 1.9
        ? H / 2 + CARD.w / 2 - 0.2
        : H / 2 - CARD.w / 2 - 0.1 + side;
    const pin: V3 = [room < 1.9 ? H / 2 - 0.1 : x, high, shape.D / 2 + p.z];
    return { i, order, pin, x, y: high + CARD.h / 2 - CARD.pin };
  });
};

export type Scene = {
  split: Split;
  shape: Shape;
  times: Times;
  setting: Setting;
  look: Look;
};
/** What the channels look like now: the plain bar takes its colours on, or gives them back. */
const coloursAt = ({ look }: Scene, raw: number) =>
  look.soap.map((c) => mix3(c, look.raw, raw));

/** From the middle of a piece that lies in the bar to its place in the room, x along it. */
export const placeOf = ({ shape }: Scene, p: Moment["pieces"][number]): M4 => {
  const { H, room, stand } = shape;
  const mid = (p.a + p.b) / 2;
  const half = (p.b - p.a) / 2;
  if (stand)
    return chain(
      room,
      move(mid - p.up, H / 2 + p.y, p.z),
      turnX(-p.turn),
      // It rocks on its lower edge.
      move(half, -H / 2, 0),
      turnZ(p.rock),
      move(-half, H / 2, 0),
    );
  return chain(
    move(mid + p.x + half, p.up, p.z),
    turnZ(-p.rock),
    move(-half, H / 2, 0),
    turnY(p.turn),
  );
};

export const partsAt = (scene: Scene, f: number): Part[] => {
  const { split, shape, times, setting, look } = scene;
  const { D, H, L, blade, room } = shape;
  const s = at(split, shape, times, f);
  const soap = coloursAt(scene, s.raw);
  const field = fieldOf(shape);
  const out: Part[] = [];
  s.pieces.forEach((p, i) => {
    if (p.b - p.a < 5e-4) return;
    const colour = soap[i] as V3;
    const place = chain(
      placeOf(scene, p),
      turnY(Math.PI / 2),
      move(0, 0, -(p.a + p.b) / 2),
    );
    const [first, last] = p.fresh;
    const inset = Math.min(0.008, (p.b - p.a) / 4);
    // An inner end that is not cut yet is a seam.
    const seam = (inner: boolean, cut: boolean) =>
      inner && !cut ? Math.max(1e-3, (1 - s.raw) * (1 + s.speed)) : 0;
    out.push({
      mesh: "bar",
      at: place,
      colour,
      rough: 0.5,
      kind: KIND.skin,
      size: [D / 2, H / 2, 0],
      own: [
        p.a + (first ? inset : 0),
        p.b - (last ? inset : 0),
        L / 10,
        seam(p.a > -L / 2 + 1e-4, first),
      ],
      seam: seam(p.b < L / 2 - 1e-4, last),
      front: s.q >= 1 && setting.place[i] !== "piece" ? -1 : i,
      field: [field.w / 2, field.h / 2],
      off: 0,
      ink: look.inks[i],
      grain: [0.014, 1.1],
    });
    const passed = clamp((f - times.rest - i * 6) / 20);
    const streak =
      passed > 0 && passed < 1 ? 0.55 * Math.sin(Math.PI * passed) : 0;
    for (const end of [0, 1] as const) {
      if (!p.fresh[end]) continue;
      out.push({
        mesh: "cap",
        at: chain(
          place,
          move(0, 0, end ? p.b - inset : p.a + inset),
          turnY(end ? 0 : Math.PI),
        ),
        colour: mul(colour, 0.96),
        rough: 0.12,
        kind: KIND.cut,
        own: [D / 2, H / 2, -0.9 + 1.9 * passed, streak],
      });
    }
  });

  // The channel that grows pushes its soap into the next one.
  if (s.speed > 0.02)
    s.cuts.forEach((x, k) => {
      const way =
        split.to[0] +
        (k ? split.to[1] : 0) -
        (split.from[0] + (k ? split.from[1] : 0));
      if (Math.abs(way) < 1e-4) return;
      const wide = 1 - (BEAD * 1.4 * (1 - s.speed)) / (D / 2);
      out.push({
        mesh: "bead",
        at: chain(
          room,
          move(x, H / 2, 0),
          turnY(Math.PI / 2),
          grow(wide, 1 - (BEAD * 1.4 * (1 - s.speed)) / (H / 2), 1),
        ),
        colour: soap[way > 0 ? k : k + 1] as V3,
        rough: 0.24,
        tiny: true,
      });
    });

  if (f < times.leave + 9.5) {
    const knife = (m: M4) => chain(room, move(s.x, s.y, 0), m);
    const top = blade.high;
    out.push({
      mesh: "blade",
      at: knife(move(0, 0, 0)),
      colour: [0.72, 0.725, 0.735],
      rough: 0.2,
      metal: 1,
      kind: KIND.steel,
    });
    out.push({
      mesh: "collar",
      at: knife(move(0, top - 0.13, 0)),
      colour: look.iron,
      rough: 0.4,
      kind: KIND.iron,
      size: [0.15, 0.07, blade.wide / 2 + 0.01],
    });
    out.push({
      mesh: "head",
      at: knife(move(0, top + 0.24, 0)),
      colour: look.iron,
      rough: 0.42,
      grain: [0.02, 2.8],
      kind: KIND.iron,
      size: [0.25, 0.31, blade.wide / 2 + 0.08],
    });
    for (const k of [-1, 1]) {
      const z = k * blade.wide * 0.3;
      out.push({
        mesh: "washer",
        at: knife(chain(move(0.262, top + 0.24, z), turnY(Math.PI / 2))),
        colour: [0.6, 0.6, 0.6],
        rough: 0.3,
        metal: 1,
        tiny: true,
      });
      out.push({
        mesh: "bolt",
        at: knife(
          chain(move(0.3, top + 0.24, z), turnY(Math.PI / 2), turnZ(0.3 * k)),
        ),
        colour: [0.55, 0.55, 0.55],
        rough: 0.28,
        metal: 1,
        tiny: true,
      });
    }
  }

  out.push(...shavings(scene, f, soap));

  for (const c of cardsOf(s, shape, setting)) {
    const from = times.leave + 5 + c.order * 3;
    const t = f - from;
    if (t <= 0) continue;
    const fall = (1 - clamp(t / 7)) ** 2;
    const swing =
      t < 5
        ? 0
        : 0.1 *
          Math.exp(-(t - 5) / 7) *
          Math.cos((t - 5) * 0.55) *
          (c.order ? 1 : -1);
    const z = D / 2 + 0.035 + (c.pin[2] - D / 2) + 0.012 * c.order;
    const lean = (c.order ? 0.012 : -0.018) + swing;
    const hang = chain(
      move(c.pin[0], c.pin[1] + 3.4 * fall, z + 0.5 * fall),
      turnZ(lean),
    );
    out.push({
      mesh: "card",
      at: chain(hang, move(c.x - c.pin[0], c.y - c.pin[1], 0)),
      colour: soap[c.i] as V3,
      rough: 0.55,
      kind: KIND.card,
      size: [CARD.w / 2, CARD.h / 2, 0],
      front: c.i,
      field: [field.w / 2, field.h / 2],
      ink: look.inks[c.i],
      grain: [0.01, 1.3],
    });
    out.push({
      mesh: "pin",
      at: chain(hang, move(0, 0, 0.03)),
      colour: [0.7, 0.7, 0.7],
      rough: 0.25,
      metal: 1,
      tiny: true,
    });
  }

  // What is engraved in the bench shows once the camera is far enough back to have all of it in the picture.
  const deep = setting.place.includes("bench") ? 0.62 : 0.45;
  const shown = seg(
    f,
    mix(times.leave, times.rest, deep),
    mix(times.leave, times.rest, deep + 0.38),
  );
  out.push({
    mesh: "bench",
    at: move(0, -1.7, shape.front - 17),
    colour: look.table.colour,
    rough: 0.44,
    kind: KIND.bench,
    grain: [0.01, 2.6],
    fade: look.table.far - 2,
    front: 0,
    field: [FASCIA.w / 2, FASCIA.h / 2],
    off: 0,
    size: [0, 1.7 - FASCIA.h / 2, 0],
    ink: mix3(mul(look.table.colour, 0.9), look.title, shown),
    seam: shown,
  });
  return out;
};

/** What flies off: a curl from the first blow, two crumbs from the second. */
const shavings = (
  { split, shape, times }: Scene,
  f: number,
  soap: readonly V3[],
): Part[] => {
  const { D, H, stand, room } = shape;
  const out: Part[] = [];
  const end = during(split, 1);
  const cut = (k: number) =>
    (end.part[0] + (k ? end.part[1] : 0) - 0.5) * shape.L;
  times.hits.forEach((hit, n) => {
    const t = f - hit;
    if (t <= 0) return;
    const k = split.cuts[n] as 0 | 1;
    // Of the soap that shows up best on the way down.
    const other = stand
      ? [k, k - 1].find((i) => split.to[i])
      : [k + 1, k + 2].find((i) => split.to[i]);
    const colour = soap[other ?? k] as V3;
    // It leaves the front edge of the cut, flies in a bow, and rolls out on the bench.
    const from = point(room, [
      cut(k) - (stand ? 0 : 0.14),
      stand ? H * 0.98 : H * 0.5,
      D / 2 + 0.12,
    ]);
    const land: V3 = stand
      ? [H / 2 + (n ? 0.4 : 0.3), 0.1, D / 2 + (n ? 0.02 : 0.24)]
      : [cut(k) - (n ? 0.3 : 0.52), 0.1, D / 2 + 0.25];
    const fly = (time: number, aside: V3, rise: number, low: number): V3 => {
      const u = clamp(t / time);
      const to = add(land, aside);
      return [
        mix(from[0], to[0], 1 - (1 - u) ** 1.5),
        mix(from[1], low, u * u) + rise * 4 * u * (1 - u) * (1 - 0.3 * u),
        mix(from[2], to[2], u) + (stand ? 0.2 * 4 * u * (1 - u) : 0),
      ];
    };
    const time = stand ? 11 - n * 3 : 9 - n * 2;
    const roll = Math.exp(-Math.max(0, t) / 7);
    if (!n) {
      out.push({
        mesh: "curl",
        at: chain(
          move(...fly(time, [0, 0, 0], 0.35, 0.1)),
          turnY(0.45 + 0.5 * roll),
          turnZ(11 * roll),
        ),
        colour,
        rough: 0.36,
        kind: KIND.shaving,
      });
      out.push({
        mesh: "flake",
        at: chain(
          move(...fly(time + 3, [-0.23, 0, 0.03], 0.55, 0.049)),
          turnY(0.1 + roll),
          turnZ(2.2 + 17 * roll),
        ),
        colour,
        rough: 0.36,
        kind: KIND.shaving,
      });
    } else {
      out.push({
        mesh: "flake",
        at: chain(
          move(...fly(time, [0.06, 0, 0.03], 0.6, 0.034)),
          turnY(-0.5 - 2 * roll),
          turnZ(1 - 21 * roll),
        ),
        colour,
        rough: 0.36,
        kind: KIND.shaving,
      });
    }
  });
  return out;
};

/** The pieces as steel and the bench mirror them. */
export const blocksAt = (scene: Scene, f: number): Block[] => {
  const { split, shape, times } = scene;
  const { H, D, stand } = shape;
  const s = at(split, shape, times, f);
  const soap = coloursAt(scene, s.raw);
  return s.pieces.flatMap((p, i) => {
    const half = (p.b - p.a) / 2;
    if (half < 2e-3) return [];
    return [
      {
        at: point(placeOf(scene, p), [0, 0, 0]),
        half: (stand ? [H / 2, half, D / 2] : [half, H / 2, D / 2]) as V3,
        yaw: p.turn,
        colour: mul(soap[i] as V3, 0.9),
      },
    ];
  });
};

export const shotAt = (
  scene: Scene,
  lens: Shot["lens"],
  time: (within: number) => number,
): Shot => {
  const { split, shape, times, look } = scene;
  const s = at(split, shape, times, time(0));
  const scar = (n: number) => {
    const k = split.cuts[n];
    if (k === undefined || shape.stand) return [0, 0] as const;
    const shift = n ? 0.095 : 0;
    return [(s.cuts[k] as number) + shift, s.open[n] as number] as const;
  };
  return {
    lens,
    lamp: look.lamp,
    room: look.room,
    table: look.table,
    blocks: (k) => blocksAt(scene, time(k)),
    scars: [scar(0), scar(1)],
    edge: shape.blade.wide / 2,
    stand: shape.stand,
    card: shape.stand ? [-1.5, 12] : [0.1, 2.9],
    parts: (k) => partsAt(scene, time(k)),
    moving: true,
    bloom: look.bloom,
    vignette: look.vignette,
  };
};
