/**
 * Where everything stands: the crop of the map, the pins, the cord between them and the name plates.
 * Solved for the last picture of the scene, in which every plate is in the frame and none of them
 * covers the cord, a pin or another plate.
 */
import {
  boxOf,
  chartOf,
  EARTH_KM,
  endsOf,
  type Ground,
  groundOf,
  kilometers,
  type LonLat,
  type MapView,
  type P2,
  type Steps,
  seamsOf,
  seaOf,
  viewOf,
} from "./map";
import {
  type Camera,
  clamp,
  depthOf,
  eyeOf,
  gapToLine,
  gapToShape,
  lensOf,
  type P3,
  RAD,
  TAU,
} from "./view";

/** Sizes in plate units. One unit is half the shorter side of the picture. */
export const PIN = 0.0165;
export const CORD = 0.0094;
/** Radius the cord runs on around a pin, and how much it climbs per turn. */
export const REEL = PIN + CORD * 0.94;
export const PITCH = CORD * 1.94;
export const LOW = 0.046;
export const PLATE = { z: 0.036, thick: 0.014 };
const TAIL = 0.085;

export type Place = { name: string; lon: number; lat: number; note?: string };
export type Unit = "km" | "mi" | "none";

/* -------------------------------------------------------------------- input */

const quote = (s: unknown) => (typeof s === "string" && s ? `“${s}”` : "");
/** Says what is wrong with the stops, before anything is drawn. */
export const checkStops = (stops: readonly Place[]) => {
  const fail = (what: string): never => {
    throw new Error(`Route Map: ${what}`);
  };
  if (!Array.isArray(stops) || stops.length < 2)
    fail(
      `stops needs at least 2 places, it has ${Array.isArray(stops) ? stops.length : 0}. Write them as { name: "Lisbon", lon: -9.14, lat: 38.72 }.`,
    );
  if (stops.length > 8)
    fail(`stops takes at most 8 places, it has ${stops.length}.`);
  stops.forEach((s, i) => {
    const who = `stop ${i + 1} ${quote(s?.name)}`.trim();
    for (const [key, limit] of [
      ["lat", 90],
      ["lon", 180],
    ] as const) {
      const v = s?.[key];
      if (typeof v !== "number" || !Number.isFinite(v))
        fail(
          `${who} has ${v === undefined ? `no ${key}` : `${key} ${typeof v === "string" ? `"${v}"` : v}`}. It has to be a number in degrees.`,
        );
      if (Math.abs(v) > limit)
        fail(
          `${who} has ${key} ${v}. It has to lie between -${limit} and ${limit}.${key === "lat" && Math.abs(v) <= 180 ? " Are lon and lat swapped?" : ""}`,
        );
    }
    if (
      i &&
      kilometers([stops[i - 1].lon, stops[i - 1].lat], [s.lon, s.lat]) < 1
    )
      fail(
        `stops ${i} and ${i + 1} are at the same place. The cord needs at least 1 km between two stops in a row.`,
      );
  });
};

/* ------------------------------------------------------------------- format */

export type Format = {
  /** The picture in the measure of the plates: the shorter side is 1080. */
  width: number;
  height: number;
  camera: Camera;
  /** Free rim of the last picture, as a share of the shorter side. */
  rim: number;
  /** How far the plates lie turned on the map, in degrees. */
  yaw: number;
};
const formatOf = (aspect: number): Format => {
  const short = 1080;
  const [width, height] =
    aspect >= 1 ? [short * aspect, short] : [short, short / aspect];
  // 540 pixels of the picture are one unit of the plate.
  const wide = (width / 540) * 0.97;
  const camera: Camera = {
    on: [0, 0, 0],
    wide,
    turn: -12,
    tilt: aspect >= 1.2 ? 38 : aspect > 0.8 ? 34 : 33,
    fov: aspect >= 1.2 ? 28 : aspect > 0.8 ? 22 : 17,
  };
  return { width, height, camera, rim: 0.055, yaw: aspect >= 1.2 ? 0 : -3 };
};

/**
 * A map of the whole earth is twice as wide as high. In a square or tall picture the camera walks around it
 * until the route runs up the picture.
 */
const around = (format: Format, points: readonly P2[]): Format => {
  const aspect = format.width / format.height;
  const tilt = aspect >= 1.2 ? 29 : 31;
  const camera = { ...format.camera, tilt };
  const scaleAt = (turn: number) => {
    const [c, s] = [Math.cos(turn * RAD), Math.sin(turn * RAD)];
    const b = boxOf(points.map(([x, y]): P2 => [c * x + s * y, c * y - s * x]));
    return Math.max(
      (b.x1 - b.x0) / (format.width / 540 - 0.2),
      ((b.y1 - b.y0) * Math.cos(tilt * RAD)) / (format.height / 540 - 0.2),
    );
  };
  let turn = camera.turn;
  if (aspect < 1.2)
    for (let t = -20; t >= -76; t -= 4)
      if (scaleAt(t) < scaleAt(turn) * 0.98) turn = t;
  return {
    ...format,
    camera: { ...camera, turn },
    yaw: format.yaw + turn - format.camera.turn,
  };
};

/* --------------------------------------------------------------------- types */

/** A straight run of the cord from one pin to the next, or from a pin over the edge of the map. */
export type Leg = {
  from: P3;
  to: P3;
  /** Unit direction on the plate. */
  dir: P2;
  length: number;
};
/** The cord around a pin: where it touches first, how far it runs around clockwise, and its height there. */
export type Reel = {
  pin: number;
  at: P2;
  start: number;
  angle: number;
  z: number;
};
export type Plate = {
  pin: number;
  x: number;
  y: number;
  /** Half its width and half its height. */
  w: number;
  h: number;
  /** The wire that holds it to its pin, from the pin to the plate. */
  wire: readonly [P2, P2];
};
export type Layout = {
  view: MapView;
  ground: Ground;
  format: Format;
  /** The block: left, bottom, right, top. */
  block: readonly [number, number, number, number];
  pins: { at: P2; top: number }[];
  reels: Reel[];
  /** One entry per leg; two runs where the leg crosses the edge of the map. */
  legs: Leg[][];
  tails: readonly [Leg, Leg];
  plates: Plate[];
  /** Direction of the plates and of the lamp, in radians. */
  yaw: number;
  sun: number;
  camera: Camera;
  /** Share of sea around the route. */
  sea: number;
};

/* -------------------------------------------------------------------- stops */

type Route = {
  /** Each place once. */
  places: LonLat[];
  /** Pins in the order the cord visits them. */
  visits: number[];
  /** First stop that belongs to a place. */
  first: number[];
};
const routeOf = (stops: readonly Place[]): Route => {
  const places: LonLat[] = [];
  const first: number[] = [];
  const visits = stops.map((s, i) => {
    const at: LonLat = [s.lon, s.lat];
    const known = places.findIndex((p) => kilometers(p, at) < 1);
    if (known >= 0) return known;
    places.push(at);
    first.push(i);
    return places.length - 1;
  });
  return { places, visits, first };
};

/** The stops that get a pin and a plate: every place once, in the order the cord reaches them first. */
export const platesOf = (stops: readonly Place[]) =>
  routeOf(stops).first.map((i) => stops[i]);

/** The small line on every plate: your note, or the way so far. */
export const notesOf = (stops: readonly Place[], unit: Unit): string[] => {
  const { visits, first } = routeOf(stops);
  let way = 0;
  const so = stops.map((s, i) => {
    if (i)
      way += kilometers([stops[i - 1].lon, stops[i - 1].lat], [s.lon, s.lat]);
    return way;
  });
  const write = (km: number) =>
    `${Math.round(unit === "mi" ? km / 1.609344 : km).toLocaleString("en-US")} ${unit}`;
  const round = visits.length > 2 && visits[visits.length - 1] === visits[0];
  return first.map((i, k) => {
    const own = stops[i].note;
    if (own !== undefined) return own;
    if (unit === "none") return "";
    if (i > 0) return write(so[i]);
    // A round trip ends where it began: its first plate carries the whole way.
    return round && k === 0 ? write(way) : "Start";
  });
};

/* --------------------------------------------------------------------- cord */

const turnOf = (a: number) => ((a % TAU) + TAU) % TAU;

/** Lays the cord: straight between the pins, around them on the same side, stacked where it comes back. */
const strings = (
  pins: readonly P2[],
  visits: readonly number[],
  seams: P2 | null,
): {
  legs: Leg[][];
  reels: Reel[];
  tails: readonly [Leg, Leg];
  tops: number[];
} => {
  const width = seams ? seams[1] - seams[0] : 0;
  const heads = visits.slice(1).map((v, i) => {
    const [a, b] = [pins[visits[i]], pins[v]];
    let dx = b[0] - a[0];
    // The shorter way leads over the edge of the map.
    const turn = width && Math.abs(dx) > width / 2 ? -Math.sign(dx) : 0;
    dx += turn * width;
    const l = Math.hypot(dx, b[1] - a[1]);
    return { turn, dir: [dx / l, (b[1] - a[1]) / l] as P2, l };
  });
  const angleOf = (dir: P2) => Math.atan2(dir[0], -dir[1]);
  const counts = pins.map((_, p) => visits.filter((v) => v === p).length);
  const heights = pins.map(() => LOW);
  const n = visits.length - 1;
  const reels = visits.map((pin, i): Reel => {
    const into = heads[Math.max(0, i - 1)].dir;
    const out = heads[Math.min(n - 1, i)].dir;
    const start = angleOf(i ? into : out);
    const more = i && i < n ? turnOf(start - angleOf(out)) : 0;
    const turns = counts[pin] > 1 ? 1 : i && i < n && more > 4 ? 2 : 3;
    const angle = turns * TAU + more;
    const z = heights[pin];
    heights[pin] = z + (angle / TAU) * PITCH + PITCH;
    return { pin, at: pins[pin], start, angle, z };
  });
  const end = (r: Reel) => r.z + (r.angle / TAU) * PITCH;
  const legs = heads.map(({ dir, l, turn }, i): Leg[] => {
    const [a, b] = [reels[i], reels[i + 1]];
    const side: P2 = [-dir[1] * REEL, dir[0] * REEL];
    const from: P3 = [a.at[0] + side[0], a.at[1] + side[1], end(a)];
    const to: P3 = [from[0] + dir[0] * l, from[1] + dir[1] * l, b.z];
    if (!turn || !seams) return [{ from, to, dir, length: l }];
    const rim = turn < 0 ? seams[0] : seams[1];
    const k = (rim - from[0]) / (to[0] - from[0]);
    const y = from[1] + (to[1] - from[1]) * k;
    const other = turn < 0 ? seams[1] : seams[0];
    // Over the edge it lies on the block.
    return [
      { from, to: [rim, y, CORD], dir, length: l * k },
      {
        from: [other, y, CORD],
        to: [b.at[0] + side[0], b.at[1] + side[1], b.z],
        dir,
        length: l * (1 - k),
      },
    ];
  });
  const tail = (r: Reel, dir: P2, z: number, sign: number): Leg => {
    const from: P3 = [r.at[0] - dir[1] * REEL, r.at[1] + dir[0] * REEL, z];
    const d: P2 = [dir[0] * sign, dir[1] * sign];
    return {
      from,
      to: [from[0] + d[0] * TAIL, from[1] + d[1] * TAIL, z - 0.012],
      dir: d,
      length: TAIL,
    };
  };
  const last = reels[n];
  return {
    legs,
    reels,
    tails: [
      tail(reels[0], heads[0].dir, reels[0].z, -1),
      tail(last, heads[n - 1].dir, end(last), 1),
    ],
    tops: heights.map((h) => Math.max(0.155, h + 0.03)),
  };
};

/** Pins that stand too close step aside until the cord fits between them. */
const spread = (at: readonly P2[], least: number): P2[] => {
  const p = at.map(([x, y]): [number, number] => [x, y]);
  for (let round = 0; round < 80; round++) {
    let moved = false;
    for (let i = 0; i < p.length; i++)
      for (let j = i + 1; j < p.length; j++) {
        let [dx, dy] = [p[j][0] - p[i][0], p[j][1] - p[i][1]];
        let d = Math.hypot(dx, dy);
        if (d >= least - 1e-4) continue;
        if (d < 1e-6) [dx, dy, d] = [1, 0.3 * (j - i), 1];
        const by = (least - d) / 2 / d;
        p[i][0] -= dx * by;
        p[i][1] -= dy * by;
        p[j][0] += dx * by;
        p[j][1] += dy * by;
        moved = true;
      }
    if (!moved) break;
  }
  return p;
};

/** A pin at the coast stands on the land and not in the cliff, if there is room for it. */
const ashore = (at: P2, { coast, half, w }: Ground): P2 => {
  let [x, y] = at;
  const e = (2.5 * half[0]) / w;
  const want = PIN * 1.75;
  for (let i = 0; i < 24; i++) {
    const d = coast(x, y);
    if (d >= want || d < -0.034) break;
    const [gx, gy] = [
      coast(x + e, y) - coast(x - e, y),
      coast(x, y + e) - coast(x, y - e),
    ];
    const l = Math.hypot(gx, gy);
    if (l < e * 0.4) break;
    const by = Math.min(0.004, want - d + 1e-4);
    x += (gx / l) * by;
    y += (gy / l) * by;
  }
  return Math.hypot(x - at[0], y - at[1]) < 0.07 ? [x, y] : at;
};

/* ------------------------------------------------------------------- plates */

type Look = (p: P3) => P2;
type Things = {
  /** Lines nothing may cover, in the picture, with half their thickness. */
  lines: { a: P2; b: P2; r: number; pin: number }[];
  /** The pins and what is around them, as they stand on the plate. */
  pins: readonly P2[];
  shadows: (readonly [P2, P2])[];
};
/** Direction in which a shadow falls, per unit of height. The lamp stands at the upper left. */
const SHADE: P2 = [1.42, -1.0];

const thingsOf = (
  look: Look,
  pins: readonly P2[],
  s: ReturnType<typeof strings>,
  px: number,
  sun: number,
): Things => {
  const [cs, sn] = [Math.cos(sun), Math.sin(sun)];
  const fall: P2 = [
    cs * SHADE[0] - sn * SHADE[1],
    sn * SHADE[0] + cs * SHADE[1],
  ];
  const lines: Things["lines"] = [];
  const shadows: Things["shadows"] = [];
  pins.forEach(([x, y], pin) => {
    const top = s.tops[pin];
    lines.push({ a: look([x, y, 0]), b: look([x, y, top]), r: REEL * px, pin });
    shadows.push([
      [x, y],
      [x + fall[0] * top, y + fall[1] * top],
    ]);
  });
  for (const leg of [...s.legs.flat(), ...s.tails]) {
    lines.push({ a: look(leg.from), b: look(leg.to), r: CORD * px, pin: -1 });
    const drop = ([x, y, z]: P3): P2 => {
      const h = z - PLATE.z;
      return [x + fall[0] * h, y + fall[1] * h];
    };
    shadows.push([drop(leg.from), drop(leg.to)]);
  }
  return { lines, pins, shadows };
};

export const cornersOf = (
  p: { x: number; y: number; w: number; h: number },
  yaw: number,
  z = PLATE.z + PLATE.thick / 2,
): P3[] => {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  return (
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const
  ).map(([i, j]) => [
    p.x + c * i * p.w - s * j * p.h,
    p.y + s * i * p.w + c * j * p.h,
    z,
  ]);
};

type Spot = { x: number; y: number; w: number; h: number; shape: P2[] };
/** Smallest free space around a plate in the picture, in pixels. */
const FREE = 9;
const HARD = 1000;

const placePlates = (
  sizes: readonly P2[],
  things: Things,
  look: Look,
  format: Format,
  yaw: number,
  ground: Ground | null,
): { spots: Spot[]; hard: number } => {
  const [cx, sy] = [Math.cos(yaw), Math.sin(yaw)];
  const safe: P2 = [
    format.width / 2 - format.rim * 1080,
    format.height / 2 - format.rim * 1080,
  ];
  const options = sizes.map(([w, h], i) => {
    const [px, py] = things.pins[i];
    const list: { spot: Spot; cost: number }[] = [];
    for (let a = 0; a < 40; a++)
      for (const far of [0.052, 0.085, 0.13, 0.2, 0.3]) {
        const t = (a / 40) * TAU;
        const [ux, uy] = [Math.cos(t), Math.sin(t)];
        // The plate touches a circle around the pin.
        const k = Math.min(
          w / Math.max(1e-6, Math.abs(ux)),
          h / Math.max(1e-6, Math.abs(uy)),
        );
        const r = far + k;
        const x = px + (cx * ux - sy * uy) * r;
        const y = py + (sy * ux + cx * uy) * r;
        const plate = { x, y, w, h };
        const shape = cornersOf(plate, yaw).map(look);
        let cost = (far - 0.052) * 9;
        // Behind its pin a plate reads worse than in front of it or beside it.
        cost += uy > 0.35 ? 0.35 : 0;
        for (const [sx, sy2] of shape) {
          const over =
            Math.max(0, Math.abs(sx) - safe[0]) +
            Math.max(0, Math.abs(sy2) - safe[1]);
          if (over > 0.5) cost += HARD / 4 + over * 2;
        }
        for (const l of things.lines) {
          const gap = gapToLine(shape, l.a, l.b) - l.r;
          if (gap < FREE) cost += HARD;
          else if (gap < 2.4 * FREE) cost += 0.6 * (1 - gap / FREE / 2.4);
        }
        const flat = cornersOf(plate, yaw, 0).map(([u, v]): P2 => [u, v]);
        for (const [p, q] of things.shadows)
          if (gapToLine(flat, p, q) < 0.02) cost += 1.1;
        if (ground) {
          let land = 0;
          let near = 0;
          for (let gx = -3; gx <= 3; gx++)
            for (let gy = -1; gy <= 1; gy++) {
              const [u, v] = [(gx / 3) * w, gy * h];
              const d = ground.coast(x + cx * u - sy * v, y + sy * u + cx * v);
              if (d > 0) land++;
              if (Math.abs(d) < 0.02) near++;
            }
          const share = land / 21;
          cost += 0.8 * Math.min(share, 1 - share) + 0.5 * (near / 21);
          // White on the dark sea is easier to find than white on white.
          cost += 0.35 * share;
        }
        list.push({ spot: { ...plate, shape }, cost });
      }
    return list.sort((p, q) => p.cost - q.cost).slice(0, 70);
  });
  const hits = (a: Spot, b: Spot) => {
    const reach = Math.hypot(a.w + b.w, a.h + b.h) * 1.1;
    if (Math.hypot(a.x - b.x, a.y - b.y) > reach) return false;
    return gapToShape(a.shape, b.shape) < FREE * 1.5;
  };
  // The plates with the fewest good places choose first, then everyone may choose again.
  const order = options
    .map((_, i) => i)
    .sort((a, b) => options[b][0].cost - options[a][0].cost);
  const chosen = new Array<{ spot: Spot; cost: number } | null>(
    sizes.length,
  ).fill(null);
  let hard = 0;
  for (let round = 0; round < 5; round++) {
    hard = 0;
    for (const i of order) {
      let best = Number.POSITIVE_INFINITY;
      for (const o of options[i]) {
        let c = o.cost;
        for (let j = 0; j < chosen.length && c < best; j++) {
          const other = chosen[j];
          if (j !== i && other && hits(o.spot, other.spot)) c += HARD;
        }
        if (c < best) {
          best = c;
          chosen[i] = o;
        }
      }
      if (best >= HARD / 4) hard++;
    }
  }
  return { spots: chosen.map((c) => (c as { spot: Spot }).spot), hard };
};

/* ------------------------------------------------------------------ the whole */

const MIN_KM = 30;
/** How much of the picture should be sea, and how short the route may get for it. */
const COAST = 0.12;
const CLOSE = 0.62;

export type Size = { w: number; h: number };

/** `sizes` are the plates in plate units, one per different place. `raster` is the width of the map in pixels. */
export const layOut = function* (
  stops: readonly Place[],
  aspect: number,
  sizes: readonly Size[],
  raster: number,
): Steps<Layout> {
  const route = routeOf(stops);
  const chart = chartOf(stops.map((s): LonLat => [s.lon, s.lat]));
  const raw = route.places.map(chart.raw);
  const whole = chart.kind === "world";
  const crosses =
    whole &&
    route.visits.some(
      (v, i) =>
        i > 0 && Math.abs(raw[v][0] - raw[route.visits[i - 1]][0]) > Math.PI,
    );
  // A cord that leaves the map needs the whole width of it in the picture.
  const height = raw.reduce((s, p) => s + p[1], 0) / raw.length;
  const all: P2[] = crosses
    ? [...raw, [-Math.PI, height], [Math.PI, height]]
    : raw;
  const format = whole ? around(formatOf(aspect), all) : formatOf(aspect);
  const yaw = format.yaw * RAD;
  const [turnX, turnY] = [
    Math.cos(format.camera.turn * RAD),
    Math.sin(format.camera.turn * RAD),
  ];
  /** The lamp stands at the upper left of the picture, wherever the camera has walked. */
  const sun = (format.camera.turn - formatOf(aspect).camera.turn) * RAD;
  const [halfW, halfH] = [
    format.width / 2 - format.rim * 1080,
    format.height / 2 - format.rim * 1080,
  ];

  const attempt = (
    view: MapView,
    camera: Camera,
    shrink: number,
    ground: Ground | null,
  ) => {
    const eye = eyeOf(camera);
    const look = lensOf(eye, format.width);
    const px = format.width / camera.wide;
    const at = raw.map(
      ([x, y]): P2 => [
        (x - view.middle[0]) / view.half,
        (y - view.middle[1]) / view.half,
      ],
    );
    const pins = spread(ground ? at.map((p) => ashore(p, ground)) : at, 0.13);
    const seams = crosses ? seamsOf(view) : null;
    const cord = strings(pins, route.visits, seams);
    const things = thingsOf(look, pins, cord, px, sun);
    const placed = placePlates(
      sizes.map(({ w, h }): P2 => [(w / 2) * shrink, (h / 2) * shrink]),
      things,
      look,
      format,
      yaw,
      ground,
    );
    const seen = [
      ...placed.spots.flatMap((s) => s.shape),
      ...things.lines.flatMap((l) => [l.a, l.b]),
      ...(seams
        ? cord.legs
            .filter((l) => l.length > 1)
            .flatMap((l) => [look(l[0].to), look(l[1].from)])
        : []),
    ];
    return { pins, cord, placed, look, eye, box: boxOf(seen), px };
  };

  // Find the closest crop in which everything has room. Start too close and step back.
  const b = boxOf(all);
  const seenFrom = boxOf(
    all.map(([x, y]): P2 => [turnX * x + turnY * y, turnX * y - turnY * x]),
  );
  const size0 = whole ? seenFrom : b;
  let half = Math.max(
    (size0.x1 - size0.x0) / 2 / (format.width / 1080 - 0.1),
    (size0.y1 - size0.y0) / 2 / (format.height / 1080 - 0.1),
    MIN_KM / EARTH_KM,
  );
  let middle: P2 = crosses
    ? [0, (b.y0 + b.y1) / 2]
    : [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  let camera = format.camera;
  let best: {
    view: MapView;
    shrink: number;
    hard: number;
    over: number;
  } | null = null;
  search: for (const shrink of [1, 0.88, 0.76]) {
    let size = half;
    let mid = middle;
    for (let step = 0; step < 16; step++) {
      let view = viewOf(chart, mid, size);
      let over = 0;
      let hard = 0;
      for (let center = 0; center < 3; center++) {
        const a = attempt(view, camera, shrink, null);
        yield;
        over =
          Math.max(0, (a.box.x1 - a.box.x0) / 2 - halfW) +
          Math.max(0, (a.box.y1 - a.box.y0) / 2 - halfH);
        hard = a.placed.hard;
        const [right, up] = [
          (a.box.x0 + a.box.x1) / 2 / a.px,
          (a.box.y0 + a.box.y1) / 2 / a.px,
        ];
        const shift: P2 = [
          turnX * right - turnY * up,
          turnY * right + turnX * up,
        ];
        mid = [
          crosses ? 0 : view.middle[0] + shift[0] * size,
          view.middle[1] + shift[1] * size,
        ];
        view = viewOf(chart, mid, size);
      }
      if (!best || hard * 100 + over < best.hard * 100 + best.over - 0.5)
        best = { view, shrink, hard, over };
      if (hard === 0 && over < 1) break search;
      size *= 1.07;
    }
    middle = best?.view.middle ?? middle;
    half = Math.max(half, (best?.view.half ?? half) * 0.8);
  }
  if (!best) throw new Error("Route Map: no crop found.");
  const { shrink } = best;
  let { view } = best;
  // A short route far inland would lie on a blank plate. The crop opens until the sea comes into the picture.
  if (!whole) {
    const window: P2 = [format.width / 1080, format.height / 1080];
    const route = Math.max(
      ...raw.flatMap((p) =>
        raw.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])),
      ),
    );
    let shown = yield* seaOf(view, window);
    for (
      let half = view.half * 1.12;
      shown < COAST && route / half > CLOSE;
      half *= 1.12
    ) {
      const wider = viewOf(chart, view.middle, half);
      const sea = yield* seaOf(wider, window);
      if (sea > shown + 0.01 || sea >= COAST) {
        shown = sea;
        view = wider;
      }
    }
  }

  // The block reaches well past the picture. A map of the whole earth ends where it is cut.
  const reach: P2 = whole
    ? [9, 9]
    : [
        Math.max(3.9, (format.width / 1080) * 2.2),
        Math.max(3.1, (format.height / 1080) * 1.75),
      ];
  const [cut, ends] = [seamsOf(view), endsOf(view)];
  const over = crosses ? 0 : 0.35 / view.half;
  const block = [
    Math.max(-reach[0], cut ? cut[0] - over : -reach[0]),
    Math.max(-reach[1], ends ? ends[0] : -reach[1]),
    Math.min(reach[0], cut ? cut[1] + over : reach[0]),
    Math.min(reach[1], ends ? ends[1] : reach[1]),
  ] as const;
  const extent: P2 = [
    Math.max(-block[0], block[2]) + 0.02,
    Math.max(-block[1], block[3]) + 0.02,
  ];
  const ground = yield* groundOf(view, extent, raster, 0.0065, 0.0024);

  // Place the plates again, now with the coast in view, and close the frame around the result.
  let a = attempt(view, camera, shrink, ground);
  for (let i = 0; i < 7; i++) {
    yield;
    const { box } = a;
    const [w, h] = [(box.x1 - box.x0) / 2, (box.y1 - box.y0) / 2];
    const need = Math.max(w / halfW, h / halfH);
    const [sx, sy] = [
      (box.x0 + box.x1) / 2 / a.px,
      (box.y0 + box.y1) / 2 / a.px,
    ];
    const { eye } = a;
    // Up in the picture is farther away on the plate.
    const far = sy / Math.max(0.3, Math.cos(camera.tilt * RAD));
    const north: P2 = [-turnY, turnX];
    camera = {
      ...camera,
      on: [
        camera.on[0] + eye.x[0] * sx + north[0] * far,
        camera.on[1] + eye.x[1] * sx + north[1] * far,
        0,
      ],
      wide: Math.max(
        format.camera.wide * 0.9,
        camera.wide *
          Math.min(1.12, Math.max(0.9, need > 1 ? need * 1.002 : mixTo(need))),
      ),
    };
    a = attempt(view, camera, shrink, ground);
  }

  let [water, count] = [0, 0];
  for (let i = -10; i <= 10; i++)
    for (let j = -10; j <= 10; j++) {
      count++;
      if (
        ground.coast(
          camera.on[0] + (i / 10) * (format.width / 1080),
          camera.on[1] + (j / 10) * (format.height / 1080),
        ) < 0
      )
        water++;
    }
  return {
    view,
    ground,
    format,
    block,
    pins: a.pins.map((at, i) => ({ at, top: a.cord.tops[i] })),
    reels: a.cord.reels,
    legs: a.cord.legs,
    tails: a.cord.tails,
    plates: a.placed.spots.map(({ x, y, w, h }, i) => {
      const at = a.pins[i];
      // The wire leaves the pin and ends under the nearest rim of the plate.
      const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
      const [dx, dy] = [at[0] - x, at[1] - y];
      const u = clamp(c * dx + s * dy, 0.03 - w, w - 0.03);
      const v = clamp(-s * dx + c * dy, 0.03 - h, h - 0.03);
      return {
        pin: i,
        x,
        y,
        w,
        h,
        wire: [at, [x + c * u - s * v, y + s * u + c * v]] as const,
      };
    }),
    yaw,
    sun,
    camera,
    sea: water / count,
  };
};
/** A frame that is too wide closes in steps, so that it does not swing. */
const mixTo = (need: number) => 1 + (need - 1) * 0.8;

/** Sharp depth: how far the nearest and the farthest plate are from the camera. */
export const depthsOf = (l: Layout): P2 => {
  const eye = eyeOf(l.camera);
  const d = l.plates
    .flatMap((p) => cornersOf(p, l.yaw))
    .concat(l.pins.map((p): P3 => [p.at[0], p.at[1], 0.08]))
    .map((p) => depthOf(eye, p));
  return [Math.min(...d), Math.max(...d)];
};
