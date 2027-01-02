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
export const arc = (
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

/** Fine ridges to hold on to. */
export const ridges = (r: number, high: number, count: number): P[] =>
  Array.from({ length: count * 4 }, (_, k) => {
    const up = k % 4 === 1 || k % 4 === 2;
    const a =
      ((Math.floor(k / 4) + ([0.12, 0.34, 0.66, 0.88][k % 4] ?? 0)) / count) *
      TURN;
    const l = r + (up ? high : 0);
    return [l * Math.cos(a), l * Math.sin(a)] as const;
  });

/** A surface over the unit square. Its normals follow from its own slope, `flip` turns the inside out. */
export const patch = (
  across: number,
  along: number,
  at: (u: number, v: number) => V3,
  {
    flip = false,
    part = 3,
    uv,
  }: { flip?: boolean; part?: number; uv?: (u: number, v: number) => P } = {},
): Mesh => {
  const g = new Maker();
  const e = 1e-3;
  for (let j = 0; j <= along; j++)
    for (let i = 0; i <= across; i++) {
      const [u, v] = [i / across, j / along];
      const du = sub(at(Math.min(1, u + e), v), at(Math.max(0, u - e), v));
      const dv = sub(at(u, Math.min(1, v + e)), at(u, Math.max(0, v - e)));
      const n = norm(flip ? cross(dv, du) : cross(du, dv));
      g.point(at(u, v), n, part, uv?.(u, v));
    }
  const row = across + 1;
  for (let j = 0; j < along; j++)
    for (let i = 0; i < across; i++) {
      const a = j * row + i;
      g.tri(a, a + 1, a + row + 1);
      g.tri(a, a + row + 1, a + row);
    }
  return g.done();
};

/**
 * A lever: metal along a line in the plane, at every place so thick and so wide, its edges round and both ends closed.
 * Its print is measured across it and along it, from 0 to 1.
 */
export const blade = (
  at: (
    u: number,
  ) => readonly [x: number, y: number, thick: number, wide: number],
): Mesh => {
  const e = 1e-3;
  // Between a circle and a box.
  const full = (x: number) => Math.sign(x) * Math.abs(x) ** 0.56;
  const place = (v: number) => 0.5 - 0.49995 * Math.cos(v * Math.PI);
  return patch(
    56,
    72,
    (u, v) => {
      const s = place(v);
      const [x, y, thick, wide] = at(s);
      const [a, b] = [at(Math.max(0, s - e)), at(Math.min(1, s + e))];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const end = Math.sqrt(1 - Math.abs(2 * s - 1) ** 16);
      const up = full(Math.sin(u * TURN)) * (thick / 2) * end;
      const out = full(Math.cos(u * TURN)) * (wide / 2) * end;
      return [x - ((b[1] - a[1]) / l) * up, y + ((b[0] - a[0]) / l) * up, out];
    },
    {
      flip: true,
      part: 0,
      uv: (u, v) => [
        full(Math.cos(u * TURN)) / 2,
        Math.sin(u * TURN) > 0 ? place(v) : -9,
      ],
    },
  );
};

/** A ring of round wire that is open to the right, up to the angle `open` on both sides. */
export const hoop = (r: number, wire: number, open: number): Mesh =>
  patch(96, 24, (u, v) => {
    const l = r + wire * Math.cos(v * TURN);
    const a = open + u * (TURN - 2 * open);
    return [l * Math.cos(a), l * Math.sin(a), wire * Math.sin(v * TURN)];
  });

/** A spring of height 1 round y, its ends lying flat. */
export const spring = (r: number, thick: number, turns: number): Mesh => {
  const steps = Math.round((turns + 1.5) * 24);
  return wire(
    Array.from({ length: steps + 1 }, (_, k): V3 => {
      const round = (k / steps) * (turns + 1.5);
      const y = Math.min(1, Math.max(0, (round - 0.75) / turns));
      return [r * Math.cos(round * TURN), y, r * Math.sin(round * TURN)];
    }),
    thick,
    8,
  );
};

/** The front of a ring that lies across and turns round x. Its print is measured along the bend, its foremost line is z = 0. */
export const band = (w: number, r: number, half: number): Mesh =>
  patch(
    1,
    40,
    (u, v) => {
      const a = (v * 2 - 1) * half;
      return [(u - 0.5) * w, r * Math.sin(a), r * Math.cos(a) - r];
    },
    { part: 0, uv: (u, v) => [(u - 0.5) * w, (v * 2 - 1) * half * r] },
  );
/** The two bright edges of that ring. */
export const rails = (
  w: number,
  r: number,
  half: number,
  thick: number,
): Mesh => {
  const one = (x: number) =>
    patch(8, 40, (u, v) => {
      const [a, b] = [(v * 2 - 1) * half, (1 - u) * Math.PI];
      const l = r - thick * 0.45 + thick * Math.sin(b);
      return [x + thick * Math.cos(b), l * Math.sin(a), l * Math.cos(a) - r];
    });
  return weld(one(-w / 2), one(w / 2));
};

/** Bodies that never move against each other, drawn in one go. */
export const weld = (...all: readonly Mesh[]): Mesh => {
  const data = new Float32Array(all.reduce((n, m) => n + m.data.length, 0));
  const index = new Uint32Array(all.reduce((n, m) => n + m.index.length, 0));
  let [corner, place] = [0, 0];
  for (const m of all) {
    data.set(m.data, corner);
    index.set(
      m.index.map((k) => k + corner / 9),
      place,
    );
    corner += m.data.length;
    place += m.index.length;
  }
  return { data, index };
};
/** The same body, put somewhere else before it is drawn. */
export const put = (m: Mesh, x: number, y: number, z: number): Mesh => {
  const data = new Float32Array(m.data);
  for (let k = 0; k < data.length; k += 9)
    [x, y, z].forEach((d, i) => {
      data[k + i] = (data[k + i] ?? 0) + d;
    });
  return { data, index: m.index };
};
