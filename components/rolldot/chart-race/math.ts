/** Small vectors and 4 x 4 matrices, column by column as WebGL wants them. */
export type V3 = readonly [number, number, number];
export type M4 = Float32Array;

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const smooth = (k: number) => k * k * (3 - 2 * k);
export const add = (a: V3, b: V3): V3 => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];
export const sub = (a: V3, b: V3): V3 => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => mul(a, 1 / (len(a) || 1));
export const mix3 = (a: V3, b: V3, k: number): V3 => [
  mix(a[0], b[0], k),
  mix(a[1], b[1], k),
  mix(a[2], b[2], k),
];

const times = (a: M4, b: M4): M4 => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++)
        s += (a[k * 4 + r] ?? 0) * (b[c * 4 + k] ?? 0);
      o[c * 4 + r] = s;
    }
  return o;
};
/** One matrix after the other, the last one first on the body. */
export const chain = (first: M4, ...rest: M4[]): M4 =>
  rest.reduce((a, b) => times(a, b), first);

export const move = (x: number, y: number, z: number): M4 =>
  new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
export const turnX = (a: number): M4 => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
};
export const turnY = (a: number): M4 => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
};

export type Basis = { right: V3; up: V3; back: V3 };

/** The axes of something at `eye` that looks at `target`, rolled by `roll`. */
export const basis = (eye: V3, target: V3, roll = 0): Basis => {
  const back = norm(sub(eye, target));
  const top: V3 = Math.abs(back[1]) > 0.999 ? [0, 0, 1] : [0, 1, 0];
  const r0 = norm(cross(top, back));
  const u0 = cross(back, r0);
  const [c, s] = [Math.cos(roll), Math.sin(roll)];
  return {
    back,
    right: add(mul(r0, c), mul(u0, s)),
    up: add(mul(u0, c), mul(r0, -s)),
  };
};

const viewOf = (eye: V3, { right: r, up: u, back: b }: Basis): M4 =>
  new Float32Array([
    ...[r[0], u[0], b[0], 0],
    ...[r[1], u[1], b[1], 0],
    ...[r[2], u[2], b[2], 0],
    ...[-dot(r, eye), -dot(u, eye), -dot(b, eye), 1],
  ]);

/** A lens at `eye` whose window at the distance `near` runs from l to r and from b to t. */
export const lens = (
  eye: V3,
  axes: Basis,
  [l, r, b, t]: readonly [number, number, number, number],
  near: number,
  far: number,
): M4 =>
  times(
    new Float32Array([
      ...[(2 * near) / (r - l), 0, 0, 0],
      ...[0, (2 * near) / (t - b), 0, 0],
      ...[
        (r + l) / (r - l),
        (t + b) / (t - b),
        -(far + near) / (far - near),
        -1,
      ],
      ...[0, 0, (-2 * far * near) / (far - near), 0],
    ]),
    viewOf(eye, axes),
  );

/** Parallel light from `eye`, `half` wide to each side. */
export const beam = (
  eye: V3,
  axes: Basis,
  half: number,
  near: number,
  far: number,
): M4 =>
  times(
    new Float32Array([
      ...[1 / half, 0, 0, 0],
      ...[0, 1 / half, 0, 0],
      ...[0, 0, -2 / (far - near), 0],
      ...[0, 0, -(far + near) / (far - near), 1],
    ]),
    viewOf(eye, axes),
  );

/** Evenly spread points in the unit square, the same ones every time. */
export const spread = (i: number, salt: number): readonly [number, number] => [
  (0.5 + (i + salt * 37) * 0.7548776662466927 + salt * 0.137) % 1,
  (0.5 + (i + salt * 37) * 0.5698402909980532 + salt * 0.291) % 1,
];

/**
 * Picture `i` of `count` in another order: the numbers `stride` apart, round and round until each was there once.
 * `stride` is a prime, and so is the one that takes its place where it would come back to the start too early.
 */
export const shuffled = (i: number, count: number, stride: 29 | 61 | 73) =>
  (i * (count % stride === 0 ? 47 : stride)) % count;

/** The number of the last and smallest copy a picture of this size has when each is half as large as the one before. */
export const smallest = (w: number, h: number) =>
  Math.floor(Math.log2(Math.max(w, h)));

/**
 * What one frame of the video sees: `now` is its moment in the film, `at` a part of its exposure from -0.5 to 0.5.
 * `share` is how much of a frame the shutter is open. Before the start and after the end everything stands.
 */
export const exposure = (
  t: number,
  speed: number,
  fps: number,
  share: number,
  end: number,
) => {
  const now = t * speed;
  const open = (share * speed) / fps;
  return {
    now: clamp(now, 0, end),
    at: (within: number) => clamp(now + within * open, 0, end),
    moving: now > -open && now < end,
  };
};

const swatches = new Map<string, string>();
/** Any other colour CSS knows, as #rrggbb: the browser paints a dot with it. */
const hexOf = (css: string) => {
  // On a server nothing is drawn, and the browser asks again.
  if (typeof document === "undefined") return "#000000";
  let hex = swatches.get(css);
  if (!hex) {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [1, 1];
    const c = canvas.getContext("2d", { willReadFrequently: true });
    if (!c) return "#000000";
    c.fillStyle = css;
    c.fillRect(0, 0, 1, 1);
    const dot = [...c.getImageData(0, 0, 1, 1).data].slice(0, 3);
    hex = `#${dot.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
    swatches.set(css, hex);
  }
  return hex;
};

/** A colour as written in CSS, in linear light. */
export const linear = (css: string): V3 => {
  const plain = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(css) ? css : hexOf(css);
  const hex = plain.length < 6 ? plain.replace(/[0-9a-f]/gi, "$&$&") : plain;
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return [r, g, b];
};
export const luminance = (c: V3) =>
  0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
export const turnZ = (a: number): M4 => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
};
export const size3 = (x: number, y = 1, z = 1): M4 =>
  new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]);
