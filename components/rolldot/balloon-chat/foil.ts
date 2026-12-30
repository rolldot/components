import type { Work } from "./work";

/**
 * A balloon out of two sheets of foil, welded along the outline of a speech bubble and blown up through its tail.
 * Foil bends but hardly stretches: as the air pushes the sheets apart the seam is drawn in and creases on its own.
 * Only the front sheet is computed, the back one mirrors it. The net is the same at every filling, so a picture
 * in between two of them is a mix of the two. Lengths in units: 1 unit is about the height of a line of type.
 */
export type Outline = {
  w: number;
  h: number;
  /** Radius of the corners. */
  r: number;
  /** The side the tail points to. */
  tail: -1 | 1;
  /** How far the tail reaches past the lower corner, sideways and down. */
  tip: readonly [number, number];
  /** Half the width of the mouth piece. */
  neck: number;
  /** How far the long sides are cut outwards. Only a curved seam draws creases. */
  bow: number;
};

/** How far a point is from the outline, less than 0 inside. */
export const distance = (o: Outline, x: number, y: number) => {
  const bu = Math.min(1, Math.abs((2 * x) / o.w));
  const bv = Math.min(1, Math.abs((2 * y) / o.h));
  const qx = Math.abs(x) - (o.bow / 2) * (1 - bv * bv) - (o.w / 2 - o.r);
  const qy = Math.abs(y) - o.bow * (1 - bu * bu) - (o.h / 2 - o.r);
  const [ax, ay] = [Math.max(qx, 0), Math.max(qy, 0)];
  const box =
    Math.sqrt(ax * ax + ay * ay) + Math.min(Math.max(qx, qy), 0) - o.r;
  // The tail starts well inside the body, narrows towards the mouth piece and bends a little, like a comma.
  const bx = o.tail * (o.w / 2 - o.r * 0.95);
  const by = -o.h / 2 + o.r * 0.9;
  const dx = o.tail * (o.w / 2 + o.tip[0]) - bx;
  const dy = -o.h / 2 - o.tip[1] - by;
  const t = Math.min(
    1,
    Math.max(0, ((x - bx) * dx + (y - by) * dy) / (dx * dx + dy * dy)),
  );
  const bend = Math.sin(t * Math.PI) * 0.035;
  const cx = x - (bx + dx * t - dy * bend);
  const cy = y - (by + dy * t + dx * bend);
  const cone =
    Math.sqrt(cx * cx + cy * cy) -
    (o.r * 0.62 * (1 - t) ** 1.15 + o.neck * t ** 0.6);
  const m = Math.max(0.16 - Math.abs(box - cone), 0) / 0.16;
  return Math.min(box, cone) - m * m * 0.04;
};

export type Foil = {
  /** Points of the net, and those of the welded rim behind them. */
  count: number;
  rim: number;
  /** The place of every point on the flat foil. */
  uv: Float32Array;
  /** Per filling: x, y, z and the slope of every point. */
  states: { p: Float32Array; n: Float32Array; air: number }[];
  /** The rim comes first. */
  tri: Uint32Array;
  /** The same with fewer triangles, enough for a shadow. */
  rough: Uint32Array;
};

export type Blow = {
  /** Points of the net the foil is computed with. */
  points: number;
  /** How full it is in every state to keep, the limp one first. 1 is taut. */
  airs: readonly number[];
  seed: number;
  /** Width of the welded rim. */
  rim: number;
};

type Net = {
  uv: Float32Array;
  tri: Uint32Array;
  seam: Uint8Array;
  /** Edges with the points across: a, b, c, d or -1. */
  edges: Int32Array;
};

const slope = (o: Outline, x: number, y: number) => {
  const e = 0.004;
  const gx = distance(o, x + e, y) - distance(o, x - e, y);
  const gy = distance(o, x, y + e) - distance(o, x, y - e);
  const l = Math.sqrt(gx * gx + gy * gy) || 1;
  return [gx / l, gy / l] as const;
};

/** Every edge once: its two ends and the one or two points across. */
const edgesOf = (tri: ArrayLike<number>, n: number) => {
  const known = new Map<number, number>();
  const out: number[] = [];
  for (let f = 0; f < tri.length; f += 3)
    for (let k = 0; k < 3; k++) {
      const a = tri[f + k] ?? 0;
      const b = tri[f + ((k + 1) % 3)] ?? 0;
      const c = tri[f + ((k + 2) % 3)] ?? 0;
      const key = a < b ? a * n + b : b * n + a;
      const e = known.get(key);
      if (e === undefined) {
        known.set(key, out.length);
        out.push(Math.min(a, b), Math.max(a, b), c, -1);
      } else out[e + 3] = c;
    }
  return { edges: Int32Array.from(out), known };
};

/** A net of equal triangles, cut along the outline. */
const netOf = (o: Outline, s: number): Net => {
  const [x0, x1] = [
    -o.w / 2 - o.tip[0] - 0.4 - o.bow / 2,
    o.w / 2 + o.tip[0] + 0.4 + o.bow / 2,
  ];
  const [y0, y1] = [-o.h / 2 - o.tip[1] - 0.4, o.h / 2 + o.bow + 0.2];
  const row = (s * Math.sqrt(3)) / 2;
  const cols = Math.ceil((x1 - x0) / s) + 2;
  const rows = Math.ceil((y1 - y0) / row) + 2;
  const id = new Int32Array(cols * rows).fill(-1);
  const inside = new Uint8Array(cols * rows);
  const xOf = (i: number, j: number) => x0 + (i + (j % 2) * 0.5) * s;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++)
      inside[j * cols + i] =
        distance(o, xOf(i, j), y0 + j * row) < 0.38 * s ? 1 : 0;
  const pts: number[] = [];
  const faces: number[] = [];
  const take = (k: number) => {
    let at = id[k] ?? -1;
    if (at < 0) {
      at = pts.length / 2;
      id[k] = at;
      const j = Math.floor(k / cols);
      pts.push(xOf(k - j * cols, j), y0 + j * row);
    }
    return at;
  };
  for (let j = 0; j + 1 < rows; j++)
    for (let i = 0; i + 1 < cols; i++) {
      const [a, b] = [j * cols + i, j * cols + i + 1];
      const [c, d] = [a + cols, b + cols];
      for (const [p, q, r] of j % 2
        ? [
            [a, b, d],
            [a, d, c],
          ]
        : [
            [a, b, c],
            [b, d, c],
          ])
        if (inside[p ?? 0] && inside[q ?? 0] && inside[r ?? 0])
          faces.push(take(p ?? 0), take(q ?? 0), take(r ?? 0));
    }
  const n = pts.length / 2;
  const uv = Float32Array.from(pts);
  const { edges } = edgesOf(faces, n);
  const seam = new Uint8Array(n);
  for (let e = 0; e < edges.length; e += 4)
    if ((edges[e + 3] ?? 0) < 0) {
      seam[edges[e] ?? 0] = 1;
      seam[edges[e + 1] ?? 0] = 1;
    }
  for (let i = 0; i < n; i++) if (seam[i]) onto(o, uv, i);
  return { uv, tri: Uint32Array.from(faces), seam, edges };
};

/** Moves a point onto the outline. */
const onto = (o: Outline, uv: Float32Array, i: number) => {
  for (let k = 0; k < 3; k++) {
    const x = uv[i * 2] ?? 0;
    const y = uv[i * 2 + 1] ?? 0;
    const [gx, gy] = slope(o, x, y);
    const v = distance(o, x, y);
    uv[i * 2] = x - gx * v;
    uv[i * 2 + 1] = y - gy * v;
  }
};

const areaOf = (o: Outline) => (o.w + o.bow) * (o.h + o.bow * 1.3) * 0.95;

/** Adds up the slopes of the triangles around every point. */
const slopes = (p: Float32Array, tri: Uint32Array, out: Float32Array) => {
  out.fill(0);
  for (let f = 0; f < tri.length; f += 3) {
    const a = (tri[f] ?? 0) * 3;
    const b = (tri[f + 1] ?? 0) * 3;
    const c = (tri[f + 2] ?? 0) * 3;
    const [px, py, pz] = [p[a] ?? 0, p[a + 1] ?? 0, p[a + 2] ?? 0];
    const ux = (p[b] ?? 0) - px;
    const uy = (p[b + 1] ?? 0) - py;
    const uz = (p[b + 2] ?? 0) - pz;
    const vx = (p[c] ?? 0) - px;
    const vy = (p[c + 1] ?? 0) - py;
    const vz = (p[c + 2] ?? 0) - pz;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    out[a] = (out[a] ?? 0) + nx;
    out[a + 1] = (out[a + 1] ?? 0) + ny;
    out[a + 2] = (out[a + 2] ?? 0) + nz;
    out[b] = (out[b] ?? 0) + nx;
    out[b + 1] = (out[b + 1] ?? 0) + ny;
    out[b + 2] = (out[b + 2] ?? 0) + nz;
    out[c] = (out[c] ?? 0) + nx;
    out[c + 1] = (out[c + 1] ?? 0) + ny;
    out[c + 2] = (out[c + 2] ?? 0) + nz;
  }
};

const unit = (n: Float32Array) => {
  for (let i = 0; i < n.length; i += 3) {
    const [x, y, z] = [n[i] ?? 0, n[i + 1] ?? 0, n[i + 2] ?? 0];
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    n[i] = x / l;
    n[i + 1] = y / l;
    n[i + 2] = z / l;
  }
};

const ROUNDS = { full: 170, step: 46 } as const;
const PASSES = 6;
/** How much smaller than flat the outline of a limp balloon stays. */
const SLACK = 0.965;

/** Blows the net up until it is taut, then lets the air out again and keeps the states asked for. */
function* simulate(
  net: Net,
  s: number,
  blow: Blow,
): Work<{ p: Float32Array; air: number }[]> {
  const { uv, tri, seam, edges } = net;
  const n = uv.length / 2;
  const hash = (i: number, k: number) => {
    const v =
      Math.sin(i * 12.9898 + k * 78.233 + blow.seed * 37.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    p[i * 3] = uv[i * 2] ?? 0;
    p[i * 3 + 1] = uv[i * 2 + 1] ?? 0;
    p[i * 3 + 2] = seam[i] ? 0 : (0.27 + 0.4 * hash(i, 1)) * s;
  }
  const old = p.slice();
  const links: [number, number, number][] = [];
  for (let e = 0; e < edges.length; e += 4) {
    links.push([edges[e] ?? 0, edges[e + 1] ?? 0, 0]);
    const d = edges[e + 3] ?? -1;
    if (d >= 0) links.push([edges[e + 2] ?? 0, d, 1]);
  }
  // The same order every time, but not row by row: else the foil leans to one side.
  for (let i = links.length - 1; i > 0; i--) {
    const j = Math.floor(hash(i, 5) * (i + 1));
    const [x, y] = [links[i], links[j]];
    if (x && y) [links[i], links[j]] = [y, x];
  }
  const m = links.length;
  const ends = new Int32Array(m * 2);
  const long = new Float32Array(m);
  const across = new Uint8Array(m);
  links.forEach(([a, b, kind], i) => {
    ends[i * 2] = a * 3;
    ends[i * 2 + 1] = b * 3;
    across[i] = kind;
    long[i] = Math.hypot(
      (uv[a * 2] ?? 0) - (uv[b * 2] ?? 0),
      (uv[a * 2 + 1] ?? 0) - (uv[b * 2 + 1] ?? 0),
    );
  });
  const nor = new Float32Array(n * 3);
  const most = s * 0.3;
  const round = (push: number, calm: number, stiff: number, home = 0) => {
    slopes(p, tri, nor);
    // Foil without air springs back towards flat, but never quite: what is left over are the creases.
    if (home > 0)
      for (let i = 0; i < n; i++)
        if (seam[i])
          for (const k of [0, 1]) {
            const d = (uv[i * 2 + k] ?? 0) * SLACK - (p[i * 3 + k] ?? 0);
            p[i * 3 + k] = (p[i * 3 + k] ?? 0) + d * home;
          }
    for (let i = 0; i < n; i++)
      for (let q = i * 3; q < i * 3 + 3; q++) {
        const now = p[q] ?? 0;
        const v =
          (now - (old[q] ?? 0)) * calm +
          (seam[i] && q % 3 === 2 ? 0 : (nor[q] ?? 0) * push);
        old[q] = now;
        p[q] = now + (v > most ? most : v < -most ? -most : v);
      }
    for (let it = 0; it < PASSES; it++) {
      for (let i = 0; i < m; i++) {
        const a = ends[i * 2] ?? 0;
        const b = ends[i * 2 + 1] ?? 0;
        const dx = (p[b] ?? 0) - (p[a] ?? 0);
        const dy = (p[b + 1] ?? 0) - (p[a + 1] ?? 0);
        const dz = (p[b + 2] ?? 0) - (p[a + 2] ?? 0);
        const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const off = l - (long[i] ?? 0);
        // Between neighbours the length holds. Across an edge it only resists being folded.
        const g = across[i] ? (off < 0 ? stiff : 0) : 1;
        if (g === 0) continue;
        const c = (0.5 * g * off) / l;
        p[a] = (p[a] ?? 0) + dx * c;
        p[a + 1] = (p[a + 1] ?? 0) + dy * c;
        p[a + 2] = (p[a + 2] ?? 0) + dz * c;
        p[b] = (p[b] ?? 0) - dx * c;
        p[b + 1] = (p[b + 1] ?? 0) - dy * c;
        p[b + 2] = (p[b + 2] ?? 0) - dz * c;
      }
      for (let i = 0; i < n; i++) {
        const q = i * 3 + 2;
        if (seam[i]) p[q] = 0;
        else if ((p[q] ?? 0) < 0.004) p[q] = 0.004;
      }
    }
  };
  const mean = () => {
    let z = 0;
    for (let q = 2; q < p.length; q += 3) z += p[q] ?? 0;
    return z / n;
  };
  const pressure = 0.006 / s;
  for (let r = 0; r < ROUNDS.full; r++) {
    const late = r > ROUNDS.full * 0.75;
    round(
      pressure * Math.min(1, r / (ROUNDS.full * 0.3)) * (late ? 0.35 : 1),
      late ? 0.6 : 0.85,
      0.6,
    );
    yield;
  }
  const taut = mean();
  const kept = [{ p: p.slice(), air: 1 }];
  for (const air of [...blow.airs].reverse()) {
    if (air >= 1) continue;
    const from = kept[kept.length - 1]?.air ?? 1;
    for (let r = 0; r < ROUNDS.step; r++) {
      // A valve that lets out as much as it takes to be there at the end.
      const want =
        taut * (from + (air - from) * Math.min(1, r / (ROUNDS.step * 0.7)));
      const valve = (want - mean()) / (0.1 * taut);
      round(
        pressure * Math.max(-0.8, Math.min(0.8, valve)),
        0.7,
        0.35,
        0.09 * (1 - air) ** 1.5,
      );
      yield;
    }
    kept.push({ p: p.slice(), air });
  }
  return kept.reverse();
}

/** Splits every triangle in four and rounds the result: the net is too coarse to be looked at closely. */
const finer = (o: Outline, net: Net) => {
  const n = net.uv.length / 2;
  const { edges, known } = edgesOf(net.tri, n);
  const e = edges.length / 4;
  const uv = new Float32Array((n + e) * 2);
  uv.set(net.uv);
  const seam = new Uint8Array(n + e);
  seam.set(net.seam);
  for (let k = 0; k < e; k++) {
    const [a, b] = [edges[k * 4] ?? 0, edges[k * 4 + 1] ?? 0];
    for (const c of [0, 1])
      uv[(n + k) * 2 + c] = ((uv[a * 2 + c] ?? 0) + (uv[b * 2 + c] ?? 0)) / 2;
    if ((edges[k * 4 + 3] ?? 0) < 0) {
      seam[n + k] = 1;
      onto(o, uv, n + k);
    }
  }
  const tri = new Uint32Array(net.tri.length * 4);
  const mid = (a: number, b: number) =>
    n + (known.get(a < b ? a * n + b : b * n + a) ?? 0) / 4;
  for (let f = 0; f < net.tri.length; f += 3) {
    const [a, b, c] = [
      net.tri[f] ?? 0,
      net.tri[f + 1] ?? 0,
      net.tri[f + 2] ?? 0,
    ];
    const [x, y, z] = [mid(a, b), mid(b, c), mid(c, a)];
    tri.set([a, x, z, b, y, x, c, z, y, x, y, z], f * 4);
  }
  // How many neighbours a point has, for the rounding.
  const around = new Uint8Array(n);
  for (let k = 0; k < edges.length; k += 4)
    if ((edges[k + 3] ?? 0) >= 0) {
      around[edges[k] ?? 0] = (around[edges[k] ?? 0] ?? 0) + 1;
      around[edges[k + 1] ?? 0] = (around[edges[k + 1] ?? 0] ?? 0) + 1;
    }
  const round = (p: Float32Array) => {
    const out = new Float32Array((n + e) * 3);
    const sums = new Float32Array(n * 3);
    for (let k = 0; k < e; k++) {
      const [a, b, c, d] = [
        edges[k * 4] ?? 0,
        edges[k * 4 + 1] ?? 0,
        edges[k * 4 + 2] ?? 0,
        edges[k * 4 + 3] ?? 0,
      ];
      for (let i = 0; i < 3; i++) {
        const [pa, pb] = [p[a * 3 + i] ?? 0, p[b * 3 + i] ?? 0];
        out[(n + k) * 3 + i] =
          d < 0
            ? (pa + pb) / 2
            : ((pa + pb) * 3 + (p[c * 3 + i] ?? 0) + (p[d * 3 + i] ?? 0)) / 8;
        // On the seam only the seam counts, inside every neighbour does.
        if (d < 0 || !net.seam[a])
          sums[a * 3 + i] = (sums[a * 3 + i] ?? 0) + pb;
        if (d < 0 || !net.seam[b])
          sums[b * 3 + i] = (sums[b * 3 + i] ?? 0) + pa;
      }
    }
    for (let i = 0; i < n * 3; i++) {
      const v = Math.floor(i / 3);
      const count = around[v] ?? 6;
      const weight = net.seam[v] ? 0.125 : 0.375 / count;
      const keep = net.seam[v] ? 0.75 : 0.625;
      out[i] = (p[i] ?? 0) * keep + (sums[i] ?? 0) * weight;
    }
    return out;
  };
  return { uv, tri, seam, round };
};

/** The points of the seam in their order around the balloon. */
const loopOf = (tri: Uint32Array, n: number) => {
  const { edges } = edgesOf(tri, n);
  const next = new Map<number, number[]>();
  for (let e = 0; e < edges.length; e += 4)
    if ((edges[e + 3] ?? 0) < 0)
      for (const [a, b] of [
        [edges[e] ?? 0, edges[e + 1] ?? 0],
        [edges[e + 1] ?? 0, edges[e] ?? 0],
      ] as const)
        next.set(a, [...(next.get(a) ?? []), b]);
  const [first = 0] = next.keys();
  const loop = [first];
  let [last, now] = [-1, first];
  for (let k = 0; k < next.size; k++) {
    const to = next.get(now)?.find((q) => q !== last) ?? first;
    if (to === first) break;
    loop.push(to);
    [last, now] = [now, to];
  }
  return loop;
};

/** The balloon at every filling asked for, ready to be drawn. */
export function* foilOf(o: Outline, blow: Blow): Work<Foil> {
  const s = Math.sqrt(areaOf(o) / 0.866 / blow.points);
  const net = netOf(o, s);
  yield;
  const states = yield* simulate(net, s, blow);
  const fine = finer(o, net);
  yield;
  const n = fine.uv.length / 2;
  const loop = loopOf(fine.tri, n);
  const c = loop.length;
  const uv = new Float32Array((n + c * 2) * 2);
  uv.set(fine.uv);
  const out = loop.map((q) => slope(o, uv[q * 2] ?? 0, uv[q * 2 + 1] ?? 0));
  const ring: number[] = [];
  loop.forEach((q, i) => {
    const [gx, gy] = out[i] ?? [0, 0];
    for (const k of [0, 1]) {
      uv[(n + i * 2 + k) * 2] = (uv[q * 2] ?? 0) + gx * blow.rim * k;
      uv[(n + i * 2 + k) * 2 + 1] = (uv[q * 2 + 1] ?? 0) + gy * blow.rim * k;
    }
    const [a, b] = [n + i * 2, n + ((i + 1) % c) * 2];
    ring.push(a, b, a + 1, b, b + 1, a + 1);
  });
  const tri = new Uint32Array(ring.length + fine.tri.length);
  tri.set(ring);
  tri.set(fine.tri, ring.length);
  const rough = new Uint32Array(ring.length + net.tri.length);
  rough.set(ring);
  rough.set(net.tri, ring.length);
  const drawn: Foil["states"] = [];
  for (const { p: coarse, air } of states) {
    const body = fine.round(coarse);
    const slant = new Float32Array(n * 3);
    slopes(body, fine.tri, slant);
    unit(slant);
    const p = new Float32Array((n + c * 2) * 3);
    const nor = new Float32Array((n + c * 2) * 3);
    p.set(body);
    nor.set(slant);
    // The rim is a flat ribbon outside the seam. It wavers where the seam is drawn in.
    loop.forEach((q, i) => {
      let [tx, ty] = [0, 0];
      for (let k = 1; k <= 5; k++) {
        const [a, b] = [loop[(i + k) % c] ?? 0, loop[(i - k + c) % c] ?? 0];
        tx += (p[a * 3] ?? 0) - (p[b * 3] ?? 0);
        ty += (p[a * 3 + 1] ?? 0) - (p[b * 3 + 1] ?? 0);
      }
      const l = Math.hypot(tx, ty) || 1;
      const [gx, gy] = out[i] ?? [0, 0];
      const flip = ty * gx - tx * gy < 0 ? -1 : 1;
      const [nx, ny] = [(flip * ty) / l, (-flip * tx) / l];
      const along = i / c;
      const waves = c * 0.06;
      const wave =
        Math.sin(along * Math.PI * 2 * Math.round(waves) + blow.seed) * 0.4 +
        Math.sin(along * Math.PI * 2 * Math.round(waves * 1.7)) * 0.3;
      const [lx, ly] = [
        -nx * 0.25 - wave * ny * 0.5,
        -ny * 0.25 + wave * nx * 0.5,
      ];
      const ll = Math.hypot(lx, ly, 1);
      for (const k of [0, 1]) {
        const at = (n + i * 2 + k) * 3;
        p[at] = (p[q * 3] ?? 0) + nx * blow.rim * k;
        p[at + 1] = (p[q * 3 + 1] ?? 0) + ny * blow.rim * k;
        p[at + 2] = wave * 0.014 * k;
        nor[at] = lx / ll;
        nor[at + 1] = ly / ll;
        nor[at + 2] = 1 / ll;
      }
    });
    drawn.push({ p, n: nor, air });
    yield;
  }
  return { count: n, rim: c * 2, uv, tri, rough, states: drawn };
}
