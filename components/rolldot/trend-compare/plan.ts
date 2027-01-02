import {
  axis,
  bend,
  clamp,
  hesitation,
  mix,
  type Point,
  smooth,
  thin,
  walk,
} from "./curve";

export type Box = { x: number; y: number; w: number; h: number };
/** Width of a text at type size 1, in the weight it is set in. */
export type Measure = (text: string, weight: number) => number;
export type Cap = { at: Point; angle: number; r: number; now: boolean };
export type Holder = Cap & { s: number };

/** Everything in its place, in units: a wide frame is 1080 of them high, a tall one 1080 wide. */
export interface Plan {
  vw: number;
  vh: number;
  tall: boolean;
  box: Box & {
    /** One line, or two when it is long. */
    title: string[];
    titleSize: number;
    titleY: number;
    vents: number;
    /** Where the text ends on the right. */
    end: number;
    names: [string, string];
    nameSize: number;
    nameY: number;
    /** Middle of the two lamps. */
    lamps: [number, number];
  };
  ticks: { y: number; text: string }[];
  tickX: number;
  tickSize: number;
  labels: { x: number; text: string }[];
  labelY: number;
  labelSize: number;
  x0: number;
  x1: number;
  now: Point[];
  then: Point[];
  /** Half the thickness of the two tubes. */
  thick: [number, number];
  turn: number;
  caps: Cap[];
  holders: Holder[];
  cables: Point[][];
  sign: {
    text: string;
    x: number;
    y: number;
    size: number;
    width: number;
    cap: number;
  };
  /** The housing the last cable runs into, at the end of the sign. */
  joint: Box;
}

const SIGN = 560;
const LENS = 15;

/** A cable hangs in a soft bow between two ends. */
const hang = (a: Point, b: Point, out: Point, back: Point): Point[] =>
  Array.from({ length: 61 }, (_, i): Point => {
    const t = i / 60;
    const m = 1 - t;
    const [p, q, r, s] = [m ** 3, 3 * m * m * t, 3 * m * t * t, t ** 3];
    return [
      p * a[0] + q * (a[0] + out[0]) + r * (b[0] + back[0]) + s * b[0],
      p * a[1] + q * (a[1] + out[1]) + r * (b[1] + back[1]) + s * b[1],
    ];
  });

/** The frame in units. `fit` above 1 sets everything larger, in a frame of fewer units. */
export function viewOf(aspect: number, fit: number) {
  const tall = aspect < 1.2;
  const vw = Math.max(tall ? 1080 : 1920, 1080 * aspect) / fit;
  return { tall, vw, vh: vw / aspect };
}

export function layout(input: {
  aspect: number;
  fit: number;
  current: number[];
  previous: number[];
  labels: string[];
  title: string;
  names: [string, string];
  value: string;
  tick: (v: number) => string;
  measure: Measure;
}): Plan {
  const { aspect, fit, measure } = input;
  const [current, previous] = [thin(input.current), thin(input.previous)];
  const { tall, vw, vh } = viewOf(aspect, fit);
  const roomy = smooth(1080, 1700, vh);
  const edge = tall ? 62 : 84;

  const cut = (text: string, weight: number, room: number) => {
    if (measure(text, weight) <= room) return text;
    let short = Array.from(text);
    while (short.length && measure(`${short.join("")}…`, weight) > room)
      short = short.slice(0, -1);
    return `${short.join("").trimEnd()}…`;
  };
  // The housing of the transformer grows with its title up to a limit, then the letters get smaller.
  const box = (() => {
    const h = tall ? mix(184, 236, roomy) : 214;
    const [size, small] = tall
      ? [mix(62, 76, roomy), mix(42, 46, roomy)]
      : [66, 44];
    const most = tall ? vw - 2 * edge : 900;
    const pad = 54;
    const words = measure(input.title, 600);
    const pair = input.names.map((n) => measure(n, 500));
    const lamp = LENS * 2 + 16;
    const need = Math.max(
      words * size,
      (pair[0] + pair[1]) * small + 2 * lamp + 52,
    );
    // The vents give way before the letters do.
    const grille = tall ? 190 : 156;
    const vents = need + pad + grille > most ? 0 : tall ? 5 : 4;
    const side = vents ? grille : 64;
    const w = clamp(need + pad + side, tall ? 640 : 560, most);
    const room = w - pad - side;
    const parts = input.title.split(" ");
    const lines = (at: number) => [
      parts.slice(0, at).join(" "),
      parts.slice(at).join(" "),
    ];
    const widths = parts
      .slice(1)
      .map((_, i) => Math.max(...lines(i + 1).map((t) => measure(t, 600))));
    const double = words * size * 0.76 > room && widths.length > 0;
    const title = double
      ? lines(widths.indexOf(Math.min(...widths)) + 1)
      : [input.title];
    const titleSize = clamp(
      room / Math.max(0.01, ...title.map((t) => measure(t, 600))),
      size * 0.58,
      size * (double ? 0.84 : 1),
    );
    const more = double ? titleSize * 1.12 : 0;
    const nameSize = clamp(
      (room - 2 * lamp - 52) / Math.max(pair[0] + pair[1], 0.01),
      small * 0.7,
      small,
    );
    const half = (room - 2 * lamp - 52) / 2 / nameSize;
    const fits = pair[0] + pair[1] <= half * 2 + 0.01;
    const names = input.names.map((n) => (fits ? n : cut(n, 500, half))) as [
      string,
      string,
    ];
    const [x, y] = [edge, tall ? mix(46, 150, roomy) : 70];
    const first = x + pad + LENS + 2;
    return {
      ...{ x, y, w, h: h + more, names, nameSize, titleSize, vents },
      title: title.map((t) => cut(t, 600, room / titleSize)),
      end: x + w - side,
      titleY: y + h * (double ? 0.38 : 0.44),
      nameY: y + more + h * 0.77,
      lamps: [first, first + lamp + measure(names[0], 500) * nameSize + 52] as [
        number,
        number,
      ],
    };
  })();

  const all = [...current, ...previous];
  const texts = axis(all, 0, 1).ticks.map(input.tick);
  const widest = Math.max(...texts.map((t) => measure(t, 600)));
  const tickSize = Math.min(tall ? 40 : 42, (tall ? 170 : 220) / widest);
  const tickRoom = widest * tickSize;
  const x0 = tall ? 152 : 204;
  const x1 = vw - (tall ? 40 : 56) - tickRoom - (tall ? 132 : 166);
  const count = Math.max(current.length, previous.length);
  const slim = clamp(
    3.5 + ((x1 - x0) / (count - 1)) * 0.2,
    4.5,
    tall ? 12.5 : 13.5,
  );
  const thick: [number, number] = [slim, slim * 0.86];

  const spread = (x1 - x0) / Math.max(1, input.labels.length - 1);
  const longest = Math.max(0.01, ...input.labels.map((l) => measure(l, 600)));
  const labelSize = clamp((spread * 0.84) / longest, 28, tall ? 40 : 42);
  const every = Math.ceil((longest * labelSize) / (spread * 0.96) - 0.001) || 1;
  const labels = input.labels.flatMap((text, i) =>
    i % every || !text
      ? []
      : [
          {
            text,
            x: input.labels.length === 1 ? (x0 + x1) / 2 : x0 + spread * i,
          },
        ],
  );

  const wide = measure(input.value, SIGN) + 0.02;
  const capital = 0.7;
  const draw = (top: number, bottom: number) => {
    const scale = axis(all, top, bottom);
    // Whole steps between two values, so every one of them is a point of the line.
    const steps = (count - 1) * Math.max(4, Math.ceil(480 / (count - 1)));
    // With many points, or a steep end, the tube lies down toward its caps. So two of them fit
    // above each other, and none reaches into the row of labels.
    const at = (values: number[]) => {
      const heights = values.map(scale.y);
      const n = values.length - 1;
      const part = (x1 - x0) / n;
      const steep =
        Math.max(
          Math.abs(heights[1] - heights[0]),
          Math.abs(heights[n] - heights[n - 1]),
        ) / part;
      const flat =
        n > 1 ? Math.max(smooth(300, 170, part), smooth(0.3, 0.8, steep)) : 0;
      const f = bend(heights, x1 - x0, flat);
      return {
        flat,
        y: Array.from({ length: steps + 1 }, (_, i) => f(i / steps)),
      };
    };
    const [{ y: a, flat }, { y: b, flat: flatter }] = [
      at(current),
      at(previous),
    ];
    const across = (y: number[], lead: number) => {
      const line = y.map((v, i): Point => [x0 + ((x1 - x0) * i) / steps, v]);
      const d = lead / ((x1 - x0) / steps);
      const first: Point = [x0 - lead, y[0] - (y[1] - y[0]) * d];
      const last: Point = [x1 + lead, y[steps] + (y[steps] - y[steps - 1]) * d];
      return d ? [first, ...line, last] : line;
    };
    // Two tubes cannot hang in the same place. Where the lines run together, the older one sits half a tube lower.
    const reach = Math.ceil((steps * 80) / (x1 - x0));
    const sums = [0];
    for (let i = 0; i <= steps; i++) sums.push(sums[i] + Math.abs(a[i] - b[i]));
    const lower = b.map((v, i) => {
      const [from, to] = [Math.max(0, i - reach), Math.min(steps, i + reach)];
      const gap = (sums[to + 1] - sums[from]) / (to - from + 1);
      return v + thick[0] * 1.1 * smooth(thick[0] * 1.1, thick[0] * 0.2, gap);
    });
    const [now, then] = [across(a, 18 * flat), across(lower, 18 * flatter)];
    const turn = hesitation(
      (p) => b[Math.round(p * steps)] - a[Math.round(p * steps)],
      (bottom - top) * 0.09,
    );
    const caps = [now, then].flatMap((line, j) =>
      [true, false].map((start): Cap => {
        const end = line.length - 1;
        const [p, q] = start ? [line[1], line[0]] : [line[end - 1], line[end]];
        return {
          at: q,
          angle: Math.atan2(q[1] - p[1], q[0] - p[0]),
          r: thick[j] * 1.45,
          now: j === 0,
        };
      }),
    );
    return { scale, now, then, turn, caps, top };
  };
  type Drawn = ReturnType<typeof draw>;
  const tip = ({ at, angle }: Cap, far = 62): Point => [
    at[0] + Math.cos(angle) * far,
    at[1] + Math.sin(angle) * far,
  ];
  const free = ({ x, y, w, h }: Box, drawn: Drawn, air: number) =>
    [...drawn.now, ...drawn.then, ...drawn.caps.map((c) => tip(c))].every(
      ([a, b]) =>
        a < x - air || a > x + w + air || b < y - air || b > y + h + air,
    );
  /** The ground a sign covers, from the top of its letters to the tail of a comma. */
  const ground = (x: number, y: number, size: number): Box => ({
    ...{ x, y: y - size * capital * 1.1, w: wide * size + 40 },
    h: size * (capital * 1.1 + 0.17),
  });

  let drawn: Drawn;
  let sign: { x: number; y: number; size: number };
  let bottom: number;
  const header = (x1 + 22 - box.x - box.w - 76) / wide;
  if (tall) {
    const size = Math.min(mix(196, 236, roomy), (vw - 2 * 84 - 34) / wide);
    const y = vh - mix(66, 262, roomy);
    sign = { x: (vw - 34 - wide * size) / 2, y, size };
    bottom =
      y - size * capital * 1.1 - mix(44, 96, roomy) - (labels.length ? 84 : 20);
    drawn = draw(box.y + box.h + mix(66, 150, roomy), bottom);
  } else {
    bottom = vh - (labels.length ? 162 : 108);
    const right = x1 + 22;
    const clear = { ...box, h: box.h + 46 };
    const full = Math.min(236, 1250 / wide);
    const search = () => {
      // First the corner below the end of the line, then the one above it.
      for (const share of [1, 0.9, 0.8, 0.7, 0.6])
        for (const y of [bottom - 14, 70 + full * share * capital]) {
          const size = full * share;
          const spot = { x: right - wide * size, y, size };
          const own = ground(spot.x, spot.y, size);
          const apart =
            own.x > box.x + box.w + 40 || own.y > box.y + box.h + 30;
          if (apart && free(own, drawn, thick[0] + 26)) return spot;
        }
      return null;
    };
    const high = draw(146, bottom);
    drawn = high;
    const corner = free(clear, drawn, thick[0] + 14) ? search() : null;
    let spot = corner;
    if (!spot || spot.size < full * 0.8) {
      // No corner has room: the sign gets the row of the transformer, and the chart moves below both.
      drawn = draw(box.y + box.h + 106, bottom);
      spot = search();
      const size = Math.min(full, header);
      if (size < 150 && (!spot || spot.size < 150) && fit <= 1) {
        // A very long number gets the whole width, under the chart.
        const size = Math.min(190, (right - 84) / wide);
        spot = { x: right - wide * size, y: vh - 74, size };
        bottom = spot.y - size * capital * 1.1 - (labels.length ? 126 : 62);
        drawn = draw(box.y + box.h + 66, bottom);
      } else if (!spot || spot.size < size)
        spot = {
          ...{ x: right - wide * size, size },
          y: box.y + box.h / 2 + (size * capital) / 2,
        };
      if (corner && corner.size >= spot.size)
        [spot, drawn, bottom] = [
          corner,
          high,
          vh - (labels.length ? 162 : 108),
        ];
    }
    sign = spot;
  }
  const { scale, now, then, turn, caps, top } = drawn;
  const width = wide * sign.size;
  const cap = sign.size * capital;
  const joint: Box = {
    ...{ x: sign.x + width + 20, w: 28 },
    ...{ y: sign.y - cap * 0.73 - 20, h: cap * 0.46 + 40 },
  };

  // From the transformer to both tubes, then from the end of the new one to the sign.
  const [start, end, old, oldEnd] = caps;
  const plugs = [box.x + 62, box.x + 124];
  const feed = (c: Cap, x: number) => {
    const to = tip(c);
    const from: Point = [x, box.y + box.h];
    const drop = to[1] - from[1];
    return hang(
      from,
      to,
      [0, Math.max(40, drop * 0.55)],
      [
        Math.cos(c.angle) * 62 - 8,
        Math.sin(c.angle) * 62 + Math.min(40, drop * 0.1),
      ],
    );
  };
  const lowFirst = start.at[1] > old.at[1];
  const below = joint.y > end.at[1];
  // The tube that is farther from the housing takes the way around the other one.
  const wrap = (c: Cap, other: Cap) => {
    const outer = below === c.at[1] < other.at[1];
    const from = tip(c);
    const away: Point = [Math.cos(c.angle) * 54, Math.sin(c.angle) * 54];
    if (!tall) {
      const side: Point = outer
        ? [joint.x + joint.w - 2, joint.y + joint.h / 2]
        : [joint.x + joint.w / 2, joint.y + (below ? 2 : joint.h - 2)];
      const rise = below ? -1 : 1;
      return outer
        ? hang(from, side, [away[0] + 10, away[1]], [60, 40 * rise])
        : hang(
            from,
            side,
            [away[0] - 6, away[1] - 20 * rise],
            [0, Math.max(60, Math.abs(side[1] - from[1]) * 0.5) * rise],
          );
    }
    // Down between the tube and the numbers of the axis, then over to the housing.
    const knee: Point = [x1 + (outer ? 112 : 94), bottom + 26];
    const side: Point = [joint.x + joint.w / 2 + (outer ? 7 : -7), joint.y + 3];
    return [
      ...hang(
        from,
        knee,
        [away[0] * 0.5, away[1] * 0.5],
        [0, -Math.max(60, (knee[1] - from[1]) * 0.5)],
      ),
      ...hang(
        knee,
        side,
        [0, (side[1] - knee[1]) * 0.55],
        [0, -(side[1] - knee[1]) * 0.55],
      ).slice(1),
    ];
  };

  const holders = [now, then].flatMap((line, j) => {
    const steps = walk(line, 1);
    const long = steps.length;
    return [0.1, 0.345, 0.615, 0.885].map((share): Holder => {
      const s = Math.round(long * (share + j * 0.04));
      const p = steps[Math.min(long - 1, s)];
      return {
        at: [p.x, p.y],
        angle: Math.atan2(p.ty, p.tx),
        r: thick[j],
        now: j === 0,
        s,
      };
    });
  });
  return {
    ...{
      vw,
      vh,
      tall,
      box,
      tickSize,
      labels,
      labelSize,
      x0,
      x1,
      now,
      then,
      thick,
    },
    ...{ turn, caps, holders, joint },
    ticks: scale.ticks
      .map((v) => ({ y: scale.y(v), text: input.tick(v) }))
      .filter(
        (_, i, { length }) =>
          i % Math.ceil((tickSize * 1.7 * (length - 1)) / (bottom - top)) === 0,
      ),
    tickX: vw - (tall ? 40 : 56) - tickRoom,
    labelY: bottom + (tall ? 56 : 68),
    cables: [
      feed(start, plugs[lowFirst ? 0 : 1]),
      feed(old, plugs[lowFirst ? 1 : 0]),
      wrap(end, oldEnd),
      wrap(oldEnd, end),
    ],
    sign: { ...sign, text: input.value, width, cap },
  };
}

/** What burns at one moment. `k` runs from 0 to 105 while the line is drawn, whatever its duration. */
export interface Light {
  lamp: number;
  /** How far the housing jolts when the relay closes. */
  jolt: number;
  /** Length of glass that burns, and how bright. */
  reach: number;
  gain: number;
  /** One value for every character of the sign. */
  sign: number[];
}

/** When the light stops in front of the other line, and when it breaks away. */
export const pause = (turn: number) => {
  const from = 38 + 14 * turn;
  return [from, from + 13] as const;
};
const THROUGH = 82;

export function light(
  k: number,
  long: number,
  turnAt: number,
  turn: number,
  signs: number,
): Light {
  const [stall, go] = pause(turn);
  const beat = (from: number, to: number) =>
    k < from || k >= to
      ? 0
      : Math.sin((Math.PI * (k - from + 0.35)) / (to - from + 0.35)) ** 0.5;
  let reach = 0;
  let gain = 0;
  if (k < 25) {
    // Twice it only flashes at the electrode.
    const [first, second] = [beat(14.5, 17.5), beat(20, 23)];
    reach = first ? 34 : 96;
    gain = 0.55 * first + 0.85 * second;
  } else if (k < stall) {
    const t = (k - 25) / (stall - 25);
    reach = mix(70, turnAt, 1 - (1 - t) ** 1.7);
    gain = mix(0.55, 1, smooth(25, 28, k));
  } else if (k < go) {
    // It trembles, loses ground, and for a moment it looks as if it would go out.
    const t = (k - stall) / (go - stall);
    const nerves = smooth(0, 0.16, t) * smooth(1, 0.72, t);
    const back = smooth(0.34, 0.62, t) * smooth(1, 0.84, t);
    reach =
      turnAt +
      nerves * (5 * Math.sin(k * 2.7) + 3 * Math.sin(k * 4.3 + 1)) -
      back * Math.min(110, turnAt * 0.4);
    gain = 1 - 0.58 * back - 0.05 * nerves * (1 + Math.sin(k * 3.4));
  } else {
    const t = clamp((k - go) / (THROUGH - go));
    reach = mix(turnAt, long, t ** 1.75);
    gain = 1;
  }
  const late = signs > 3 ? Math.floor(signs * 0.58) : -1;
  return {
    lamp: k < 4 ? 0 : 1,
    jolt: k < 4 ? 0 : Math.exp(-(k - 4) / 1.3) * Math.cos((k - 4) * 2.2),
    reach: Math.min(long, Math.max(0, reach)),
    gain,
    sign: Array.from({ length: signs }, (_, i) => {
      const on = 84.5 + (11.5 * i) / Math.max(1, signs - 1);
      if (i !== late)
        return 0.3 * smooth(on, on + 0.6, k) + 0.7 * smooth(on + 1, on + 2, k);
      // One of them needs a second try.
      return (
        0.42 * smooth(on, on + 0.6, k) * smooth(on + 2.6, on + 1.4, k) +
        0.1 * smooth(on + 1.6, on + 2.6, k) * smooth(103, 102, k) +
        smooth(101.6, 103.4, k)
      );
    }),
  };
}

export interface Camera {
  x: number;
  y: number;
  /** 1 shows the whole frame. */
  zoom: number;
  /** Degrees. */
  roll: number;
  turn: number;
}

/** Along the current: from the lamp down the cable, with the tip of the light, and out to the whole wall. */
export function camera(
  k: number,
  plan: Plan,
  headAt: (k: number) => Point,
  calm: number,
): Camera {
  const { vw, vh, box, cables, tall, turn } = plan;
  const [stall, go] = pause(turn);
  const near = (v: number) => vw / v;
  const wide = tall ? 1 : 1.18;
  // At first the whole title is in the picture.
  const first = clamp(box.end - box.x + 150, 600 * wide, vw);
  const look = (t: number): Point => {
    const lamp: Point = [box.x - 76 + first / 2, box.nameY - 26];
    const cable = cables[0];
    const begin: Point = [plan.now[0][0] + 140, plan.now[0][1] - 20];
    if (t < 17) {
      const s = smooth(4.5, 17, t);
      const at = cable[Math.round(s * (cable.length - 1))];
      const along: Point = [
        mix(at[0] + 120, begin[0], s ** 2),
        mix(at[1], begin[1], s ** 2),
      ];
      const leave = smooth(3.5, 9, t);
      return [mix(lamp[0], along[0], leave), mix(lamp[1], along[1], leave)];
    }
    const head = headAt(Math.max(t, 25));
    const follow = smooth(22, 29, t);
    return [
      mix(begin[0], head[0] + 46, follow),
      mix(begin[1], head[1] + 6, follow),
    ];
  };
  // The camera is heavier than the light, and lets go of it when it shoots away.
  const along = k < go ? k : go + 9 * (1 - Math.exp((go - k) / 9));
  let [x, y, sum] = [0, 0, 0];
  for (let i = -4; i <= 4; i++) {
    const w = 1 - (i / 5) ** 2;
    const [a, b] = look(along + i * 0.9);
    [x, y, sum] = [x + a * w, y + b * w, sum + w];
  }
  const closer = Math.log(
    mix(
      // On its way down the cable it takes a step back, so the eye can follow.
      mix(
        mix(
          near(first),
          near(tall ? Math.min(vw, 860) : 1250),
          smooth(3, 10, k),
        ),
        near(560 * wide),
        smooth(9, 20, k),
      ),
      mix(near(660 * wide), near(520 * wide), smooth(stall, go - 1, k)),
      smooth(25, 33, k),
    ),
  );
  const t = clamp((k - go + 1.5) / (89 - go));
  const out = t ** 3 * (10 + t * (-15 + 6 * t));
  // The end is still, apart from a last slow step closer.
  const drift = 0.008 * (1 - Math.exp(-Math.max(0, calm) / 50));
  return {
    x: mix(x / sum, vw / 2, out),
    y: mix(y / sum, vh / 2, out),
    zoom: Math.exp(mix(closer, 0, out)) * (1 + drift),
    roll: -3.2 * (1 - out) * smooth(8, 20, k),
    turn: 8 * (1 - out) * smooth(8, 20, k),
  };
}
