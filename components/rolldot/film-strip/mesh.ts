/** Triangles: x y z and the normal for each point. */
export type Mesh = { data: Float32Array; index: Uint32Array };

/** A net in the unit square. The shader lays it into its shape. */
export const net = (across: number, down: number): Mesh => {
  const data: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= down; j++)
    for (let i = 0; i <= across; i++) {
      data.push(i / across, j / down);
      if (i < across && j < down) {
        const a = j * (across + 1) + i;
        index.push(a, a + 1, a + across + 2, a, a + across + 2, a + across + 1);
      }
    }
  return { data: new Float32Array(data), index: new Uint32Array(index) };
};

/** One step of a profile: how far outside the outline, how high, and where its surface looks (outwards, up). */
type Step = readonly [out: number, high: number, nx: number, ny: number];

const quarter = (
  x: number,
  y: number,
  r: number,
  from: number,
  to: number,
  n = 5,
): Step[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
    return [
      x + Math.cos(a) * r,
      y + Math.sin(a) * r,
      Math.cos(a),
      Math.sin(a),
    ] as const;
  });

/** Leads a profile around a rectangle with round corners. With `lid` the last step is closed on top. */
const around = (
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  r: number,
  profile: readonly Step[],
  lid: boolean,
  at: readonly (readonly [number, number])[] = [[0, 0]],
): Mesh => {
  const data: number[] = [];
  const index: number[] = [];
  const n = 8;
  const way: (readonly [number, number, number, number])[] = [];
  for (const [cx, cz, from] of [
    [x1 - r, z1 - r, 0],
    [x0 + r, z1 - r, 90],
    [x0 + r, z0 + r, 180],
    [x1 - r, z0 + r, 270],
  ] as const)
    for (let i = 0; i <= n; i++) {
      const a = ((from + (90 * i) / n) * Math.PI) / 180;
      way.push([
        cx + Math.cos(a) * r,
        cz + Math.sin(a) * r,
        Math.cos(a),
        Math.sin(a),
      ]);
    }
  for (const [mx, mz] of at) {
    const start = data.length / 6;
    for (const [out, high, nx, ny] of profile)
      for (const [x, z, dx, dz] of way)
        data.push(
          mx + x + dx * out,
          high,
          mz + z + dz * out,
          dx * nx,
          ny,
          dz * nx,
        );
    const m = way.length;
    for (let s = 0; s < profile.length - 1; s++)
      for (let i = 0; i < m; i++) {
        const [a, b] = [start + s * m + i, start + s * m + ((i + 1) % m)];
        index.push(a, b, b + m, a, b + m, a + m);
      }
    if (lid) {
      const top = profile[profile.length - 1] as Step;
      const first = data.length / 6;
      data.push(mx + (x0 + x1) / 2, top[1], mz + (z0 + z1) / 2, 0, 1, 0);
      for (const [x, z, dx, dz] of way)
        data.push(mx + x + dx * top[0], top[1], mz + z + dz * top[0], 0, 1, 0);
      for (let i = 0; i < m; i++)
        index.push(first, first + 1 + i, first + 1 + ((i + 1) % m));
    }
  }
  return { data: new Float32Array(data), index: new Uint32Array(index) };
};

/** The frame around the glass, `wide` across. */
export const rim = (
  left: number,
  right: number,
  half: number,
  wide: number,
): Mesh =>
  around(
    left,
    -half,
    right,
    half,
    0.22,
    [
      [0, -0.1, -1, 0],
      [0, 0.16, -1, 0],
      ...quarter(0.05, 0.16, 0.05, 180, 90),
      ...quarter(wide - 0.14, 0.07, 0.14, 90, 0, 8),
      [wide, -1.2, 1, 0],
    ],
    false,
  );

/** The four fingers of the claw, that reach into the holes of the film from below. */
export const claw = (): Mesh =>
  around(
    -0.075,
    -0.105,
    0.075,
    0.105,
    0.05,
    [
      [0, -0.6, 1, 0],
      [0, -0.045, 1, 0],
      ...quarter(-0.045, -0.045, 0.045, 0, 90),
    ],
    true,
    [1.1875, 1.6625].flatMap((x) =>
      [-1.4105, 1.4105].map((z) => [x, z] as const),
    ),
  );
