/** The bent tube: a smooth line through the data, and what the scene needs to know about it. */
export type Point = [x: number, y: number];
/** A point on the tube with its direction and the length of glass up to it. */
export type Step = { x: number; y: number; tx: number; ty: number; s: number };

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Glass does not kink. Between the data points the line takes the shape with the least bending that
 * still passes through every point and never leaves the band between two neighbors, so a peak in the
 * data stays the peak of the tube. Takes and returns heights in the picture, `width` is how far the
 * line reaches across it. `level` from 0 to 1 is how much it lies down toward its two ends.
 */
export function bend(values: readonly number[], width: number, level = 0) {
  const n = values.length - 1;
  const parts = n > 120 ? 4 : 8;
  const last = n * parts;
  const y = new Float64Array(last + 1);
  for (let k = 0; k <= last; k++) {
    const i = Math.min(n - 1, Math.floor(k / parts));
    y[k] = mix(values[i], values[i + 1], k / parts - i);
  }
  // Where the line is steep, the same bend shows less in its height. Weighed once, on a shape that has settled.
  const steep = new Float64Array(last + 1).fill(1);
  const row = [1, -2, 1];
  // Thousands of values leave no room for a bend to see.
  const rounds = Math.min(900, Math.ceil(2e6 / last));
  for (let round = 0; round < rounds && (n > 1 || level); round++) {
    if (round === Math.floor(rounds / 3))
      for (let k = 1; k < last; k++)
        steep[k] =
          1 / (1 + (((y[k + 1] - y[k - 1]) / 2) * (last / width)) ** 2);
    for (let k = 1; k < last; k++) {
      if (k % parts === 0) continue;
      // The sum of the squared second differences, solved for this one sample.
      let pull = 0;
      let weight = 0;
      for (let q = 0; q < 3; q++) {
        const a = k - q;
        if (a < 0 || a + 2 > last) continue;
        let rest = 0;
        for (let j = 0; j < 3; j++) if (j !== q) rest += row[j] * y[a + j];
        pull -= steep[a + 1] * row[q] * rest;
        weight += steep[a + 1] * row[q] ** 2;
      }
      for (const [edge, end] of [
        [1, 0],
        [last - 1, last],
      ])
        if (k === edge) {
          pull += 2 * level * y[end];
          weight += 2 * level;
        }
      const i = Math.floor(k / parts);
      y[k] = clamp(
        y[k] + 1.5 * (pull / weight - y[k]),
        Math.min(values[i], values[i + 1]),
        Math.max(values[i], values[i + 1]),
      );
    }
  }
  // The tube lies level at a peak and in a valley, everywhere else it follows its neighbors.
  const slope = (k: number) => {
    if (k === 0) return (1 - level) * (y[1] - y[0]);
    if (k === last) return (1 - level) * (y[last] - y[last - 1]);
    const i = k / parts;
    const turns =
      k % parts === 0 &&
      (values[i] - values[i - 1]) * (values[i + 1] - values[i]) <= 0;
    return turns ? 0 : (y[k + 1] - y[k - 1]) / 2;
  };
  return (p: number) => {
    const k = clamp(p) * last;
    const i = Math.min(last - 1, Math.floor(k));
    const t = k - i;
    const [b, c] = [y[i], y[i + 1]];
    const [m0, m1] = [slope(i), slope(i + 1)];
    const v =
      b +
      t * (m0 + t * (3 * (c - b) - 2 * m0 - m1 + t * (2 * (b - c) + m0 + m1)));
    const j = Math.min(n - 1, Math.floor(i / parts));
    return clamp(
      v,
      Math.min(values[j], values[j + 1]),
      Math.max(values[j], values[j + 1]),
    );
  };
}

/** Of thousands of values the picture shows the highest and the lowest of each stretch. */
export function thin(values: readonly number[], most = 700) {
  if (values.length <= most) return values.slice();
  const inner = values.length - 2;
  const parts = most / 2 - 1;
  const out = [values[0]];
  for (let part = 0; part < parts; part++) {
    const from = 1 + Math.floor((part * inner) / parts);
    const to = 1 + Math.floor(((part + 1) * inner) / parts);
    let [low, high] = [from, from];
    for (let i = from; i < to; i++) {
      if (values[i] < values[low]) low = i;
      if (values[i] > values[high]) high = i;
    }
    out.push(values[Math.min(low, high)], values[Math.max(low, high)]);
  }
  out.push(values[values.length - 1]);
  return out;
}

/** Evenly spaced points along a line. */
export function walk(points: readonly Point[], step: number): Step[] {
  const out: Step[] = [];
  let s = 0;
  let next = 0;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const d = Math.hypot(x1 - x0, y1 - y0);
    if (!d) continue;
    const [tx, ty] = [(x1 - x0) / d, (y1 - y0) / d];
    for (; next <= s + d; next += step)
      out.push({
        x: x0 + tx * (next - s),
        y: y0 + ty * (next - s),
        tx,
        ty,
        s: next,
      });
    s += d;
  }
  return out;
}

/** The axis of the flat card: round numbers, and zero where it belongs. */
export function axis(values: readonly number[], top: number, bottom: number) {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const pad = low === high ? Math.abs(low) * 0.2 || 1 : 0;
  const raw = (high - low + 2 * pad) / 5;
  const unit = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((n) => n * unit >= raw) ?? 10) * unit;
  const first = Math.floor((low - pad) / step);
  const last = Math.ceil((high + pad) / step);
  return {
    ticks: Array.from(
      { length: last - first + 1 },
      (_, i) => (first + i) * step,
    ),
    y: (v: number) =>
      bottom - ((v / step - first) / (last - first)) * (bottom - top),
  };
}

/**
 * Where the light hesitates, as a share of the width: where the current line last overtakes the other
 * one, else where they come closest, else after a third.
 */
export function hesitation(
  gap: (p: number) => number,
  /** Lines closer than this count as near each other. */
  near: number,
) {
  const steps = 600;
  let cross = 0;
  let best = near;
  let close = 1 / 3;
  for (let i = 1; i <= steps; i++) {
    const p = i / steps;
    const [before, now] = [gap(p - 1 / steps), gap(p)];
    if (p > 0.06 && p < 0.97 && before <= 0 && now > 0) cross = p;
    if (p > 0.1 && p < 0.9 && Math.abs(now) < best) {
      best = Math.abs(now);
      close = p;
    }
  }
  return cross || close;
}
