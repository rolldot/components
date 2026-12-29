/** Small vectors and 4 x 4 matrices, column by column as WebGL wants them. */
export type V3 = readonly [number, number, number];
export type M4 = Float32Array;

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** From 0 to 1 between `a` and `b`, at rest at both ends. */
export const ramp = (x: number, a: number, b: number) => {
  const k = clamp((x - a) / (b - a || 1e-6));
  return k * k * (3 - 2 * k);
};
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
export const norm = (a: V3): V3 => mul(a, 1 / (Math.hypot(...a) || 1));

export const times = (a: M4, b: M4): M4 => {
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

export type Basis = { right: V3; up: V3; back: V3 };

/** The axes of a camera at `eye` that looks at `to`. `up` is what stands upright in its picture. */
export const basis = (eye: V3, to: V3, up: V3, roll: number): Basis => {
  const back = norm(sub(eye, to));
  const r = norm(cross(up, back));
  const u = cross(back, r);
  const [c, s] = [Math.cos(roll), Math.sin(roll)];
  return {
    back,
    right: add(mul(r, c), mul(u, s)),
    up: add(mul(u, c), mul(r, -s)),
  };
};

export const viewOf = (eye: V3, b: Basis): M4 =>
  new Float32Array([
    b.right[0],
    b.up[0],
    b.back[0],
    0,
    b.right[1],
    b.up[1],
    b.back[1],
    0,
    b.right[2],
    b.up[2],
    b.back[2],
    0,
    -dot(b.right, eye),
    -dot(b.up, eye),
    -dot(b.back, eye),
    1,
  ]);

/** A lens whose window at the distance `near` is l, r, b, t. */
export const frustum = (
  l: number,
  r: number,
  b: number,
  t: number,
  near: number,
  far: number,
): M4 =>
  new Float32Array([
    (2 * near) / (r - l),
    0,
    0,
    0,
    0,
    (2 * near) / (t - b),
    0,
    0,
    (r + l) / (r - l),
    (t + b) / (t - b),
    -(far + near) / (far - near),
    -1,
    0,
    0,
    (-2 * far * near) / (far - near),
    0,
  ]);

/** Evenly spread points in the unit square, the same ones every time (R2 sequence). */
export const spread = (i: number, salt: number): readonly [number, number] => [
  (0.5 + (i + salt * 37) * 0.7548776662466927 + salt * 0.137) % 1,
  (0.5 + (i + salt * 37) * 0.5698402909980532 + salt * 0.291) % 1,
];

/** Red, green and blue from 0 to 255 in linear light. */
export const linear = (rgb: readonly number[]): V3 => {
  const one = (i: number) => {
    const v = (rgb[i] ?? 0) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return [one(0), one(1), one(2)];
};
