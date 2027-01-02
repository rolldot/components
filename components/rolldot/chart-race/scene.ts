import { graphemes } from "./check";
import type { Lens, Part, Shot } from "./film";
import {
  basis,
  chain,
  clamp,
  dot,
  linear,
  luminance,
  type M4,
  mix,
  mix3,
  move,
  size3,
  smooth,
  sub,
  turnX,
  turnY,
  turnZ,
  type V3,
} from "./math";
import { box, circle, type Mesh, ring, sheet, strip, tube } from "./mesh";
import type { Press, Print } from "./press";
import { type ChartRaceSeries, RACE, type Race, START, ticksFor } from "./race";

const CORE = 0.09;
/** The cloth ends under a clamp just before zero, so there is colour only where there is a value. */
const TAIL = 0.17;
const STEEL = "#D2D1CE";

export type Look = {
  floor: V3;
  line: V3;
  print: V3;
  board: V3;
  ink: V3;
  dark: V3;
  pale: V3;
  steel: V3;
  tones: V3[];
  year: V3;
  lamp: V3;
  room: Pick<Shot["room"], "sky" | "side" | "floor">;
};

/** The greys of all others, from the second place at the end down to the last. The middle of the scale stays free: neither black nor white reads on it. */
const GREYS = {
  light: [
    "#232220",
    "#454340",
    "#A19F9B",
    "#BDBBB7",
    "#D3D1CD",
    "#E4E2DE",
    "#F1EFEB",
  ],
  dark: [
    "#F1EFEB",
    "#D3D1CD",
    "#B4B2AE",
    "#9C9A96",
    "#5B5956",
    "#474542",
    "#363432",
  ],
};
export const lookOf = (
  theme: "light" | "dark",
  accent: string,
  background: string | undefined,
  series: readonly ChartRaceSeries[],
  race: Race,
  highlight: number,
): Look => {
  const light = theme === "light";
  const others = race.final.filter((i) => i !== highlight);
  const greys = GREYS[theme];
  return {
    floor: linear(background ?? (light ? "#B2B0AC" : "#2B2A28")),
    line: linear(light ? "#8B8985" : "#4C4A47"),
    print: linear(light ? "#141312" : "#F4F2EE"),
    board: linear("#F3F2EE"),
    ink: linear("#141312"),
    dark: linear(light ? "#191817" : "#0F0E0E"),
    pale: linear("#F3F2EE"),
    steel: linear(STEEL),
    year: linear(light ? "#F0EFEB" : "#E8E6E1"),
    tones: series.map((s, i) => {
      if (s.color) return linear(s.color);
      if (i === highlight) return linear(accent);
      const k = others.indexOf(i);
      return linear(
        greys[
          Math.round((k * (greys.length - 1)) / Math.max(1, others.length - 1))
        ] ?? "#888888",
      );
    }),
    lamp: light ? [2.15, 2.14, 2.09] : [2.3, 2.28, 2.22],
    room: light
      ? {
          sky: [0.42, 0.42, 0.42],
          side: [0.24, 0.24, 0.24],
          floor: [0.12, 0.12, 0.12],
        }
      : {
          sky: [0.3, 0.3, 0.3],
          side: [0.15, 0.15, 0.15],
          floor: [0.06, 0.06, 0.06],
        },
  };
};

export type Scene = {
  meshes: Record<string, Mesh>;
  cloth: V3;
  /** Length of the largest value. */
  long: number;
  lens: (seconds: number) => Lens;
  /** The same scene in other colours. They may change from frame to frame: nothing is built or printed again. */
  dressed: (look: Look) => Dressed;
};
export type Dressed = {
  /** The bodies at a moment. `shown` is the moment whose figures stand on the signs: one frame shows one figure, however long the shutter is open. */
  parts: (seconds: number, shown?: number) => Part[];
  shot: (seconds: number) => Omit<Shot, "parts" | "moving">;
};

export type Words = {
  title: string;
  period: string;
  times: readonly string[];
  names: readonly string[];
  write: (v: number, short?: boolean) => string;
};

/** Height of a printed line for every unit of cap height: room for what hangs below it. */
const LINE = 1.72;

export const sceneOf = (
  race: Race,
  words: Words,
  press: Press,
  aspect: number,
): Scene => {
  const n = race.count;
  /** In a tall picture the name stands on the sign, above the figure. */
  const tall = aspect < 1.25;
  // Six runners and the one of the time fill the picture. With more or fewer of them they get narrower or wider.
  const f = clamp(7 / (n + 1), 0.72, 1.3);
  const pitch =
    (tall ? mix(1.86, 1.55, clamp((aspect - 0.5625) / 0.4375)) : 1.06) * f;
  const wide = pitch - 0.1 * f;
  const half = wide / 2;
  /** What stands on the signs of a tall picture gets smaller where the lanes are narrower. */
  const g = tall ? pitch / 1.86 : f;
  const lane = (k: number) => (n / 2 - k) * pitch;

  /* What stands on the signs decides how wide they are. */
  const cell = tall ? 0.8 * g : 0.73 * f;
  const known = new Map<string, string[]>();
  /** The signs of a figure. The unit around it may be an emoji made of several code points. */
  const signsOf = (text: string) => {
    const signs = known.get(text) ?? graphemes(text);
    known.set(text, signs);
    return signs;
  };
  const spread = (text: string) =>
    signsOf(text).reduce((w, sign) => w + press.glyph(sign).wide, 0);
  // Every sign a figure may need is printed, also one that only comes up between the moments looked at here.
  spread("0123456789.,KMBT");
  let widest = 0;
  for (let k = 0; k <= race.points * 12; k++)
    for (let i = 0; i < n; i++)
      widest = Math.max(widest, spread(words.write(race.value(i, k / 12))));
  const signs = Math.min(cell, (tall ? 3 * g : 3.3 * f) / widest);
  const sign = {
    w: Math.max(tall ? 2.25 * g : 1.5 * f, widest * signs + 0.24 * f),
    h: tall ? 1.56 * g : 0.9 * f,
  };
  const nameCap = tall ? 0.29 * g : 0.4 * f;
  const nameWide = words.names.map((t) => press.width(t));
  const plateW = tall
    ? 0
    : clamp(Math.max(...nameWide) * nameCap + 0.36, 1.6 * f, 3.4);
  /** The plate keeps clear of a full roll at zero. */
  const off = 0.42;
  const left = tall ? -TAIL - 0.03 : -off - plateW;
  const long = tall
    ? Math.max(
        2.8,
        ((n + 1) * pitch + 2.1) * 0.93 * aspect -
          1.3 -
          sign.w -
          clamp((aspect - 0.5625) / 0.4375) * 0.9,
      )
    : clamp(11.8 - plateW - sign.w, 5, 7.2);
  const total = long * 1.05;
  const full = 0.38 * clamp(f, 0.8, 1.1);
  const thick = (Math.PI * (full * full - CORE * CORE)) / total;
  const radiusAt = (x: number) =>
    Math.sqrt(CORE * CORE + (Math.max(0, total - x) * thick) / Math.PI);
  const xOf = (v: number) => (v / race.max) * long;

  /* Prints. */
  const plates = words.names.map((text, i) => {
    const room = tall ? sign.w - 0.34 * f : plateW - 0.34;
    const cap = Math.min(nameCap, room / (nameWide[i] ?? 1));
    return tall
      ? press.page(0, Math.max(sign.w, cap * 5), [
          { text, cap, x: -sign.w / 2 + 0.17 * f, hold: "left" },
        ])
      : press.page(0, plateW, [
          { text, cap, x: -plateW / 2 + 0.17, hold: "left" },
        ]);
  });
  const signW = Math.max(sign.w * (tall ? 1 : 0.78), 1.6 * f);
  const timeCap = Math.min(
    ...words.times.map((t) =>
      Math.min(tall ? 0.52 * g : 0.44 * f, (signW - 0.34 * f) / press.width(t)),
    ),
  );
  const timeSigns = words.times.map((text) =>
    press.page(0, Math.max(signW, timeCap * 5), [{ text, cap: timeCap }]),
  );
  const markCap = Math.min(
    (tall ? 0.15 : 0.132) * Math.max(f, 0.85),
    1.25 / Math.max(...words.times.map((t) => press.width(t, true))),
  );
  const marks = words.times.map((text) => {
    const w = press.width(text, true) * markCap;
    return {
      w,
      print: press.page(1, Math.max(w * 1.08, markCap * 1.8), [
        { text, cap: markCap, mono: true },
      ]),
    };
  });
  const markWide = Math.max(...marks.map((m) => m.w));
  const seam = press.seam(
    wide * 1.02,
    tall ? 0.03 : 0.026,
    tall ? 0.1 : 0.068,
    tall ? 0.165 : 0.108,
  );
  const period = words.period
    ? press.page(0, tall ? Math.max(sign.w, 1.5 * f) : plateW, [
        {
          text: words.period,
          cap: Math.min(
            nameCap,
            (tall ? sign.w - 0.34 * f : plateW - 0.34) /
              press.width(words.period),
          ),
          x: tall ? -signW / 2 + 0.17 * f : -plateW / 2 + 0.17,
          hold: "left",
        },
      ])
    : null;
  const every = Math.ceil((markWide * 1.35 * race.points) / long);

  /* The title and the scale lie on the floor above the first runner. */
  const top = lane(0) + pitch / 2;
  const span = long + sign.w + 0.4 - left;
  const titleLines = (() => {
    const cap = tall ? 0.5 : 0.46;
    if (!words.title) return { cap, lines: [] as string[] };
    const one = press.width(words.title) * cap;
    const parts = words.title.split(" ");
    if (one <= span * 0.96 || parts.length < 2)
      return {
        cap: Math.min(cap, (span * 0.96 * cap) / one),
        lines: [words.title],
      };
    let best = { w: Number.POSITIVE_INFINITY, lines: [words.title] };
    for (let k = 1; k < parts.length; k++) {
      const lines = [parts.slice(0, k).join(" "), parts.slice(k).join(" ")];
      const w = Math.max(...lines.map((l) => press.width(l)));
      if (w < best.w) best = { w, lines };
    }
    return { cap: Math.min(cap, (span * 0.96) / best.w), lines: best.lines };
  })();
  const scaleY = top + (tall ? 0.3 : 0.38);
  const titleY = scaleY + (tall ? 0.4 : 0.36) + titleLines.cap / 2;
  const titleTop =
    titleY +
    titleLines.cap / 2 +
    (titleLines.lines.length - 1) * titleLines.cap * LINE;
  const titles = titleLines.lines.map((text, k) => ({
    y: titleY + (titleLines.lines.length - 1 - k) * titleLines.cap * LINE,
    wide: press.width(text) * titleLines.cap + 0.3,
    print: press.page(0, Math.max(span, titleLines.cap * 6), [
      {
        text,
        cap: titleLines.cap,
        x: -Math.max(span, titleLines.cap * 6) / 2 + 0.02,
        hold: "left",
      },
    ]),
  }));
  const ticks = ticksFor(race.max, tall ? 3.2 : 6).map((v) => {
    const text = words.write(v, true);
    const w = press.width(text, true) * 0.15;
    return {
      x: xOf(v),
      w,
      print: press.page(1, Math.max(w * 1.08, 0.3), [
        { text, cap: 0.15, mono: true },
      ]),
    };
  });

  const meshes: Record<string, Mesh> = {
    ground: sheet(90, 70),
    tile: sheet(1, 1),
    felt: strip(wide, thick, (full - CORE) / thick),
    clamp: box(0.15, wide + 0.05, 0.06, 0.012),
    bolt: ring(circle(0.05, 6), circle(0.024, 6), 0.04, 0.007),
    axle: tube(0.042, -half - 0.09, half + 0.09, 0.008, 24),
    rail: tube(0.032, -half - 0.08, half + 0.08, 0.006, 16),
    clip: box(0.17, 0.13, 0.03, 0.008),
    strap: box(0.38, 0.11, 0.025, 0.007),
    arm: box(1, 0.035, 0.035, 0.008),
    sign: box(sign.w, sign.h, 0.075, 0.018),
    time: box(signW, sign.h, 0.075, 0.018),
    plate: box(Math.max(plateW, 0.1), sign.h, 0.075, 0.018),
  };
  const across: M4 = new Float32Array([
    0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1,
  ]);
  /** How high a runner has to go to clear the roll and the sign of the one below it. */
  const clear = (below: number) => Math.max(2 * radiusAt(below), 0.46) + 0.1;

  const dress = (look: Look): Dressed["parts"] => {
    const steel = { colour: look.steel, metal: 1, rough: 0.3 };
    const enamel = { rough: 0.45, grain: [0.012, 2.4] as const };
    const floor = {
      colour: look.floor,
      rough: 0.7,
      grain: [0.045, 0.9] as const,
    };
    const fixed: Part[] = [
      { mesh: "ground", at: move(4, 0, 0), ...floor },
      // The slot all clamps run in.
      {
        mesh: "tile",
        tiny: true,
        at: chain(
          move(-0.1, (lane(0) + lane(n)) / 2, 0.001),
          size3(0.07, (n + 1) * pitch + 0.24),
        ),
        colour: mix3(look.floor, look.ink, 0.75),
        rough: 0.5,
      },
      ...ticks.flatMap((t, k): Part[] => [
        ...(k
          ? [
              {
                mesh: "tile",
                tiny: true,
                at: chain(
                  move(
                    t.x,
                    (top + 0.1 + lane(n) - pitch / 2 - 0.2) / 2,
                    0.0012,
                  ),
                  size3(0.02, (n + 1) * pitch + 0.3),
                ),
                colour: look.line,
                rough: 0.6,
              },
            ]
          : []),
        {
          mesh: "tile",
          tiny: true,
          at: chain(
            move(t.x + (k ? 0 : t.w / 2 - 0.05), scaleY, 0.0016),
            size3(t.w * 1.08, 0.24),
          ),
          ...floor,
          ink: look.print,
          print: t.print,
        },
      ]),
      ...titles.map(
        (t): Part => ({
          mesh: "tile",
          tiny: true,
          at: chain(
            move(left + t.wide / 2, t.y, 0.0018),
            size3(t.wide, titleLines.cap * LINE),
          ),
          ...floor,
          ink: look.print,
          print: { ...t.print, at: [t.print.half[0] - t.wide / 2, 0] },
        }),
      ),
    ];

    const figure = (
      parts: Part[],
      o: M4,
      text: string,
      y: number,
      high: number,
    ) => {
      let x = -(spread(text) * signs) / 2;
      for (const s of signsOf(text)) {
        const g = press.glyph(s);
        const w = g.wide * signs;
        if (s !== " ")
          parts.push({
            mesh: "tile",
            tiny: true,
            at: chain(o, move(x + w / 2, y, 0.0415), size3(w, high)),
            colour: look.board,
            ink: look.ink,
            rough: 0.45,
            print: { sheet: 1, page: g.page, half: [signs / 2, signs / 2] },
          });
        x += w;
      }
    };

    type Lay = {
      y: number;
      turn: number;
      base: number;
      tip: number;
      long: number;
      tone: V3;
      seams: { x: number; k: number }[];
    };
    /** One runner with all that is fixed to it. Returns where its sign stands. */
    const lay = (parts: Part[], o: Lay, w: number) => {
      const radius = radiusAt(o.long);
      const lie = chain(move(0, o.y, o.base), turnZ(o.turn));
      const flex = [0, Math.max(0.5, o.long), 0, o.tip - o.base] as const;
      const felt = {
        colour: o.tone,
        core: o.tone,
        rough: 0.95,
        fuzz: 0.5,
        grain: [0.22, 1.5, 2] as const,
        flex,
      };
      parts.push({
        mesh: "felt",
        at: lie,
        cloth: [o.long, total - o.long],
        ...felt,
      });
      parts.push({
        mesh: "clamp",
        at: chain(lie, move(-0.1, 0, thick + 0.026)),
        ...steel,
      });
      for (const s of [-1, 1])
        parts.push({
          mesh: "bolt",
          tiny: true,
          at: chain(lie, move(-0.1, s * half * 0.72, thick + 0.074)),
          ...steel,
        });
      const ink = luminance(o.tone) < 0.22 ? look.pale : look.ink;
      let free = 0;
      for (const { x, k } of o.seams) {
        if (x > o.long - 0.02 || x < 0.06) continue;
        const m = marks[k];
        parts.push({
          mesh: "tile",
          tiny: true,
          at: chain(
            lie,
            move(x, 0, thick * 0.965 + 0.0016),
            size3(0.05, wide * 0.94),
          ),
          ink,
          print: seam,
          ...felt,
        });
        if (m && x - free > m.w + 0.16)
          parts.push({
            mesh: "tile",
            tiny: true,
            at: chain(
              lie,
              move(
                x - m.w / 2 - 0.06,
                half - markCap * 0.5 - 0.1 * f,
                thick * 0.965 + 0.002,
              ),
              size3(m.w * 1.06, markCap * LINE),
            ),
            ink,
            print: m.print,
            ...felt,
          });
        free = Math.max(free, x);
      }
      const hub = chain(lie, move(o.long, 0, radius + o.tip - o.base));
      parts.push({ mesh: "axle", at: chain(hub, across), ...steel });
      // A yoke holds the roll by its axle and carries the sign ahead of it.
      const reach = radius + 0.19;
      const rise = radius - 0.3;
      const down = Math.atan2(rise, reach);
      const far = Math.hypot(reach, rise);
      for (const s of [-1, 1])
        parts.push({
          mesh: "arm",
          at: chain(
            hub,
            move(0, s * (half + 0.05), 0),
            turnY(down),
            move(far / 2, 0, 0),
            size3(far),
          ),
          ...steel,
        });
      const front = chain(hub, turnY(down), move(far, 0, 0), turnY(-down));
      parts.push({ mesh: "rail", at: chain(front, across), ...steel });
      const tip = chain(front, turnX(0.2), move(0.07 + w / 2, 0, 0.02));
      for (const s of [-1, 1])
        parts.push({
          mesh: "clip",
          tiny: true,
          at: chain(tip, move(-w / 2 + 0.02, s * sign.h * 0.3, 0.045)),
          ...steel,
        });
      return { lie, tip };
    };
    const plate = (
      parts: Part[],
      lie: M4,
      colour: V3,
      ink: V3,
      print: Print,
    ) => {
      const at = chain(lie, move(-off - plateW / 2, 0, 0.09));
      parts.push({
        mesh: "plate",
        at,
        colour,
        core: colour,
        ink,
        print,
        ...enamel,
        rough: 0.75,
      });
      for (const s of [-1, 1])
        parts.push({
          mesh: "strap",
          tiny: true,
          at: chain(at, move(plateW / 2 + 0.115, s * half * 0.6, 0.05)),
          ...steel,
        });
    };

    const parts = (seconds: number, shown = seconds): Part[] => {
      const out = [...fixed];
      const now = race.at(seconds);
      const told = race.at(shown);
      const done = Math.floor(now + 1e-6);
      const list = race.standings(seconds);
      list.forEach((s, i) => {
        const x = xOf(s.value);
        const [tail, front] = [lane(s.place), lane(s.front)];
        const under = list[s.over];
        const tip = under ? clear(xOf(under.value)) * s.up : 0;
        // A short runner is raised as a whole, a long one mostly at its front.
        const base = mix(tip, 0.36 * s.up, smooth(clamp((x - 1) / 1.6)));
        const turn = clamp((front - tail) / Math.max(4, x - left), -0.05, 0.05);
        const o = lay(
          out,
          {
            y: (tail + front) / 2 - (turn * (x + left)) / 2,
            turn,
            base,
            tip: Math.max(base, tip),
            // Turned a little, it still ends exactly at its value.
            long: x / Math.cos(turn),
            tone: look.tones[i] ?? look.pale,
            seams: Array.from(
              { length: Math.min(done, race.points) },
              (_, k) => ({ x: xOf(race.value(i, k + 1)), k }),
            ),
          },
          sign.w,
        );
        out.push({
          mesh: "sign",
          at: o.tip,
          colour: look.board,
          core: look.board,
          ink: look.ink,
          print: tall
            ? { ...(plates[i] as Print), at: [0, 0.44 * g] }
            : undefined,
          ...enamel,
        });
        figure(
          out,
          o.tip,
          words.write(race.value(i, told)),
          tall ? -0.26 * g : 0,
          tall ? 0.8 * g : sign.h - 0.045,
        );
        if (!tall) plate(out, o.lie, look.board, look.ink, plates[i] as Print);
      });
      // The time rolls out as well, one point after the other, on a runner of its own at the foot.
      const x = (now / race.points) * long;
      const o = lay(
        out,
        {
          y: lane(n),
          turn: 0,
          base: 0,
          tip: 0,
          long: x,
          tone: look.year,
          seams: [],
        },
        signW,
      );
      const k = clamp(Math.ceil(told - 1e-6) - 1, 0, race.points - 1);
      out.push({
        mesh: "time",
        at: o.tip,
        colour: look.dark,
        core: look.dark,
        ink: look.pale,
        print: {
          ...(timeSigns[k] as Print),
          at: [0, tall && period ? -0.22 * g : 0],
        },
        ...enamel,
      });
      if (period && tall)
        out.push({
          mesh: "tile",
          tiny: true,
          at: chain(
            o.tip,
            move(0, 0.44 * g, 0.0405),
            size3(signW * 0.96, 0.46 * g),
          ),
          colour: look.dark,
          ink: look.pale,
          print: period,
          ...enamel,
        });
      if (period && !tall) plate(out, o.lie, look.dark, look.pale, period);
      const step = long / race.points;
      // The first label keeps clear of the clamp, and the others make up for it little by little.
      const aside = Math.max(0, (marks[0]?.w ?? 0) / 2 + 0.14 - step / 2);
      for (let j = 0; j < race.points; j += every) {
        const m = marks[j];
        if (!m) continue;
        const mid = (j + 0.5) * step + aside * (1 - j / race.points);
        if (mid + m.w / 2 > x - 0.02) continue;
        out.push({
          mesh: "tile",
          tiny: true,
          at: chain(
            move(mid, lane(n), thick * 0.965 + 0.002),
            size3(m.w * 1.06, markCap * LINE),
          ),
          colour: look.year,
          ink: look.ink,
          rough: 0.95,
          fuzz: 0.5,
          grain: [0.22, 1.5, 2],
          print: m.print,
        });
      }
      return out;
    };
    return parts;
  };

  /* The camera stands where everything that will ever be there fits. */
  const angle = 26;
  const rad = Math.PI / 180;
  type Corners = V3[];
  const frame = (reach: number): Corners => [
    [left, titleTop, 0],
    [left + titles.reduce((w, t) => Math.max(w, t.wide), 0), titleTop, 0],
    [left, lane(0) + half, 0.1],
    [left, lane(n) - half, 0],
    [left, lane(n) - half, 0.12],
    [reach, lane(n) - half - 0.12, 0],
  ];
  const signAt = (
    list: Corners,
    x: number,
    k: number,
    z: number,
    w: number,
  ) => {
    const end = x + radiusAt(x) + 0.28 + w;
    for (const s of [-1, 1])
      list.push([end, lane(k) + (s * sign.h) / 2, z + 0.36 + s * 0.09]);
  };
  const last = frame(long);
  race.final.forEach((i, k) => {
    signAt(last, xOf(race.value(i, race.points)), k, 0, sign.w);
  });
  signAt(last, long, 0, 0, sign.w);
  signAt(last, long, n, 0, signW);
  for (const s of race.swaps)
    if (s.rank === 0)
      signAt(
        last,
        xOf(race.value(s.up, race.at(s.mid + s.half * 0.5))),
        0,
        clear(xOf(race.value(s.down, s.at))) * 0.95,
        sign.w,
      );
  // At the start it looks at what is there by then, a third of the way into the race.
  const early = race.at(START + RACE * 0.3);
  const start = frame(1);
  const ahead = Math.max(...race.final.map((i) => xOf(race.value(i, early))));
  signAt(start, ahead, 0, 0, sign.w);
  signAt(start, (early / race.points) * long, n, 0, signW);
  const pose = (
    corners: Corners,
    yaw: number,
    pitchAngle: number,
    roll: number,
  ) => {
    let to: V3 = [2.4, 0, 0];
    let away = 18;
    const dir: V3 = [
      Math.sin(yaw * rad) * Math.cos(pitchAngle * rad),
      -Math.sin(pitchAngle * rad),
      Math.cos(yaw * rad) * Math.cos(pitchAngle * rad),
    ];
    const tan = Math.tan((angle * rad) / 2);
    for (let k = 0; k < 12; k++) {
      const eye: V3 = [
        to[0] + dir[0] * away,
        to[1] + dir[1] * away,
        to[2] + dir[2] * away,
      ];
      const cam = basis(eye, to, roll * rad);
      let [x0, x1, y0, y1] = [9, -9, 9, -9];
      for (const c of corners) {
        const d = sub(c, eye);
        const z = -dot(d, cam.back) * tan;
        const [x, y] = [dot(d, cam.right) / z / aspect, dot(d, cam.up) / z];
        [x0, x1, y0, y1] = [
          Math.min(x0, x),
          Math.max(x1, x),
          Math.min(y0, y),
          Math.max(y1, y),
        ];
      }
      const [mx, my] = [
        ((x0 + x1) / 2) * away * tan * aspect,
        ((y0 + y1) / 2) * away * tan,
      ];
      // Along the floor: what is moved up in the picture lies further back.
      to = [
        to[0] + mx * cam.right[0],
        to[1] + mx * cam.right[1] + my / Math.cos(pitchAngle * rad),
        0,
      ];
      away *= Math.max(
        (x1 - x0) / (tall ? 1.93 : 1.94),
        (y1 - y0) / (tall ? 1.9 : 1.92),
      );
    }
    return { to, away, dir, roll };
  };
  const [from, end] = tall
    ? [pose(start, -8, 26, 1), pose(last, 3, 24, -2)]
    : [pose(start, -12, 29, 1.5), pose(last, 5, 28, -2.5)];
  // It opens close to the names and the full rolls, and draws back to the title as the runners need room.
  const soon = (race.at(START + 0.35) / race.points) * long;
  const upper = n > 4 ? 1 : 0;
  const close: Corners = [
    [left, lane(upper) + half, 0.1],
    [left, lane(n) - half, 0],
    [left, lane(n) - half, 0.12],
  ];
  signAt(close, 0.2, upper, 0, sign.w);
  signAt(close, soon, n, 0, signW);
  const near = tall ? pose(close, -7, 31, 0) : pose(close, -10, 34, -1);
  const seen = (seconds: number, opening: number): Lens => {
    const k = smooth(clamp((seconds - START * 0.5) / (RACE + START * 0.5)));
    const c = smooth(clamp((seconds - START * 0.5) / opening));
    const m = (a: number, b: number, z: number) => mix(mix(z, a, c), b, k);
    const to: V3 = mix3(mix3(near.to, from.to, c), end.to, k);
    const dir = mix3(mix3(near.dir, from.dir, c), end.dir, k);
    const away = m(from.away, end.away, near.away);
    return {
      eye: [
        to[0] + dir[0] * away,
        to[1] + dir[1] * away,
        to[2] + dir[2] * away,
      ],
      to,
      roll: m(from.roll, end.roll, near.roll) * rad,
      angle,
      focus: [long * 0.8, lane(0.6), 0.35],
      open: 0.05,
    };
  };
  // Where a runner is fast from the first moment, it draws back sooner, so that no sign leaves the picture.
  const holds = (opening: number) => {
    for (let t = 0; t < RACE; t += 0.1) {
      const { eye, to, roll } = seen(t, opening);
      const cam = basis(eye, to, roll);
      const signsNow: Corners = [];
      race.standings(t).forEach((s, i) => {
        signAt(signsNow, xOf(race.value(i, race.at(t))), s.front, 0, sign.w);
      });
      signAt(signsNow, (race.at(t) / race.points) * long, n, 0, signW);
      for (const c of signsNow) {
        const d = sub(c, eye);
        if (
          dot(d, cam.right) >
          -dot(d, cam.back) * Math.tan((angle * rad) / 2) * aspect * 0.985
        )
          return false;
      }
    }
    return true;
  };
  const opening = [2.3, 1.9, 1.5, 1.1, 0.7].find(holds) ?? 0.5;
  const lens = (seconds: number) => seen(seconds, opening);
  const cover = Math.max(
    7.5,
    Math.hypot(span + 1, titleTop - lane(n) + 2) / 2 + 0.6,
  );
  const middle: V3 = [left + span / 2, (titleTop + lane(n)) / 2, 0];
  return {
    meshes,
    cloth: [thick, CORE, TAIL],
    long,
    lens,
    dressed: (look) => ({
      parts: dress(look),
      shot: (seconds) => ({
        lens: lens(seconds),
        cloth: [thick, CORE, TAIL],
        lamp: {
          at: [middle[0] - 12.3, middle[1] + 9, 6.6],
          half: 0.85,
          aim: middle,
          colour: look.lamp,
          cover,
          fall: 0.3,
        },
        room: {
          ...look.room,
          back: look.floor,
          top: [0, 0.3, 0.95],
          boards: [
            {
              to: [-0.6, 0.6, 0.5],
              w: 0.8,
              h: 0.5,
              soft: 0.1,
              colour: [0.8, 0.8, 0.8],
            },
          ],
        },
        bloom: 0.03,
        vignette: 0.22,
      }),
    }),
  };
};
