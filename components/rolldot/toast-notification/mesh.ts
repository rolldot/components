import { cross, norm, sub, type V3 } from "./math";

/** Bodies with real thickness. Every edge is broken by a small chamfer: that is what catches the lamp. */
export type Mesh = {
  /** Position, normal and part of every corner. Part: 0 front, 1 back, 2 rim, 3 a plain surface. */
  data: Float32Array;
  index: Uint32Array;
};
export type P = readonly [number, number];
type N3 = readonly [number, number, number];

class Maker {
  private v: number[] = [];
  private i: number[] = [];
  point(p: N3, n: N3, part: number, uv: P = [p[0], p[1]]) {
    this.v.push(...p, ...n, part, ...uv);
    return this.v.length / 9 - 1;
  }
  tri(a: number, b: number, c: number) {
    this.i.push(a, b, c);
  }
  /** Four corners in a row around a face, each with its own normal. */
  quad(corners: readonly (readonly [N3, N3, P?])[], part: number) {
    const [a = 0, b = 0, c = 0, d = 0] = corners.map(([p, n, uv]) =>
      this.point(p, n, part, uv),
    );
    this.tri(a, b, c);
    this.tri(a, c, d);
  }
  done(): Mesh {
    return { data: new Float32Array(this.v), index: new Uint32Array(this.i) };
  }
}

const TURN = Math.PI * 2;
const arc = (
  cx: number,
  cy: number,
  r: number,
  from: number,
  to: number,
  n: number,
): P[] =>
  Array.from({ length: n + 1 }, (_, k) => {
    const a = from + ((to - from) * k) / n;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
  });

/** Counter-clockwise outline of a rounded rectangle. */
export const rounded = (
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r: number,
  n = 6,
): P[] => {
  const q = TURN / 4;
  return [
    ...arc(x0 + r, y0 + r, r, 2 * q, 3 * q, n),
    ...arc(x1 - r, y0 + r, r, 3 * q, 4 * q, n),
    ...arc(x1 - r, y1 - r, r, 0, q, n),
    ...arc(x0 + r, y1 - r, r, q, 2 * q, n),
  ];
};

export const circle = (r: number, n = 96): P[] =>
  arc(0, 0, r, 0, TURN, n).slice(0, n);

type Side = { n1: P; n2: P; m: P; k: number };
/** For every corner: the normals of its two sides, the one between them, and how much further a parallel outline lies there. */
const sides = (o: readonly P[]): Side[] =>
  o.map((p, k) => {
    const a = o[(k + o.length - 1) % o.length] ?? p;
    const b = o[(k + 1) % o.length] ?? p;
    const n = (from: P, to: P): P => {
      const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
      const l = Math.hypot(dx, dy) || 1;
      return [dy / l, -dx / l];
    };
    const [n1, n2] = [n(a, p), n(p, b)];
    const s: P = [n1[0] + n2[0], n1[1] + n2[1]];
    const l = Math.hypot(...s) || 1;
    const m: P = [s[0] / l, s[1] / l];
    return { n1, n2, m, k: 1 / Math.max(0.35, m[0] * n1[0] + m[1] * n1[1]) };
  });

const HALF = Math.SQRT1_2;

/** The rim along an outline: chamfer, wall, chamfer. `out` is 1 for an outer edge and -1 for the wall of a hole. */
const rim = (
  g: Maker,
  outline: readonly P[],
  t: number,
  b: number,
  out: 1 | -1,
) => {
  const ns = sides(outline);
  const z = t / 2;
  const back = (k: number): P => {
    const [p, n] = [outline[k] as P, ns[k] as Side];
    return [p[0] - n.m[0] * n.k * b * out, p[1] - n.m[1] * n.k * b * out];
  };
  outline.forEach((p, k) => {
    const j = (k + 1) % outline.length;
    const q = outline[j] as P;
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-7) return;
    const [np, nq] = [ns[k] as Side, ns[j] as Side];
    // Smooth along a round corner, sharp at a square one.
    const soft = (n: Side) => n.n1[0] * n.n2[0] + n.n1[1] * n.n2[1] > 0.8;
    const a = soft(np) ? np.m : np.n2;
    const c = soft(nq) ? nq.m : nq.n1;
    const [pi, qi] = [back(k), back(j)];
    const strip = (
      p0: P,
      q0: P,
      z0: number,
      p1: P,
      q1: P,
      z1: number,
      slope: number,
    ) => {
      const s = slope ? HALF : 1;
      const na: N3 = [a[0] * s * out, a[1] * s * out, slope * HALF];
      const nc: N3 = [c[0] * s * out, c[1] * s * out, slope * HALF];
      g.quad(
        [
          [[p0[0], p0[1], z0], na],
          [[q0[0], q0[1], z0], nc],
          [[q1[0], q1[1], z1], nc],
          [[p1[0], p1[1], z1], na],
        ],
        2,
      );
    };
    strip(p, q, z - b, pi, qi, z, 1);
    strip(p, q, b - z, p, q, z - b, 0);
    strip(pi, qi, -z, p, q, b - z, -1);
  });
  return outline.map((_, k) => back(k));
};

/** A plate cut along an outline, `t` thick around z = 0, its edges broken by `b`. */
export const plate = (
  outline: readonly P[],
  t: number,
  b: number,
  centre: P = [0, 0],
): Mesh => {
  const g = new Maker();
  const inner = rim(g, outline, t, b, 1);
  for (const [side, part] of [
    [1, 0],
    [-1, 1],
  ] as const) {
    const n: N3 = [0, 0, side];
    const c = g.point([centre[0], centre[1], (side * t) / 2], n, part);
    const ring = inner.map((p) =>
      g.point([p[0], p[1], (side * t) / 2], n, part),
    );
    ring.forEach((a, k) => {
      g.tri(c, a, ring[(k + 1) % ring.length] ?? a);
    });
  }
  return g.done();
};

export const box = (w: number, h: number, d: number, b: number): Mesh =>
  plate(rounded(-w / 2, -h / 2, w / 2, h / 2, b, 2), d, b);

export const sheet = (w: number, h: number, part = 3): Mesh => {
  const g = new Maker();
  const n: N3 = [0, 0, 1];
  g.quad(
    (
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const
    ).map(([x, y]) => [[(x * w) / 2, (y * h) / 2, 0], n] as const),
    part,
  );
  return g.done();
};

/** Normals along a line in the plane: smooth where it bends softly, split where it is sharp. */
const strips = (line: readonly P[], limit = 0.8) => {
  const n: P[] = [];
  for (let k = 0; k + 1 < line.length; k++) {
    const [a, b] = [line[k] as P, line[k + 1] as P];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dy) || 1;
    n.push([dy / l, -dx / l]);
  }
  const join = (a: P, b: P | undefined): P => {
    if (!b || a[0] * b[0] + a[1] * b[1] < limit) return a;
    const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
    return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
  };
  return n.map((own, k) => ({
    from: join(own, n[k - 1]),
    to: join(own, n[k + 1]),
  }));
};

/** Turned round the y axis. The profile runs from the bottom to the top, seen on the right side: [radius, height]. */
export const lathe = (profile: readonly P[], n = 72, part = 3): Mesh => {
  const g = new Maker();
  strips(profile).forEach(({ from, to }, k) => {
    const [a, b] = [profile[k] as P, profile[k + 1] as P];
    for (let i = 0; i < n; i++) {
      const at = (p: P, m: P, j: number): readonly [N3, N3] => {
        const w = (j / n) * TURN;
        const [c, s] = [Math.cos(w), Math.sin(w)];
        return [
          [p[0] * c, p[1], -p[0] * s],
          [m[0] * c, m[1], -m[0] * s],
        ];
      };
      g.quad(
        [at(a, from, i), at(a, from, i + 1), at(b, to, i + 1), at(b, to, i)],
        part,
      );
    }
  });
  return g.done();
};

/**
 * An outline lofted along z. The profile lists how far the outline is drawn in, and the height: from the outer foot
 * up, over the edge and, where the body is open, down again inside.
 */
export const loft = (
  outline: readonly P[],
  profile: readonly P[],
  close?: "front" | "back",
  part = 3,
): Mesh => {
  const g = new Maker();
  const ns = sides(outline);
  const at = (k: number, inset: number): P => {
    const [p, n] = [outline[k] as P, ns[k] as (typeof ns)[number]];
    return [p[0] - n.m[0] * n.k * inset, p[1] - n.m[1] * n.k * inset];
  };
  // In the plane of profile and outward direction: outward is minus the inset.
  const line = profile.map(([i, z]) => [-i, z] as P);
  strips(line).forEach(({ from, to }, s) => {
    const [a, b] = [profile[s] as P, profile[s + 1] as P];
    outline.forEach((_, k) => {
      const j = (k + 1) % outline.length;
      const [nk, nj] = [
        ns[k] as (typeof ns)[number],
        ns[j] as (typeof ns)[number],
      ];
      const soft = (n: (typeof ns)[number]) =>
        n.n1[0] * n.n2[0] + n.n1[1] * n.n2[1] > 0.8;
      const [u, v] = [soft(nk) ? nk.m : nk.n2, soft(nj) ? nj.m : nj.n1];
      const c = (i: number, q: P, m: P, w: P): readonly [N3, N3] => {
        const p = at(i, q[0]);
        return [
          [p[0], p[1], q[1]],
          [w[0] * m[0], w[1] * m[0], m[1]],
        ];
      };
      g.quad(
        [c(k, a, from, u), c(j, a, from, v), c(j, b, to, v), c(k, b, to, u)],
        part,
      );
    });
  });
  if (close) {
    const [inset, z] = profile[profile.length - 1] as P;
    const n: N3 = [0, 0, 1];
    const mid = g.point([0, 0, z], n, 0);
    const rim = outline.map((_, k) => {
      const p = at(k, inset);
      return g.point([p[0], p[1], z], n, 0);
    });
    rim.forEach((a, k) => {
      g.tri(mid, a, rim[(k + 1) % rim.length] ?? a);
    });
  }
  return g.done();
};

/** A quarter turn as profile: from [inset, z] at the wall to the top. */
export const fillet = (inset: number, z: number, r: number, n = 8): P[] =>
  Array.from({ length: n + 1 }, (_, k) => {
    const a = (k / n) * (TURN / 4);
    return [inset + r * (1 - Math.cos(a)), z + r * Math.sin(a)] as P;
  });

/** Round wire along a line in space. */
export const wire = (
  path: readonly V3[],
  r: number,
  n = 12,
  closed = false,
): Mesh => {
  const g = new Maker();
  let side: V3 = [0, 0, 1];
  const rings = path.map((p, k) => {
    const a = path[Math.max(0, k - 1)] as V3;
    const b = path[Math.min(path.length - 1, k + 1)] as V3;
    const t = norm(sub(b, a));
    let u = cross(t, side);
    if (Math.hypot(...u) < 1e-3) u = cross(t, [0, 1, 0]);
    u = norm(u);
    side = norm(cross(u, t));
    return Array.from({ length: n + 1 }, (_, i) => {
      const w = (i / n) * TURN;
      const [c, s] = [Math.cos(w), Math.sin(w)];
      const m: N3 = [
        u[0] * c + side[0] * s,
        u[1] * c + side[1] * s,
        u[2] * c + side[2] * s,
      ];
      return [
        [p[0] + m[0] * r, p[1] + m[1] * r, p[2] + m[2] * r] as N3,
        m,
      ] as const;
    });
  });
  for (let k = 0; k + 1 < rings.length; k++)
    for (let i = 0; i < n; i++) {
      const [a, b] = [rings[k], rings[k + 1]];
      if (!a || !b) continue;
      g.quad([a[i], a[i + 1], b[i + 1], b[i]] as (readonly [N3, N3])[], 3);
    }
  if (!closed)
    for (const [ring, k] of [
      [rings[0], 0],
      [rings[rings.length - 1], path.length - 1],
    ] as const) {
      if (!ring) continue;
      const c = path[k] as V3;
      const o = path[k ? k - 1 : 1] as V3;
      const m = norm(sub(c, o));
      const mid = g.point(c, m, 3);
      const rim = ring.map(([p]) => g.point(p, m, 3));
      for (let i = 0; i < n; i++) g.tri(mid, rim[i] ?? 0, rim[i + 1] ?? 0);
    }
  return g.done();
};

/** Flat steel bent along a line in the plane, `wide` along z and `thick` across it. */
export const strap = (
  path: readonly P[],
  wide: number,
  thick: number,
): Mesh => {
  const g = new Maker();
  const h = wide / 2;
  const b = Math.min(thick, wide) * 0.22;
  const normals = path.map((_, k) => {
    const [a, c] = [
      path[Math.max(0, k - 1)] as P,
      path[Math.min(path.length - 1, k + 1)] as P,
    ];
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    return [(c[1] - a[1]) / l, -(c[0] - a[0]) / l] as P;
  });
  const t = thick / 2;
  const S = Math.SQRT1_2;
  // Cross section: across, along z, and the normal of the face that begins here.
  const section: [number, number, number, number][] = [
    [t, -h + b, 1, 0],
    [t, h - b, S, S],
    [t - b, h, 0, 1],
    [-t + b, h, -S, S],
    [-t, h - b, -1, 0],
    [-t, -h + b, -S, -S],
    [-t + b, -h, 0, -1],
    [t - b, -h, S, -S],
  ];
  const far = [0];
  path.forEach((p, k) => {
    const q = path[k + 1];
    if (q) far.push((far[k] ?? 0) + Math.hypot(q[0] - p[0], q[1] - p[1]));
  });
  const put = (
    k: number,
    [x, z]: readonly number[],
    [m, w]: P,
  ): readonly [N3, N3, P] => {
    const [p, n] = [path[k] as P, normals[k] as P];
    return [
      [p[0] + n[0] * (x ?? 0), p[1] + n[1] * (x ?? 0), z ?? 0],
      [n[0] * m, n[1] * m, w],
      [z ?? 0, far[k] ?? 0],
    ];
  };
  for (let k = 0; k + 1 < path.length; k++)
    section.forEach((s, i) => {
      const e = section[(i + 1) % section.length] as typeof s;
      const m: P = [s[2], s[3]];
      g.quad(
        [put(k, s, m), put(k, e, m), put(k + 1, e, m), put(k + 1, s, m)],
        3,
      );
    });
  for (const k of [0, path.length - 1]) {
    const o = path[k ? k - 1 : 1] as P;
    const c = path[k] as P;
    const l = Math.hypot(c[0] - o[0], c[1] - o[1]) || 1;
    const m: N3 = [(c[0] - o[0]) / l, (c[1] - o[1]) / l, 0];
    const rim = section.map((s) => g.point(put(k, s, [0, 0])[0], m, 3));
    rim.slice(2).forEach((a, i) => {
      g.tri(rim[0] ?? 0, rim[i + 1] ?? 0, a);
    });
  }
  return g.done();
};

/** A crumb: a small stone with flat faces, a different one for every number. */
export const crumb = (seed: number): Mesh => {
  const g = new Maker();
  const t = (1 + Math.sqrt(5)) / 2;
  const corners = (
    [
      [-1, t, 0],
      [1, t, 0],
      [-1, -t, 0],
      [1, -t, 0],
      [0, -1, t],
      [0, 1, t],
      [0, -1, -t],
      [0, 1, -t],
      [t, 0, -1],
      [t, 0, 1],
      [-t, 0, -1],
      [-t, 0, 1],
    ] as const
  ).map(([x, y, z], k): N3 => {
    const w = 0.36 + 0.24 * Math.sin(k * 12.9898 + seed * 78.233);
    return [x * w, y * w * 0.72, z * w];
  });
  for (const f of [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ] as const) {
    const [a, b, c] = f.map((k) => corners[k] as N3) as [N3, N3, N3];
    const [u, v] = [
      b.map((q, k) => q - (a[k] ?? 0)),
      c.map((q, k) => q - (a[k] ?? 0)),
    ] as [number[], number[]];
    const n = [
      (u[1] ?? 0) * (v[2] ?? 0) - (u[2] ?? 0) * (v[1] ?? 0),
      (u[2] ?? 0) * (v[0] ?? 0) - (u[0] ?? 0) * (v[2] ?? 0),
      (u[0] ?? 0) * (v[1] ?? 0) - (u[1] ?? 0) * (v[0] ?? 0),
    ];
    const l = Math.hypot(...n) || 1;
    const m: N3 = [(n[0] ?? 0) / l, (n[1] ?? 0) / l, (n[2] ?? 0) / l];
    g.tri(g.point(a, m, 3), g.point(b, m, 3), g.point(c, m, 3));
  }
  return g.done();
};
