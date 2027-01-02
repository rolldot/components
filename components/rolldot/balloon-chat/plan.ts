import { graphemes } from "./check";
import { type Foil, foilOf, type Outline } from "./foil";
import { add, clamp, scatter, type V3 } from "./math";
import type { Work } from "./work";

export type BalloonMessage = {
  /** Who says it. The first speaker stands on the left, everybody else on the right. */
  from: string;
  /** What is said. */
  text: string;
  /** Gives this message the accent color. Without any marked it is the last one. */
  accent?: boolean;
};

/** How many signs a balloon and a name have room for, so that the type stays large enough to read. */
export const ROOM = { text: 160, name: 24 } as const;

/** What is wrong with these messages, as the end of a sentence. */
export const troubleWith = (
  messages: readonly BalloonMessage[],
): string | null => {
  const count = messages.length;
  if (count < 2)
    return `a conversation needs at least 2 messages, and there ${count ? "is 1" : "are none"}.`;
  if (count > 8) return `the room holds 8 messages, and there are ${count}.`;
  for (const [i, { from = "", text = "" }] of messages.entries()) {
    // Counted only as far as it matters: somebody may pass a whole book.
    const [said, name] = [
      graphemes(text.trim(), ROOM.text).length,
      graphemes(from.trim(), ROOM.name).length,
    ];
    if (!said) return `message ${i + 1} has no text.`;
    if (said > ROOM.text)
      return `message ${i + 1} is too long. A balloon has room for ${ROOM.text} signs.`;
    if (name > ROOM.name)
      return `the name of message ${i + 1} is too long. There is room for ${ROOM.name} signs.`;
  }
  return null;
};

/** How wide a text is at a type size of 1. */
export type Pen = (text: string, kind: "text" | "name") => number;

export type Line = { text: string; x: number; y: number };
export type Balloon = {
  side: -1 | 1;
  accent: boolean;
  outline: Outline;
  foil: Foil;
  /** Type size, the lines of the message and the name, from the middle of the flat foil. */
  size: number;
  lines: Line[];
  name: Line | null;
  /** What it takes up when it is full, and where its mouth piece is. */
  box: { left: number; right: number; bottom: number; top: number };
  thick: number;
  tip: readonly [number, number];
  /** A few of its points, for the camera to look at. */
  marks: V3[];
  /** The place of its middle within the group. */
  seat: V3;
  /** How much further up it goes when it has to leave the last picture. */
  leave: number;
  /** How much of its way up it takes early, so that no half word is left at the edge while the last one is waited for. */
  early: number;
  /** Where its mouth piece lies in the heap before it is filled. */
  floor: V3;
  /** 1 lies on its back with the print up, -1 on its face: nobody reads an answer before it is given. */
  lies: -1 | 1;
};

export type Plan = {
  balloons: Balloon[];
  /** The first message that is in the last picture. Those before it have left at the top. */
  shown: number;
  /** Where the room ends. */
  wall: number;
  aspect: number;
};

export const AIRS = [0.08, 0.2, 0.36, 0.55, 0.73, 0.88, 1] as const;
export const NAME = 0.42;
/** How thick a balloon still is on the side it lies on. */
export const PRESSED = 0.12;
/** From the top of the name to the first line of the message. */
const HEAD = 0.6;
const LEAD = 1.12;
const RIM = 0.095;

const wrapped = (pen: Pen, text: string, size: number, most: number) => {
  const words = text.split(/\s+/).filter(Boolean);
  const wide = (s: string) => pen(s, "text") * size;
  const fill = (limit: number) => {
    const lines: string[] = [];
    for (const word of words) {
      const last = lines[lines.length - 1];
      if (last !== undefined && wide(`${last} ${word}`) <= limit)
        lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    return lines;
  };
  // Lines of about the same length, never more of them than needed.
  const count = fill(most).length;
  let [lo, hi] = [most / 3, most];
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    if (fill(mid).length <= count) hi = mid;
    else lo = mid;
  }
  const lines = fill(hi + 0.001);
  return { lines, width: Math.max(0.3, ...lines.map(wide)) };
};

type Cut = {
  lines: string[];
  name: string;
  size: number;
  text: number;
  block: number;
  w: number;
  h: number;
};

const foils = new Map<string, Foil>();
/** Two balloons of the same cut crease the same way, so each is computed once. */
function* known(o: Outline, seed: number): Work<Foil> {
  const key = JSON.stringify([o, seed]);
  let foil = foils.get(key);
  if (!foil) {
    const points = clamp(o.w * o.h * 78, 1300, 2300);
    foil = yield* foilOf(o, { points, airs: AIRS, seed, rim: RIM });
    if (foils.size > 24) foils.delete([...foils.keys()][0] ?? "");
    foils.set(key, foil);
  }
  return foil;
}

/** Breaks the lines, cuts the foil and finds a place for every balloon. */
export function* planning(
  messages: readonly BalloonMessage[],
  aspect: number,
  pen: Pen,
): Work<Plan> {
  const tall = aspect < 0.8;
  const last = messages.length - 1;
  const side = messages.map((m): -1 | 1 =>
    m.from === messages[0]?.from ? -1 : 1,
  );
  const marked = messages.some((m) => m.accent);
  // The picture is never wider than this, else the type gets too small to read. Older messages leave at the top instead.
  const most = tall ? 12.6 : aspect < 1.3 ? 15.5 : 25;
  const cut = (i: number, limit: number, named: boolean): Cut => {
    const m = messages[i];
    const text = m?.text.trim() || "…";
    // The last word is the largest, unless it is a long one.
    const loud = clamp((34 - text.length) / 16);
    const size =
      i === last
        ? tall
          ? 0.84 + 0.28 * loud
          : 0.86 + 0.64 * loud
        : tall
          ? 0.74
          : 0.7;
    const t = wrapped(pen, text, size, limit * (i === last ? 1.25 : 1));
    const name = named ? (m?.from ?? "") : "";
    const block = t.lines.length * size * LEAD + (name ? HEAD : 0);
    const wide = Math.max(t.width, name ? pen(name, "name") * NAME : 0);
    // Foil bends away towards the seam, and there it creases. The shorter side of the text decides how much of it is needed around.
    const less = Math.min(block, wide);
    const around =
      0.55 + 0.6 * Math.min(less, 1.6) + 0.42 * Math.max(0, less - 1.6);
    const [low, long] = block < wide ? [1, 1.2] : [1.2, 1];
    const h = block + around * low + (name ? 0.24 : 0);
    const w = wide + around * long + 0.3;
    return {
      lines: t.lines,
      name,
      size,
      text: t.width,
      block,
      h,
      // A single short word still gets a balloon that is wider than high.
      w: Math.max(w, Math.min(h * 1.3, w + 2.4)),
    };
  };
  function* group(
    from: number,
  ): Work<{ need: number; cuts: Cut[]; seats: V3[] } | null> {
    const list = messages.map((_, i) => i).filter((i) => i >= from);
    const named = (i: number) =>
      messages.findIndex((x) => x.from === messages[i]?.from) === i ||
      list.find((k) => messages[k]?.from === messages[i]?.from) === i;
    let best: { need: number; cuts: Cut[]; seats: V3[] } | null = null;
    for (let limit = 3.4; limit < 11.5; limit += 0.6) {
      const cuts = messages.map((_, i) => cut(i, limit, named(i)));
      const found = seatsOf(cuts.map(spanOf), side, from, aspect, tall);
      // Very long balloons look like sausages, and high ones no longer like something said.
      const slim = Math.max(...cuts.map((c) => c.w / c.h)) - 3.6;
      const high = 1.25 - Math.min(...cuts.map((c) => c.w / c.h));
      const need =
        found.need * (1 + 0.1 * Math.max(0, slim) + 0.9 * Math.max(0, high));
      if (!best || need < best.need - 0.01)
        best = { need, cuts, seats: found.seats };
      yield;
    }
    return best;
  }
  let shown = 0;
  let found = yield* group(0);
  while (found && found.need > most && shown < last - 1) {
    shown++;
    found = yield* group(shown);
  }
  const { cuts } = found ?? { cuts: [] };
  const balloons: Balloon[] = [];
  for (const [i, c] of cuts.entries()) {
    const s = side[i] ?? -1;
    const outline: Outline = {
      w: c.w,
      h: c.h,
      r: Math.min(c.h * 0.44, 1.35),
      tail: s,
      tip: [0.2, 0.5],
      neck: 0.1,
      bow: c.h * 0.2,
    };
    const foil = yield* known(outline, i + 1);
    const full = foil.states[foil.states.length - 1]?.p ?? new Float32Array();
    let [left, right, bottom, top, thick] = [9, -9, 9, -9, 0];
    for (let k = 0; k < full.length; k += 3) {
      const [x, y, z] = [full[k] ?? 0, full[k + 1] ?? 0, full[k + 2] ?? 0];
      // The tail does not count, it reaches down beside the others.
      if ((foil.uv[(k / 3) * 2 + 1] ?? 0) > -c.h * 0.15) {
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
      if (Math.abs(foil.uv[(k / 3) * 2] ?? 0) < c.w * 0.24)
        bottom = Math.min(bottom, y);
      top = Math.max(top, y);
      thick = Math.max(thick, z);
    }
    const x = -c.text / 2;
    let y = c.block / 2 - (c.name ? 0.07 : 0);
    const name = c.name ? { text: c.name, x: x + 0.03, y: y - NAME } : null;
    if (name) y -= HEAD;
    const lines = c.lines.map((text, k) => ({
      text,
      x,
      y: y - c.size * LEAD * (k + 0.5) - c.size * 0.34,
    }));
    // The mouth piece is the point of the net nearest to the end of the tail.
    let [near, end] = [1e9, 0];
    for (let k = 0; k < foil.count; k++) {
      const d = Math.hypot(
        (foil.uv[k * 2] ?? 0) - s * (c.w / 2 + 0.2),
        (foil.uv[k * 2 + 1] ?? 0) + c.h / 2 + 0.6,
      );
      if (d < near) [near, end] = [d, k];
    }
    const tip = [full[end * 3] ?? 0, full[end * 3 + 1] ?? 0] as const;
    const marks: V3[] = [[tip[0] + s * 0.1, tip[1] - 0.12, 0]];
    for (let k = foil.count; k < foil.count + foil.rim; k += 9)
      marks.push([full[k * 3] ?? 0, full[k * 3 + 1] ?? 0, 0]);
    // Before they are filled they lie in a heap, the first one on top with its print up, the others on their faces.
    const lies = i === 0 ? 1 : -1;
    const long = c.h * 1.2 + 0.5;
    const floor: V3 = [
      tip[0] + s * 0.5 + scatter(i, 6) * 0.35,
      0.05 + 0.1 * (last - i),
      (lies * long) / 2 + scatter(i, 7) * 0.2,
    ];
    balloons.push({
      side: s,
      accent: marked ? messages[i]?.accent === true : i === last,
      outline,
      foil,
      size: c.size,
      lines,
      name,
      box: { left, right, bottom, top },
      thick,
      tip,
      marks,
      seat: [0, 0, 0],
      leave: 0,
      early: 0,
      floor,
      lies,
    });
    yield;
  }
  // The lowest one lies on the floor with the deepest of its creases, and the heap on top of it.
  const lowest = balloons[last];
  if (lowest) {
    const limp = lowest.foil.states[0]?.p ?? [];
    let deep = 0;
    for (let k = 2; k < limp.length; k += 3)
      deep = Math.max(deep, limp[k] ?? 0);
    deep = deep * PRESSED + (lowest.box.top - lowest.tip[1]) * 0.01;
    const up = Math.max(0, deep + 0.012 - lowest.floor[1]);
    for (const b of balloons) b.floor = add(b.floor, [0, up, 0]);
  }
  // Now that the foil has been blown up its true size is known.
  const seats = seatsOf(
    balloons.map(({ box: b }) => ({
      w: b.right - b.left,
      h: b.top - b.bottom,
      x: (b.left + b.right) / 2,
      y: (b.top + b.bottom) / 2,
    })),
    side,
    shown,
    aspect,
    tall,
  ).seats;
  balloons.forEach((b, i) => {
    b.seat = seats[i] ?? b.seat;
  });
  // Half a message in the last picture reads like a mistake. Who does not fit is gone from it.
  const roof = Math.max(
    ...balloons.slice(shown).map((b) => b.seat[1] + b.box.top),
  );
  balloons.slice(0, shown).forEach((b) => {
    b.leave = Math.max(0, roof + 4.5 - b.seat[1] - b.tip[1]);
  });
  return {
    balloons,
    shown,
    wall: -2 - Math.max(0, ...cuts.map((c) => c.h * 0.6)),
    aspect,
  };
}

type Span = { w: number; h: number; x: number; y: number };

/** About how much room a balloon will take: the foil draws in as it fills. */
const spanOf = (c: Cut): Span => ({
  w: c.w - Math.min(c.w, c.h) * 0.16 + 0.12,
  h: c.h * 0.86 + 0.24,
  x: 0,
  y: 0,
});

/** Two loose columns, one for each side. Whoever speaks later hangs lower. */
const seatsOf = (
  boxes: readonly Span[],
  side: readonly (-1 | 1)[],
  from: number,
  aspect: number,
  tall: boolean,
) => {
  const wide = (s: -1 | 1) =>
    Math.max(
      0,
      ...boxes.filter((_, i) => i >= from && side[i] === s).map((b) => b.w),
    );
  const [one, two] = [wide(-1), wide(1)];
  let best: { need: number; seats: V3[] } | null = null;
  // From one column above the other to columns side by side.
  for (let k = 0; k <= 12; k++) {
    const span = Math.max(one, two) + (Math.min(one, two) + 0.25) * (k / 12);
    const places: [number, number][] = [];
    let [high, low] = [-1e9, 1e9];
    boxes.forEach((b, i) => {
      const s = side[i] ?? -1;
      const x = s * (span / 2 - b.w / 2) + scatter(i, 1) * 0.08;
      let y = 0;
      for (let j = 0; j < i; j++) {
        const [a, p] = [boxes[j], places[j]];
        if (!a || !p) continue;
        const beside = Math.abs(p[0] - x) - (a.w + b.w) / 2;
        // The one after is always clearly lower, also where there is room beside it.
        const drop =
          beside < 0.1
            ? (a.h + b.h) / 2 + 0.06
            : a.h / 2 - b.h / 2 + Math.max(0.62 * b.h, 0.9);
        y = Math.min(y, p[1] - drop);
      }
      places.push([x, y]);
      if (i >= from) {
        high = Math.max(high, y + b.h / 2);
        // The tail of the last one reaches further down.
        low = Math.min(low, y - b.h / 2 - 0.45);
      }
    });
    const need = Math.max(
      (span + (tall ? 0.7 : 0.9)) / 0.95,
      ((high - low) / 0.94) * aspect,
    );
    // Where the height decides, the two sides move apart until they fill the width as well.
    const apart = best && need < best.need + 0.01 && span < need * 0.86;
    if (!best || need < best.need - 0.01 || apart)
      best = {
        need,
        seats: places.map(([x, y], i) => [
          x - (boxes[i]?.x ?? 0),
          y - (boxes[i]?.y ?? 0),
          scatter(i, 2) * 0.16,
        ]),
      };
  }
  return best ?? { need: 0, seats: [] };
};
