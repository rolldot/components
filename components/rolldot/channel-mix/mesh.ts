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
const fillet = (inset: number, z: number, r: number, n = 8): P[] =>
  Array.from({ length: n + 1 }, (_, k) => {
    const a = (k / n) * (TURN / 4);
    return [inset + r * (1 - Math.cos(a)), z + r * Math.sin(a)] as P;
  });

/** A surface over the unit square. Its normals follow from its own slope, `flip` turns the inside out. */
const patch = (
  across: number,
  along: number,
  at: (u: number, v: number) => V3,
  flip: boolean,
): Mesh => {
  const g = new Maker();
  const e = 1e-3;
  for (let j = 0; j <= along; j++)
    for (let i = 0; i <= across; i++) {
      const [u, v] = [i / across, j / along];
      const du = sub(at(Math.min(1, u + e), v), at(Math.max(0, u - e), v));
      const dv = sub(at(u, Math.min(1, v + e)), at(u, Math.max(0, v - e)));
      const n = norm(flip ? cross(dv, du) : cross(du, dv));
      g.point(at(u, v), n, 3);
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

/** Bodies that never move against each other, drawn in one go. */
const weld = (...all: readonly Mesh[]): Mesh => {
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
/**
 * The bar along z: round at its own ends, with a notch over its back for every tenth, which runs out a little way down
 * the front. Its two ends are part 1, so that a piece can leave them out.
 */
export const bar = (
  [wide, high]: P,
  edge: number,
  long: number,
  round: number,
  { half, deep, down }: { half: number; deep: number; down: number },
): Mesh => {
  const [x, y, end] = [wide / 2, high / 2, long / 2];
  const corner = rounded(-x, -y, x, y, edge, 7);
  // Points on both sides where the notches run out.
  const fine = [0.25, 0.5, 0.75, 1].map((k) => y - edge - (down - edge) * k);
  const outline = corner.flatMap((p, k) => {
    const q = corner[(k + 1) % corner.length] as P;
    if (Math.abs(p[0] - q[0]) > 1e-6 || Math.abs(p[1] - q[1]) < edge)
      return [p];
    const between = fine.map((v): P => [p[0], v]);
    return [p, ...(q[1] > p[1] ? between.reverse() : between)];
  });
  const ns = sides(outline);
  const weight = outline.map(([, v]) => {
    const k = Math.min(1, Math.max(0, (v - (y - down)) / (down - edge * 0.4)));
    return k * k * (3 - 2 * k);
  });
  const rim = fillet(0, 0, round, 7);
  const last = rim.map(([i, z]) => [i, end - round + z, 0] as const);
  const first = [...last].reverse().map(([i, z]) => [i, -z, 0] as const);
  const steps = [-1.7, -1.15, -0.8, -0.35, 0, 0.35, 0.8, 1.15, 1.7];
  const depth = [0, 0.05, 0.3, 0.85, 1, 0.85, 0.3, 0.05, 0];
  const notches = Array.from({ length: 9 }, (_, k) => (k - 4) * (long / 10));
  const line = [
    ...first,
    ...notches.flatMap((z) =>
      steps.map((s, k) => [0, z + s * half, (depth[k] ?? 0) * deep] as const),
    ),
    ...last,
  ];
  const at = (k: number, j: number): V3 => {
    const [p, n] = [outline[k] as P, ns[k] as Side];
    const [inset, z, cut] = line[j] as readonly [number, number, number];
    const i = (inset + cut * (weight[k] ?? 0)) * n.k;
    return [p[0] - n.m[0] * i, p[1] - n.m[1] * i, z];
  };
  const g = new Maker();
  const [nk, nj] = [outline.length, line.length];
  // Every normal from its neighbours along the bar, and round it from the outline itself.
  for (let j = 0; j < nj; j++)
    for (let k = 0; k < nk; k++) {
      const s = ns[k] as Side;
      const lean = (a: number, b: number) => {
        const [p, q] = [at(k, a), at(k, b)];
        const out = (q[0] - p[0]) * s.m[0] + (q[1] - p[1]) * s.m[1];
        const l = Math.hypot(out, q[2] - p[2]) || 1;
        return [(q[2] - p[2]) / l, -out / l] as const;
      };
      const [u, v] = [
        lean(Math.max(0, j - 1), Math.max(1, j)),
        lean(Math.min(nj - 2, j), Math.min(nj - 1, j + 1)),
      ];
      const [o, z] = [u[0] + v[0], u[1] + v[1]];
      const l = Math.hypot(o, z) || 1;
      g.point(at(k, j), [(s.m[0] * o) / l, (s.m[1] * o) / l, z / l], 3);
    }
  for (let j = 0; j + 1 < nj; j++)
    for (let k = 0; k < nk; k++) {
      const m = (k + 1) % nk;
      const [a, b, c, d] = [
        j * nk + k,
        j * nk + m,
        j * nk + nk + m,
        j * nk + nk + k,
      ];
      g.tri(a, b, c);
      g.tri(a, c, d);
    }
  for (const [side, j] of [
    [-1, 0],
    [1, nj - 1],
  ] as const) {
    const n: N3 = [0, 0, side];
    const mid = g.point([0, 0, side * end], n, 1);
    const ring = outline.map((_, k) => g.point(at(k, j), n, 1));
    ring.forEach((a, k) => {
      g.tri(mid, a, ring[(k + 1) % ring.length] ?? a);
    });
  }
  return g.done();
};

/** An outline drawn out along z, every side of it flat and every edge sharp. */
export const prism = (outline: readonly P[], wide: number): Mesh => {
  const g = new Maker();
  const z = wide / 2;
  outline.forEach((p, k) => {
    const q = outline[(k + 1) % outline.length] as P;
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const n: N3 = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l, 0];
    g.quad(
      [
        [[p[0], p[1], z], n],
        [[p[0], p[1], -z], n],
        [[q[0], q[1], -z], n],
        [[q[0], q[1], z], n],
      ],
      3,
    );
  });
  for (const side of [-1, 1]) {
    const n: N3 = [0, 0, side];
    const ring = outline.map((p) => g.point([p[0], p[1], side * z], n, 3));
    for (let k = 1; k + 1 < ring.length; k++)
      g.tri(ring[0] as number, ring[k] as number, ring[k + 1] as number);
  }
  return g.done();
};

/** A shaving that has curled up: a ribbon round z, its turns getting wider. */
export const curl = (
  inner: number,
  outer: number,
  turns: number,
  wide: number,
  thick: number,
): Mesh => {
  const line = (u: number, off: number): P => {
    const a = u * turns * TURN;
    const r = inner + (outer - inner) * u ** 0.8 + off;
    return [r * Math.cos(a), r * Math.sin(a)];
  };
  const side = (off: number, flip: boolean) =>
    patch(
      90,
      4,
      (u, v) => {
        const [x, y] = line(u, off);
        const edge = 1 - 0.35 * u ** 6;
        return [x, y, (v - 0.5) * wide * edge + 0.16 * wide * u * u];
      },
      flip,
    );
  return weld(side(thick / 2, true), side(-thick / 2, false));
};
