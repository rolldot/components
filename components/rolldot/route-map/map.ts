/**
 * A piece of the earth on a flat plate: from places with longitude and latitude to a map around them,
 * and from the map to the distance every point has to the next coast and the next river.
 * Knows nothing about cords, pins or light, so any other scene on a map can use it.
 */
import { LAKES, LAND, RIVERS, STEP } from "./earth";
import { clamp, cross, dot, type P3, RAD } from "./view";

export type P2 = readonly [number, number];
/** Longitude and latitude in degrees. */
export type LonLat = readonly [number, number];

/**
 * Work in small steps. The map takes most of a second, and a page should stay awake meanwhile:
 * a player pauses between two steps, a render runs through. The result is the same.
 */
export type Steps<T> = Generator<undefined, T>;
/** Pixels per step in the loops over a whole picture. */
const SLICE = 1 << 18;

export const EARTH_KM = 6371;
export const wrap = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;

/* --------------------------------------------------------------------- data */

/** The visible characters of ASCII that need no escape, then the letters from À to ɏ. */
const ABC = Array.from({ length: 495 }, (_, i) =>
  String.fromCharCode(i < 95 ? 32 + i : 97 + i),
)
  .filter((c) => !'"\\`$<. '.includes(c))
  .join("");
const ONE = 426;
const TWO = 61;

/** Reads the lines back: one character for a small step, two for a longer one, four for a jump. */
const unpack = (text: string): LonLat[][] => {
  const size = ABC.length;
  const value = new Map([...ABC].map((c, i) => [c, i]));
  let [x, y] = [0, 0];
  return text.split(".").map((line) => {
    const steps: number[] = [];
    for (let i = 0; i < line.length; ) {
      const next = () => value.get(line[i++]) ?? 0;
      let z = next();
      if (z === ONE + TWO) z = ONE + (next() * size + next()) * size + next();
      else if (z >= ONE) z = ONE + (z - ONE) * size + next();
      steps.push(z % 2 ? -(z + 1) / 2 : z / 2);
    }
    const out: LonLat[] = [];
    for (let i = 0; i < steps.length; i += 2) {
      x += steps[i];
      y += steps[i + 1];
      out.push([x * STEP, y * STEP]);
    }
    return out;
  });
};

type Earth = { land: LonLat[][]; lakes: LonLat[][]; rivers: LonLat[][] };
let known: Earth | null = null;
const earth = (): Earth => {
  known ??= {
    land: unpack(LAND),
    lakes: unpack(LAKES),
    rivers: unpack(RIVERS),
  };
  return known;
};

/* ------------------------------------------------------------------- sphere */

const toV = ([lon, lat]: LonLat): P3 => [
  Math.cos(lat * RAD) * Math.cos(lon * RAD),
  Math.cos(lat * RAD) * Math.sin(lon * RAD),
  Math.sin(lat * RAD),
];
const toLonLat = ([x, y, z]: P3): LonLat => [
  Math.atan2(y, x) / RAD,
  Math.atan2(z, Math.hypot(x, y)) / RAD,
];
const angle = (a: P3, b: P3) =>
  Math.atan2(Math.hypot(...cross(a, b)), dot(a, b));

/** Kilometers along the shortest way over the earth. */
export const kilometers = (a: LonLat, b: LonLat) =>
  EARTH_KM * angle(toV(a), toV(b));

/** Points along the shortest way from one place to another. */
const shortest = (a: LonLat, b: LonLat, n: number): LonLat[] => {
  const [u, v] = [toV(a), toV(b)];
  const w = angle(u, v);
  const s = Math.sin(w);
  return Array.from({ length: n + 1 }, (_, i) => {
    const k = i / n;
    const [p, q] =
      s < 1e-6 ? [1 - k, k] : [Math.sin((1 - k) * w) / s, Math.sin(k * w) / s];
    return toLonLat([
      u[0] * p + v[0] * q,
      u[1] * p + v[1] * q,
      u[2] * p + v[2] * q,
    ]);
  });
};

/* --------------------------------------------------------------- projection */

export type Projection = {
  kind: "region" | "world";
  center: LonLat;
  /** Longitude and latitude to the flat map. One unit is one radius of the earth. */
  raw: (p: LonLat) => P2;
};

/** Stereographic around the middle of the route: every coast keeps its shape, and the date line does not exist. */
const region = (center: LonLat): Projection => {
  const [l0, p0] = [center[0] * RAD, center[1] * RAD];
  const [s0, c0] = [Math.sin(p0), Math.cos(p0)];
  return {
    kind: "region",
    center,
    raw: ([lon, lat]) => {
      const [l, p] = [lon * RAD - l0, lat * RAD];
      const [sp, cp] = [Math.sin(p), Math.cos(p)];
      const cosc = s0 * sp + c0 * cp * Math.cos(l);
      // What lies beyond 150 degrees is never in the picture. It only has to stay on its side.
      const k = 2 / (1 + Math.max(cosc, -0.866));
      return [k * cp * Math.sin(l), k * (c0 * sp - s0 * cp * Math.cos(l))];
    },
  };
};
const fromRegion = ([l0, p0]: LonLat, [x, y]: P2): LonLat => {
  const r = Math.hypot(x, y);
  if (r < 1e-9) return [l0, p0];
  const c = 2 * Math.atan(r / 2);
  const [s, k] = [Math.sin(p0 * RAD), Math.cos(p0 * RAD)];
  const lat = Math.asin(
    clamp(Math.cos(c) * s + (y * Math.sin(c) * k) / r, -1, 1),
  );
  const lon = Math.atan2(
    x * Math.sin(c),
    r * k * Math.cos(c) - y * s * Math.sin(c),
  );
  return [wrap(l0 + lon / RAD), lat / RAD];
};

/** Patterson's cylindrical projection for routes around the world, turned so that it is cut where no stop is. */
const world = (l0: number): Projection => ({
  kind: "world",
  center: [l0, 0],
  raw: ([lon, lat]) => {
    const p = lat * RAD;
    const q = p * p;
    return [
      wrap(lon - l0) * RAD,
      p * (1.0148 + q * q * (0.23185 + q * (-0.14499 + q * 0.02406))),
    ];
  },
});

export type Box = { x0: number; x1: number; y0: number; y1: number };
export const boxOf = (points: readonly P2[]): Box => {
  let [x0, x1, y0, y1] = [1e9, -1e9, 1e9, -1e9];
  for (const [x, y] of points) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  return { x0, x1, y0, y1 };
};

/** Picks the projection for a set of places, in the order a line visits them. */
export const chartOf = (places: readonly LonLat[]): Projection => {
  const at = places.map(([lon, lat]): LonLat => [wrap(lon), lat]);
  const line = at.slice(1).flatMap((b, i) => shortest(at[i], b, 24));
  const all = [...at, ...line];
  // Start with the mean direction, then move until the places sit in the middle of the map.
  const sum = at
    .map(toV)
    .reduce((s, v) => [s[0] + v[0], s[1] + v[1], s[2] + v[2]] as const, [
      0, 0, 0,
    ] as P3);
  let center: LonLat = Math.hypot(...sum) < 1e-3 ? at[0] : toLonLat(sum);
  for (let i = 0; i < 4; i++) {
    const b = boxOf(all.map(region(center).raw));
    center = fromRegion(center, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]);
  }
  const reach = Math.max(...all.map((p) => angle(toV(p), toV(center)))) / RAD;
  if (reach <= 52) return region(center);
  // The map is cut where the route never comes by, or else in the widest gap between two stops.
  const widest = (points: readonly LonLat[]) => {
    const ls = points.map((p) => p[0]).sort((a, b) => a - b);
    let gap = ls[0] + 360 - ls[ls.length - 1];
    let cut = (ls[0] + 360 + ls[ls.length - 1]) / 2;
    for (let i = 1; i < ls.length; i++)
      if (ls[i] - ls[i - 1] > gap) {
        gap = ls[i] - ls[i - 1];
        cut = (ls[i] + ls[i - 1]) / 2;
      }
    return { gap, cut };
  };
  const free = widest(all);
  const { cut } = free.gap > 24 ? free : widest(at);
  return world(wrap(cut + 180));
};

/** The map at one scale: `middle` of the raw projection lies at (0, 0), and `half` of it is one unit. y points north. */
export type MapView = {
  projection: Projection;
  middle: P2;
  half: number;
  /** Kilometers one unit stands for in the middle of the map. */
  km: number;
  project: (p: LonLat) => P2;
};
export const viewOf = (
  projection: Projection,
  middle: P2,
  half: number,
): MapView => ({
  projection,
  middle,
  half,
  km: half * EARTH_KM,
  project: (p) => {
    const [x, y] = projection.raw(p);
    return [(x - middle[0]) / half, (y - middle[1]) / half];
  },
});
/** Where the map of the whole earth is cut, left and right, in units of the view. */
export const seamsOf = (view: MapView): P2 | null =>
  view.projection.kind === "world"
    ? [
        (-Math.PI - view.middle[0]) / view.half,
        (Math.PI - view.middle[0]) / view.half,
      ]
    : null;

/** The northern and the southern end of a map of the earth, in units of the view. */
export const endsOf = (view: MapView): P2 | null =>
  view.projection.kind === "world"
    ? [
        (view.projection.raw([0, -61])[1] - view.middle[1]) / view.half,
        (view.projection.raw([0, 85])[1] - view.middle[1]) / view.half,
      ]
    : null;

/* ------------------------------------------------------------------ drawing */

const inside = (ring: readonly LonLat[], [x, y]: LonLat) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = [ring[i], ring[j]];
    if (
      a[1] > y !== b[1] > y &&
      x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]
    )
      hit = !hit;
  }
  return hit;
};
/** An edge that is no coast: the data is cut at the date line and at the south pole. */
const isCut = (a: LonLat, b: LonLat) =>
  (Math.abs(a[0]) > 179.97 && Math.abs(b[0]) > 179.97) ||
  (a[1] < -89.9 && b[1] < -89.9);
/** Long edges bend in the projection. */
const dense = (line: readonly LonLat[], closed: boolean) =>
  (closed ? line : line.slice(0, -1)).flatMap((a, i) => {
    const b = line[(i + 1) % line.length];
    const n = Math.max(
      1,
      Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / 3),
    );
    return Array.from(
      { length: closed || i < line.length - 2 ? n : n + 1 },
      (_, k): LonLat => [
        a[0] + ((b[0] - a[0]) * k) / n,
        a[1] + ((b[1] - a[1]) * k) / n,
      ],
    );
  });
/** Rounds the corners of a line. Up close the data is coarser than the picture. */
const rounded = (line: P2[], closed: boolean): P2[] => {
  const out: P2[] = closed ? [] : [line[0]];
  const n = closed ? line.length : line.length - 1;
  for (let i = 0; i < n; i++) {
    const [a, b] = [line[i], line[(i + 1) % line.length]];
    out.push(
      [a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25],
      [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75],
    );
  }
  if (!closed) out.push(line[line.length - 1]);
  return out;
};

type Pen = {
  c: CanvasRenderingContext2D;
  view: MapView;
  /** Plate units to pixels. */
  put: (p: P2) => P2;
  round: number;
};

/** Every place a line of the data has on the map: once on a region, on up to three turns of a world map. */
const placed = (
  { c, view, put, round }: Pen,
  line: readonly LonLat[],
  closed: boolean,
): { shapes: P2[][]; points: LonLat[] } => {
  const { projection } = view;
  const points = dense(line, closed);
  const smooth = (shape: P2[]) => {
    let s = shape;
    for (let i = 0; i < round && s.length > 2; i++) s = rounded(s, closed);
    return s;
  };
  if (projection.kind === "region")
    return {
      shapes: [smooth(points.map((p) => put(view.project(p))))],
      points,
    };
  const l0 = projection.center[0];
  let last = wrap(points[0][0] - l0);
  const flat = points.map(([lon, lat]): P2 => {
    let l = wrap(lon - l0);
    while (l - last > 180) l -= 360;
    while (l - last < -180) l += 360;
    last = l;
    const y = projection.raw([0, lat])[1];
    return [
      (l * RAD - view.middle[0]) / view.half,
      (y - view.middle[1]) / view.half,
    ];
  });
  const turn = (2 * Math.PI) / view.half;
  const shapes = [-1, 0, 1]
    .map((k) => smooth(flat.map(([x, y]) => put([x + k * turn, y]))))
    .filter((s) => {
      const b = boxOf(s);
      return b.x1 > 0 && b.x0 < c.canvas.width;
    });
  return { shapes, points };
};

const trace = (c: CanvasRenderingContext2D, shape: readonly P2[]) => {
  shape.forEach(([x, y], i) => {
    if (i) c.lineTo(x, y);
    else c.moveTo(x, y);
  });
};

const penFor = (c: CanvasRenderingContext2D, view: MapView, half: P2): Pen => {
  const { width: w, height: h } = c.canvas;
  return {
    c,
    view,
    put: ([x, y]) => [
      w / 2 + (x * w) / 2 / half[0],
      h / 2 - (y * h) / 2 / half[1],
    ],
    // One unit of a close map is smaller than the steps of the data.
    round: view.km < 260 ? 3 : view.km < 700 ? 2 : view.km < 1300 ? 1 : 0,
  };
};

/** Draws land white on black. `half` is the extent of the raster in plate units. */
export const drawLand = function* (
  c: CanvasRenderingContext2D,
  view: MapView,
  half: P2,
): Steps<void> {
  const { width: w, height: h } = c.canvas;
  const pen = penFor(c, view, half);
  const { projection } = view;
  c.fillStyle = "#000";
  c.fillRect(0, 0, w, h);
  const fill = (ring: readonly LonLat[], color: string) => {
    const { shapes, points } = placed(pen, ring, true);
    const [cl, cp] = projection.center;
    // Land that covers the far side of the earth lies outside its own line on a map of a region.
    const far =
      projection.kind === "region" && inside(ring, [wrap(cl + 180), -cp]);
    c.fillStyle = color;
    c.strokeStyle = color;
    for (const shape of shapes) {
      const b = boxOf(shape);
      if (!far && (b.x1 < 0 || b.x0 > w || b.y1 < 0 || b.y0 > h)) continue;
      c.beginPath();
      trace(c, shape);
      c.closePath();
      if (far) c.rect(-1e5, -1e5, 2e5 + w, 2e5 + h);
      c.fill("evenodd");
    }
    // The two halves of a coast that the data cuts at the date line grow together again.
    c.lineWidth = 2.5;
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length];
      if (!isCut(p, q) || p[1] < -89.9) return;
      const turns = projection.kind === "region" ? [0] : [-1, 0, 1];
      for (const k of turns) {
        const by = (k * 2 * Math.PI) / view.half;
        const [s, e] = [view.project(p), view.project(q)];
        if (Math.abs(s[0] - e[0]) > 1) continue;
        c.beginPath();
        trace(c, [pen.put([s[0] + by, s[1]]), pen.put([e[0] + by, e[1]])]);
        c.stroke();
      }
    });
  };
  // On a map of the whole earth the Antarctic would only be a torn strip along the lower edge.
  for (const ring of earth().land)
    if (projection.kind === "region" || ring[0][1] > -60) {
      fill(ring, "#fff");
      yield;
    }
  for (const ring of earth().lakes) fill(ring, "#000");
  yield;
};

/** Draws the rivers as white hairlines on black. */
export const drawRivers = function* (
  c: CanvasRenderingContext2D,
  view: MapView,
  half: P2,
): Steps<void> {
  const { width: w, height: h } = c.canvas;
  const pen = penFor(c, view, half);
  c.fillStyle = "#000";
  c.fillRect(0, 0, w, h);
  c.strokeStyle = "#fff";
  c.lineWidth = 1.6;
  c.lineJoin = "round";
  for (const line of earth().rivers) {
    yield;
    for (const shape of placed(pen, line, false).shapes) {
      const b = boxOf(shape);
      if (b.x1 < 0 || b.x0 > w || b.y1 < 0 || b.y0 > h) continue;
      // Never across the back of the earth.
      if (Math.hypot(b.x1 - b.x0, b.y1 - b.y0) > 4 * w) continue;
      c.beginPath();
      trace(c, shape);
      c.stroke();
    }
  }
};

/* ---------------------------------------------------------------- distances */

const FAR = 1e10;
/** Distances along one row, after Felzenszwalb and Huttenlocher. */
const sweep = (
  f: Float32Array,
  d: Float32Array,
  v: Int32Array,
  z: Float32Array,
  n: number,
) => {
  let k = 0;
  v[0] = 0;
  z[0] = -FAR;
  z[1] = FAR;
  for (let q = 1; q < n; q++) {
    let s: number;
    do {
      const r = v[k];
      s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2;
    } while (s <= z[k] && --k > -1);
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = FAR;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const r = v[k];
    d[q] = f[r] + (q - r) * (q - r);
  }
};
/** Columns measured together: read one by one, every pixel would come from a new place in memory. */
const BLOCK = 16;
const measure = function* (g: Float32Array, w: number, h: number): Steps<void> {
  const n = Math.max(w, h);
  const f = new Float32Array(h * BLOCK);
  const d = new Float32Array(n);
  const v = new Int32Array(n);
  const z = new Float32Array(n + 1);
  const columns = (x: number, count: number) => {
    for (let y = 0; y < h; y++)
      for (let b = 0; b < count; b++) f[b * h + y] = g[y * w + x + b];
    for (let b = 0; b < count; b++) {
      sweep(f.subarray(b * h, b * h + h), d, v, z, h);
      f.set(h === n ? d : d.subarray(0, h), b * h);
    }
    for (let y = 0; y < h; y++)
      for (let b = 0; b < count; b++) g[y * w + x + b] = f[b * h + y];
  };
  const rows = (from: number, to: number) => {
    for (let y = from; y < to; y++) {
      const row = g.subarray(y * w, y * w + w);
      sweep(row, d, v, z, w);
      for (let x = 0; x < w; x++) row[x] = Math.sqrt(d[x]);
    }
  };
  for (let x = 0; x < w; x += BLOCK) {
    columns(x, Math.min(BLOCK, w - x));
    yield;
  }
  for (let y = 0; y < h; y += BLOCK) {
    rows(y, Math.min(h, y + BLOCK));
    yield;
  }
};
/** Calls `each` for the numbers from 0 to `n`, a slice per step. */
const every = function* (
  n: number,
  each: (from: number, to: number) => void,
): Steps<void> {
  for (let i = 0; i < n; i += SLICE) {
    each(i, Math.min(n, i + SLICE));
    yield;
  }
};
/** Signed distance to the zero line of `e`, which holds how far a pixel is inside, right only within half a pixel. */
const signed = function* (
  e: (i: number) => number,
  w: number,
  h: number,
): Steps<Float32Array> {
  const [out, inn] = [new Float32Array(w * h), new Float32Array(w * h)];
  yield* every(w * h, (from, to) => {
    for (let i = from; i < to; i++) {
      const v = e(i);
      if (v >= 0.498) inn[i] = FAR;
      else if (v <= -0.498) out[i] = FAR;
      else if (v < 0) out[i] = v * v;
      else inn[i] = v * v;
    }
  });
  yield* measure(out, w, h);
  yield* measure(inn, w, h);
  yield* every(w * h, (from, to) => {
    for (let i = from; i < to; i++) inn[i] -= out[i];
  });
  return inn;
};
/** Signed distance to the edge of what is white on a canvas, in pixels and positive inside. */
export const distancesOf = function* (
  c: CanvasRenderingContext2D,
): Steps<Float32Array> {
  const { width: w, height: h } = c.canvas;
  const { data } = c.getImageData(0, 0, w, h);
  yield;
  return yield* signed((i) => data[i * 4] / 255 - 0.5, w, h);
};

/** Fills what is left of closed bays and the smallest lakes. On a milled block they would look like drill holes. */
const plug = function* (
  d: Float32Array,
  w: number,
  h: number,
  most: number,
): Steps<void> {
  const known = new Uint8Array(w * h);
  const pool: number[] = [];
  let open = false;
  const flood = (from: number, to: number) => {
    let k = from;
    for (; k < pool.length && k < to; k++) {
      const i = pool[k];
      const x = i % w;
      if (x === 0 || x === w - 1 || i < w || i >= d.length - w) {
        open = true;
        continue;
      }
      for (const j of [i - 1, i + 1, i - w, i + w])
        if (d[j] < 0.5 && !known[j]) {
          known[j] = 1;
          pool.push(j);
        }
    }
    return k;
  };
  // Half a pixel more than the water itself: a hole that has just closed still counts as an edge.
  const next = (from: number) => {
    let i = from;
    while (i < d.length && (d[i] >= 0.5 || known[i])) i++;
    return i;
  };
  for (let start = next(0); start < d.length; start = next(start + 1)) {
    pool.length = 0;
    pool.push(start);
    known[start] = 1;
    open = false;
    for (let k = 0; k < pool.length; ) {
      k = flood(k, k + SLICE / 4);
      yield;
    }
    if (open || pool.length > most) continue;
    // The rim around it goes as well, or a trace of the hole would stay.
    for (const i of pool)
      for (let y = -2; y <= 2; y++)
        for (let x = -2; x <= 2; x++) {
          const j = i + y * w + x;
          if (j >= 0 && j < d.length && d[j] < 1) d[j] = 1;
        }
  }
};

/** An empty canvas to draw and to read. */
export const sheet = (w: number, h: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c) throw new Error("Route Map: this browser draws no canvas.");
  return c;
};

/** Share of sea in a part of the map, from a small drawing of it. */
export const seaOf = function* (view: MapView, half: P2): Steps<number> {
  const c = sheet(96, Math.max(8, Math.round((96 * half[1]) / half[0])));
  yield* drawLand(c, view, half);
  const { width: w, height: h } = c.canvas;
  const { data } = c.getImageData(0, 0, w, h);
  let land = 0;
  for (let i = 0; i < w * h; i++) land += data[i * 4] / 255;
  return 1 - land / w / h;
};

export type Ground = {
  /** Size of the raster and its extent in plate units. Rows run from north to south. */
  w: number;
  h: number;
  half: P2;
  /** Two numbers per pixel in plate units: distance to the coast, positive on land, and distance to the next river. */
  data: Float32Array;
  coast: (x: number, y: number) => number;
};

/**
 * Measures the map. `cutter` is the radius of the tool the coast is cut with, in plate units: bays narrower
 * than the tool close, and capes thinner than `nib` break off.
 */
export const groundOf = function* (
  view: MapView,
  half: P2,
  w: number,
  cutter: number,
  nib: number,
): Steps<Ground> {
  const h = Math.round((w * half[1]) / half[0]);
  const c = sheet(w, h);
  const unit = (2 * half[0]) / w;
  yield* drawLand(c, view, half);
  let d = yield* distancesOf(c);
  const n = d.length;
  for (const by of [-nib / unit, cutter / unit]) {
    const from = d;
    yield* every(n, (a, b) => {
      for (let i = a; i < b; i++) from[i] += by;
    });
    if (by > 0) yield* plug(from, w, h, (cutter * 3.2) ** 2 / unit / unit);
    const cut = yield* signed((i) => from[i], w, h);
    yield* every(n, (a, b) => {
      for (let i = a; i < b; i++) cut[i] -= by;
    });
    d = cut;
  }
  yield* drawRivers(c, view, half);
  const { data: ink } = c.getImageData(0, 0, w, h);
  yield;
  const river = new Float32Array(n);
  yield* every(n, (from, to) => {
    for (let i = from; i < to; i++) {
      const a = ink[i * 4] / 255;
      river[i] = a > 0.02 ? (1 - Math.min(1, a)) ** 2 : FAR;
    }
  });
  yield* measure(river, w, h);
  const data = new Float32Array(2 * n);
  const coast = d;
  yield* every(n, (from, to) => {
    for (let i = from; i < to; i++) {
      data[i * 2] = coast[i] * unit;
      data[i * 2 + 1] = Math.min(9, river[i] * unit);
    }
  });
  return {
    w,
    h,
    half,
    data,
    coast: (x, y) => {
      const i = clamp(Math.floor(((x / half[0] + 1) / 2) * w), 0, w - 1);
      const j = clamp(Math.floor(((1 - y / half[1]) / 2) * h), 0, h - 1);
      return data[(j * w + i) * 2];
    },
  };
};
