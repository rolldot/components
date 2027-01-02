import { cross, norm, sub, type V3 } from "./math";
import { pile } from "./noise";

export type Mesh = {
  /** Position, normal and place on the surface of every corner. */
  data: Float32Array;
  index: Uint32Array;
};
export type P = readonly [number, number];
const TURN = Math.PI * 2;

/** A surface from a grid of points. Its normals come from the points beside each one. */
export const grid = (
  nu: number,
  nv: number,
  at: (u: number, v: number) => V3,
  uv: (u: number, v: number) => P = (u, v) => [u, v],
  round = false,
): Mesh => {
  const points: V3[] = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) points.push(at(i / nu, j / nv));
  const get = (i: number, j: number) => {
    const k = round ? (i + nu) % nu : Math.min(nu, Math.max(0, i));
    return points[Math.min(nv, Math.max(0, j)) * (nu + 1) + k] as V3;
  };
  const data = new Float32Array(points.length * 8);
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const k = j * (nu + 1) + i;
      const n = norm(
        cross(
          sub(get(i + 1, j), get(i - 1, j)),
          sub(get(i, j + 1), get(i, j - 1)),
        ),
      );
      data.set([...(points[k] as V3), ...n, ...uv(i / nu, j / nv)], k * 8);
    }
  const index = new Uint32Array(nu * nv * 6);
  let o = 0;
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      index.set([a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1], o);
      o += 6;
    }
  return { data, index };
};

export const sheet = (w: number, h: number): Mesh =>
  grid(1, 1, (u, v) => [(u - 0.5) * w, (v - 0.5) * h, 0]);

/** Turned round the y axis. The profile runs from the bottom to the top, seen on the right side: [radius, height]. */
export const lathe = (profile: readonly P[], n = 64): Mesh => {
  const v: number[] = [];
  const index: number[] = [];
  const face = profile.slice(1).map((b, k): P => {
    const a = profile[k] as P;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dy) || 1;
    return [dy / l, -dx / l];
  });
  // Smooth where the profile bends softly, split where it has an edge.
  const join = (a: P, b: P | undefined): P => {
    if (!b || a[0] * b[0] + a[1] * b[1] < 0.8) return a;
    const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
    return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
  };
  face.forEach((own, k) => {
    const from = v.length / 8;
    for (const [p, m] of [
      [profile[k] as P, join(own, face[k - 1])],
      [profile[k + 1] as P, join(own, face[k + 1])],
    ] as const)
      for (let i = 0; i <= n; i++) {
        const w = (i / n) * TURN;
        const [c, s] = [Math.cos(w), Math.sin(w)];
        v.push(p[0] * c, p[1], -p[0] * s, m[0] * c, m[1], -m[0] * s);
        v.push(i / n, p[1]);
      }
    for (let i = 0; i < n; i++) {
      const [a, b] = [from + i, from + n + 1 + i];
      index.push(a, a + 1, b + 1, a, b + 1, b);
    }
  });
  return { data: new Float32Array(v), index: new Uint32Array(index) };
};

/** Round wire along a line in space, closed at both ends. */
export const wire = (path: readonly V3[], r: number, n = 16): Mesh => {
  const v: number[] = [];
  const index: number[] = [];
  let side: V3 = [0, 0, 1];
  let far = 0;
  path.forEach((p, k) => {
    const a = path[Math.max(0, k - 1)] as V3;
    const b = path[Math.min(path.length - 1, k + 1)] as V3;
    const t = norm(sub(b, a));
    let u = cross(t, side);
    if (Math.hypot(...u) < 1e-3) u = cross(t, [0, 1, 0]);
    u = norm(u);
    side = norm(cross(u, t));
    if (k) far += Math.hypot(...sub(p, path[k - 1] as V3));
    for (let i = 0; i <= n; i++) {
      const w = (i / n) * TURN;
      const [c, s] = [Math.cos(w), Math.sin(w)];
      const m = [0, 1, 2].map(
        (q) => (u[q] ?? 0) * c + (side[q] ?? 0) * s,
      ) as unknown as V3;
      v.push(p[0] + m[0] * r, p[1] + m[1] * r, p[2] + m[2] * r, ...m);
      v.push(i / n, far);
    }
  });
  for (let k = 0; k + 1 < path.length; k++)
    for (let i = 0; i < n; i++) {
      const a = k * (n + 1) + i;
      const b = a + n + 1;
      index.push(a, a + 1, b + 1, a, b + 1, b);
    }
  for (const k of [0, path.length - 1]) {
    const c = path[k] as V3;
    const m = norm(sub(c, path[k ? k - 1 : 1] as V3));
    const mid = v.length / 8;
    v.push(...c, ...m, 0, 0);
    for (let i = 0; i <= n; i++) {
      const o = (k * (n + 1) + i) * 8;
      v.push(v[o] ?? 0, v[o + 1] ?? 0, v[o + 2] ?? 0, ...m, 0, 0);
    }
    for (let i = 0; i < n; i++) index.push(mid, mid + 1 + i, mid + 2 + i);
  }
  return { data: new Float32Array(v), index: new Uint32Array(index) };
};

export const merge = (...all: readonly Mesh[]): Mesh => {
  const size = (pick: (m: Mesh) => number) =>
    all.reduce((sum, m) => sum + pick(m), 0);
  const data = new Float32Array(size((m) => m.data.length));
  const index = new Uint32Array(size((m) => m.index.length));
  let [d, i] = [0, 0];
  for (const m of all) {
    data.set(m.data, d);
    index.set(
      m.index.map((k) => k + d / 8),
      i,
    );
    d += m.data.length;
    i += m.index.length;
  }
  return { data, index };
};

/** The same body somewhere else. */
export const placed = ({ data, index }: Mesh, at: Float32Array): Mesh => {
  const out = new Float32Array(data);
  const m = (k: number) => at[k] ?? 0;
  for (let k = 0; k < out.length; k += 8)
    for (const [o, w] of [
      [0, 1],
      [3, 0],
    ] as const) {
      const [x = 0, y = 0, z = 0] = data.subarray(k + o, k + o + 3);
      for (let q = 0; q < 3; q++)
        out[k + o + q] = m(q) * x + m(4 + q) * y + m(8 + q) * z + m(12 + q) * w;
    }
  return { data: out, index };
};

/** How far the pile stands out at most. */
export const PILE = 0.036;
/** The cover of the roller, its axis along y: a pile of short threads, wet through and clotted into tufts. */
export const cover = (r: number, half: number, nu: number, nv: number): Mesh =>
  grid(
    nu,
    nv,
    (u, v) => {
      const a = u * TURN;
      const y = (v * 2 - 1) * half;
      const round = Math.min(1, (half - Math.abs(y)) / 0.13);
      const edge = 0.13 * (1 - Math.sqrt(1 - (1 - round) ** 2));
      const q = r - PILE + PILE * pile(u, y, r) - edge;
      return [q * Math.sin(a), y, q * Math.cos(a)];
    },
    (u, v) => [u, (v * 2 - 1) * half],
    true,
  );
