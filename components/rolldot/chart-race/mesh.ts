/** Bodies with real thickness. Every edge is broken by a small chamfer: that is what catches the lamp. */
export type Mesh = {
  /** Position, normal and part of every corner. Part: 0 front, 1 back, 2 rim, 3 a plain surface. */
  data: Float32Array;
  index: Uint32Array;
};
type P = readonly [number, number];
type N3 = readonly [number, number, number];

class Maker {
  private v: number[] = [];
  private i: number[] = [];
  point(p: N3, n: N3, part: number) {
    this.v.push(...p, ...n, part);
    return this.v.length / 7 - 1;
  }
  tri(a: number, b: number, c: number) {
    this.i.push(a, b, c);
  }
  /** Four corners in a row around a face, each with its own normal. */
  quad(corners: readonly (readonly [N3, N3])[], part: number) {
    const [a = 0, b = 0, c = 0, d = 0] = corners.map(([p, n]) =>
      this.point(p, n, part),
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

/** A plate with a hole in it. Both outlines need the same number of corners, counted from the same direction. */
export const ring = (
  outer: readonly P[],
  hole: readonly P[],
  t: number,
  b: number,
): Mesh => {
  const g = new Maker();
  const [o, i] = [rim(g, outer, t, b, 1), rim(g, hole, t, b, -1)];
  for (const [side, part] of [
    [1, 0],
    [-1, 1],
  ] as const) {
    const n: N3 = [0, 0, side];
    const at = (p: P | undefined): readonly [N3, N3] => [
      [p?.[0] ?? 0, p?.[1] ?? 0, (side * t) / 2],
      n,
    ];
    o.forEach((_, k) => {
      const j = (k + 1) % o.length;
      g.quad([at(o[k]), at(o[j]), at(i[j]), at(i[k])], part);
    });
  }
  return g.done();
};

export const box = (w: number, h: number, d: number, b: number): Mesh =>
  plate(rounded(-w / 2, -h / 2, w / 2, h / 2, b, 2), d, b);

export const sheet = (w: number, h: number, part = 0): Mesh => {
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

/** A round body along the x axis from x0 to x1. */
export const tube = (
  r: number,
  x0: number,
  x1: number,
  b: number,
  n: number,
): Mesh => {
  const g = new Maker();
  const loops: [number, number, number, number, number][] = [
    [x0, -b, x0 + b, 0, -HALF],
    [x0 + b, 0, x1 - b, 0, 0],
    [x1 - b, 0, x1, -b, HALF],
  ];
  const at = (k: number) =>
    [Math.sin((k / n) * TURN), Math.cos((k / n) * TURN)] as const;
  for (const [xa, ra, xb, rb, nx] of loops)
    for (let k = 0; k < n; k++) {
      const v = (
        x: number,
        d: number,
        [y, z]: readonly [number, number],
      ): readonly [N3, N3] => [
        [x, (r + d) * y, (r + d) * z],
        [nx, y * (nx ? HALF : 1), z * (nx ? HALF : 1)],
      ];
      g.quad(
        [
          v(xa, ra, at(k)),
          v(xb, rb, at(k)),
          v(xb, rb, at(k + 1)),
          v(xa, ra, at(k + 1)),
        ],
        nx ? 2 : 3,
      );
    }
  for (const [x, side] of [
    [x0, -1],
    [x1, 1],
  ] as const) {
    const c = g.point([x, 0, 0], [side, 0, 0], 3);
    const edge = Array.from({ length: n }, (_, k) => {
      const [y, z] = at(k);
      return g.point([x, (r - b) * y, (r - b) * z], [side, 0, 0], 3);
    });
    edge.forEach((v, k) => {
      g.tri(c, v, edge[(k + 1) % n] ?? v);
    });
  }
  return g.done();
};

/**
 * A strip of cloth `w` wide and `t` thick, before it is laid out: x runs from 0 to 1 where it lies flat and on to 2 where it is
 * wound up, z is the way from its middle layer. Where all of it goes is up to the vertex shader, so one body does for every runner.
 */
export const strip = (w: number, t: number, turns: number): Mesh => {
  const g = new Maker();
  const [flat, wound] = [28, Math.min(260, Math.ceil(turns * 46))];
  const line = [
    ...Array.from({ length: flat + 1 }, (_, k) => k / flat),
    ...Array.from({ length: wound }, (_, k) => 1 + (k + 1) / wound),
  ];
  const [b, th, y] = [t * 0.22, (t * 0.93) / 2, w / 2];
  // Across the strip: face, broken edge, side, broken edge, back and round again.
  const loop: P[] = [
    [y - b, th],
    [-y + b, th],
    [-y, th - b],
    [-y, -th + b],
    [-y + b, -th],
    [y - b, -th],
    [y, -th + b],
    [y, th - b],
  ];
  const faces = [
    [0, 1, 0],
    [-HALF, HALF, 2],
    [-1, 0, 2],
    [-HALF, -HALF, 2],
    [0, -1, 3],
    [HALF, -HALF, 2],
    [1, 0, 2],
    [HALF, HALF, 2],
  ] as const;
  for (let i = 0; i + 1 < line.length; i++) {
    const [p, q] = [line[i] ?? 0, line[i + 1] ?? 0];
    faces.forEach(([ny, nz, part], k) => {
      const [u, v] = [loop[k] as P, loop[(k + 1) % 8] as P];
      const at = (x: number, [yy, z]: P): readonly [N3, N3] => [
        [x, yy, z],
        [0, ny, nz],
      ];
      g.quad([at(p, u), at(q, u), at(q, v), at(p, v)], part + 6);
    });
  }
  return g.done();
};
