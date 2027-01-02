"use client";

import {
  type CSSProperties,
  type ReactNode,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AbsoluteFill, useDelayRender, useRemotionEnvironment } from "remotion";
import {
  SCENE_FPS,
  useSceneConfig,
  useSceneFrame,
} from "@/lib/rolldot/frame-rate";
import { letterJoins } from "@/lib/rolldot/letter-joins";
import { SCENE_FONT, useSceneFont } from "@/lib/rolldot/scene-font";
import {
  monoStack,
  SCENE_ACCENT,
  type SceneTheme,
  useSceneMono,
} from "@/lib/rolldot/scene-style";
import { CameraMove, type Shot } from "../camera-move";
import { OPENING_LINE_SECONDS, openingLineSample } from "./statement";

export {
  OPENING_LINE_SECONDS,
  openingLineSample,
  openingLineSeconds,
} from "./statement";

/**
 * The first shot of a launch film: one statement on a dark wall, and the lamp is in the picture.
 * A light bar above the sentence comes on from left to right. Only what its light reaches exists:
 * the top row word by word, then the light reaches further down for the rest, row by row.
 */
export interface OpeningLineProps {
  /** One or two short lines. In a square or upright picture the scene breaks them itself. */
  lines?: readonly string[];
  /** A small line above the statement. */
  kicker?: string;
  /** The word or words that take the accent colour. */
  highlight?: string;
  /** Color of the words named in `highlight`. */
  accent?: string;
  /** Dark: the wall comes out of the dark. Light: a grey wall turns paper white under the lamp. */
  theme?: SceneTheme;
  /** Typeface. Load it yourself; Instrument Sans by default, that one comes along. */
  fontFamily?: string;
  /** Has to be one of the weights you load. */
  fontWeight?: number;
  /** Frames (at 30 fps) before anything happens. */
  delay?: number;
  /** 2 is twice as fast. */
  speed?: number;
  /** Pictures averaged into every rendered frame. More is smoother and slower. */
  samples?: number;
}

/* ------------------------------------------------------------------ numbers */

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const progress = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const smooth = (k: number) => k * k * (3 - 2 * k);

const at = (left: number, top: number, more: CSSProperties = {}) =>
  ({ position: "absolute", left, top, whiteSpace: "pre", ...more }) as const;

/* ----------------------------------------------------------------- schedule */

/** Seconds on the scene's own clock. */
const CUE = {
  /** The dark before the lamp. */
  on: 0.24,
  /** The camera has travelled along the first line with the light and starts to stand back. */
  swept: 2.3,
  /** The lower edge of the light leaves the first line … */
  drop: 2.0,
  /** … and has passed the last one. */
  dropped: 3.1,
  /** After that it keeps reaching down the wall, slower and slower, past the end of the scene. */
  reach: [2.7, 6.2] as const,
  /** The last row is lit and the camera is back: the whole statement is in the picture. From here on it only drifts, so there is time to read. */
  stands: 3.1,
};

/** The way of the camera between two shots that Camera Move takes when it leaves at full pace and arrives slowly. */
const pace = (k: number) => k + k * k - k * k * k;
const START = pace(CUE.on / CUE.swept);
/** The width of the picture on that way, as a multiple of the first one. */
const widen = (t: number) => BACK ** clamp(t / CUE.swept);

/* ------------------------------------------------------------------- layout */

const TYPE = 136;
const ROW = 148;
const TRACKING = -0.05;
const SPACE = 0.2 * TYPE;
/** The bar reaches this far beyond the statement on both sides. */
const OVER = 150;
/** From the lamp down to the top row. */
const GAP = 118;
const BODY = 20;
/** How far the letters stand out, as a share of how far the lamp does. */
const FAR = 0.085;
/** The lamp is not a point: the places on it that count for a letter lie this far to its left and right, as a share of how far below the lamp it hangs. */
const FAN = [-0.42, 0, 0.42];
/** Where the end of the light stands in the picture while the camera travels with it, as a share of the picture's width from its middle. */
const LEAD = [-0.3, 0.33] as const;
/** How much wider the picture is when the camera has reached the end of the first line. */
const BACK = 1.5;
/** Where the end of the bar stands in that picture, counted like LEAD. */
const END = 0.35;
/** How the camera stands to the wall when it shows the whole statement, in degrees. */
const STAND = { turn: -13, tilt: 14, roll: 1 };
/** At least this share of the picture stays free on each side of the whole statement. */
const MARGIN = 0.07;
/** How much further back the camera drifts from there until the scene ends. */
const DRIFT = 1.03;

type Ruler = (text: string) => number;

type Word = { text: string; x: number; w: number; hot: boolean };
type Row = { words: Word[]; y: number; w: number; first: boolean };

type Layout = {
  size: readonly [number, number];
  /** Top left of the statement on the wall. */
  x0: number;
  y0: number;
  w: number;
  h: number;
  rows: Row[];
  bar: { x: number; y: number; w: number };
  /** How far below the bar the top row ends, and the last. */
  first: number;
  last: number;
  wide: readonly [close: number, all: number];
  /** Size of the small line above, 0 without one. */
  label: number;
  /** How much of the wall the last picture shows from top to bottom. */
  tall: number;
  /** What is sharp in each of the three views. */
  focus: readonly [
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
  ];
  /** Where the camera looks: at the start, at the end of the top row, at the whole statement. */
  aim: readonly [
    start: readonly [number, number],
    end: readonly [number, number],
    all: readonly [number, number],
  ];
};

const bare = (s: string) => s.toLowerCase().replace(/[.,!?;:]+$/, "");

/**
 * How wide the picture has to be, and where its middle has to lie, so that all `points` of the wall are in it with
 * `MARGIN` free on the left and right. The camera stands at an angle: what is nearer to it reaches further out.
 * The same sums as Camera Move.
 */
const stepBack = (
  points: readonly (readonly [number, number])[],
  size: readonly [number, number],
  aspect: number,
  least: number,
  height: number,
) => {
  const unit = Math.sqrt(size[0] * size[1]) / 1265;
  const half = Math.sqrt(0.12764 / aspect);
  const [turn, tilt, roll] = [STAND.turn, STAND.tilt, STAND.roll].map(
    (v) => (v * Math.PI) / 180,
  ) as [number, number, number];
  const [st, ct, se, ce] = [
    Math.sin(turn),
    Math.cos(turn),
    Math.sin(tilt),
    Math.cos(tilt),
  ];
  const xs = points.map((p) => p[0]);
  let x = (Math.min(...xs) + Math.max(...xs)) / 2;
  let wide = least;
  for (let round = 0; round < 12; round++) {
    const d = wide / unit / (2 * half * aspect);
    const seen = points.map((p) => {
      const [px, py] = [(p[0] - x) / unit, (height - p[1]) / unit];
      // Right and up of the camera, then its roll, then what is further away gets smaller.
      const [right, up] = [px * ct, px * st * se + py * ce];
      const away = d - px * st * ce + py * se;
      return (
        (right * Math.cos(roll) + up * Math.sin(roll)) / (away * half * aspect)
      );
    });
    const [from, to] = [Math.min(...seen), Math.max(...seen)];
    x += (((from + to) / 2) * wide) / 2 / ct;
    wide = Math.max(least, (wide * (to - from)) / 2 / (1 - 2 * MARGIN));
  }
  return { x, wide };
};

/**
 * The best way to set these words in `count` rows: the longest row as short as it can be, then no single word on a row
 * in the middle if there is a way around it, then the most even rows. `lead` is how much longer than that the longest
 * row may get so that the first one holds as much as it can: the light runs along the first row, and a single short
 * word gives it no way.
 */
const breakInto = (widths: number[], count: number, lead = 0): number[] => {
  let limit = Number.POSITIVE_INFINITY;
  /** Every way in which no row is longer than `limit`. */
  const each = (
    take: (cuts: number[], rows: number[]) => void,
    from = 0,
    left = Math.min(count, widths.length),
    cuts: number[] = [],
    rows: number[] = [],
  ) => {
    let w = -SPACE;
    for (let i = from; i <= widths.length - left; i++) {
      w += (widths[i] ?? 0) + SPACE;
      if (w > limit) return;
      if (left > 1) each(take, i + 1, left - 1, [...cuts, i + 1], [...rows, w]);
      else if (i === widths.length - 1) take(cuts, [...rows, w]);
    }
  };
  each((_, rows) => {
    limit = Math.min(limit, Math.max(...rows));
  });
  limit *= 1 + lead;
  let best: number[] = [];
  let least: number[] = [];
  each((cuts, rows) => {
    // What counts first stands first.
    const cost = [
      lead > 0 ? -(cuts[0] ?? 0) : 0,
      Math.max(...rows),
      cuts.filter((cut, k) => k > 0 && cut - (cuts[k - 1] ?? 0) === 1).length,
      rows.reduce((sum, row) => sum + row * row, 0),
    ];
    const i = cost.findIndex((value, k) => value !== least[k]);
    if (i >= 0 && (cost[i] ?? 0) < (least[i] ?? Number.POSITIVE_INFINITY)) {
      best = cuts;
      least = cost;
    }
  });
  return best;
};

const arrange = ({
  lines,
  highlight,
  kicker,
  ruler,
  aspect,
}: {
  lines: readonly string[];
  highlight: string;
  kicker: string;
  ruler: Ruler;
  aspect: number;
}): Layout => {
  // Rows no longer than this, so the letters stay large in the picture. A square or upright one needs shorter rows.
  const narrow = aspect < 1.5;
  const most = !narrow ? 2400 : aspect >= 0.9 ? 1280 : 660;
  const phrase = highlight.trim().split(/\s+/).filter(Boolean).map(bare);
  let marked = false;
  const rows: Row[] = [];
  lines
    .map((line) => line.split(/\s+/).filter(Boolean))
    .filter((parts) => parts.length)
    .slice(0, 2)
    .forEach((parts) => {
      let from = -1;
      if (!marked && phrase.length)
        for (let i = 0; i + phrase.length <= parts.length; i++)
          if (phrase.every((p, k) => bare(parts[i + k] ?? "") === p)) {
            from = i;
            marked = true;
            break;
          }
      const widths = parts.map(ruler);
      const whole = widths.reduce((a, b) => a + b + SPACE, 0) - SPACE;
      const cuts = [
        0,
        ...breakInto(
          widths,
          Math.max(1, Math.ceil(whole / most)),
          narrow && rows.length === 0 ? 0.12 : 0,
        ),
        parts.length,
      ];
      cuts.slice(1).forEach((end, c) => {
        let x = 0;
        const words = parts.slice(cuts[c], end).map((text, i) => {
          const index = (cuts[c] ?? 0) + i;
          const w = widths[index] ?? 0;
          const word = {
            text,
            x,
            w,
            hot: from >= 0 && index >= from && index < from + phrase.length,
          };
          x += w + SPACE;
          return word;
        });
        // The light runs along the top row only, also when the scene had to break the first line.
        rows.push({
          words,
          y: rows.length * ROW,
          w: x - SPACE,
          first: rows.length === 0,
        });
      });
    });
  const w = Math.max(...rows.map((row) => row.w), 1);
  const h = rows.length * ROW;
  // The last picture: the statement takes most of its width. Two words stop growing when the letters are a quarter
  // of the picture high, and a tall statement has to fit with its lamp.
  const fit = (over: number) =>
    Math.max(
      w / 0.86,
      (TYPE * aspect) / 0.25,
      (h + over) * (aspect >= 1 ? 1.9 : 1.45) * aspect,
    );
  // The small line is the same size in every picture, whatever the length of the statement.
  const label = kicker ? clamp(fit(GAP + 78) * 0.024, 30, 64) : 0;
  const above = label ? Math.round(GAP - 14 + label * 1.65) : GAP;
  const all = fit(above);
  // On its way the camera is close, but not closer than letters that fill a third of the picture's height.
  const close = clamp((TYPE * aspect) / 0.3, all * 0.5, all * 0.64);
  const tall = all / aspect;
  const size = [
    Math.ceil(w + OVER * 2 + all * 1.7),
    Math.ceil(h + above + tall * 1.8),
  ] as const;
  const x0 = Math.round((size[0] - w) / 2);
  const y0 = Math.round((size[1] - h) / 2 - tall * 0.08);
  const bar = { x: x0 - OVER, y: y0 - above, w: w + OVER * 2 };
  const firsts = rows.filter((row) => row.first).length;
  // The statement stands a little below the middle, and the lamp no lower than a quarter from the top.
  const height = Math.max(y0 + h / 2 - tall * 0.02, bar.y + tall * 0.235);
  const stand = stepBack(
    [
      ...rows.flatMap((row) =>
        [0, row.w].flatMap((x) =>
          [0.2, 0.9].map((y) => [x0 + x, y0 + row.y + y * ROW] as const),
        ),
      ),
      // The small line above, in a typeface whose letters are all 0.61 em wide.
      ...(label
        ? [0, [...kicker].length * label * 0.61].map(
            (x) => [x0 + 4 + x, y0 - label] as const,
          )
        : []),
    ],
    size,
    aspect,
    all,
    height,
  );
  // The camera ends with its focus and its own lamp drawn towards the accent word.
  const mark = rows.flatMap((row) =>
    row.words.filter((word) => word.hot).map((word) => ({ row, word })),
  );
  const hot = mark.length
    ? ([
        x0 +
          ((mark[0]?.word.x ?? 0) +
            (mark.at(-1)?.word.x ?? 0) +
            (mark.at(-1)?.word.w ?? 0)) /
            2,
        y0 + (mark[0]?.row.y ?? 0) + ROW / 2,
      ] as const)
    : null;
  // The camera has covered this share of its way when the lamp comes on, and the light starts where the bar starts.
  const travel =
    (bar.w - (END * BACK - LEAD[0] * widen(CUE.on)) * close) / (1 - START);
  const level = bar.y + above * 0.5 + ROW * 0.62;
  const near = 0.4 + 0.8 * clamp(1 - aspect, 0, 0.5);
  // In an upright picture the camera looks lower on its way, so the lamp stays near the top and the rows still to come are in the picture.
  const along = Math.max(level, bar.y + (0.26 * close) / aspect);
  return {
    size,
    x0,
    y0,
    w,
    h,
    rows,
    bar,
    focus: [
      [bar.x + OVER, level],
      [x0 + (rows.filter((row) => row.first).at(-1)?.w ?? w) - 120, level],
      // Camera Move hangs its own lamp where the focus is: between the middle and the accent word, so it lights
      // the whole statement. An upright picture is tall for that lamp, there it hangs closer to the accent word.
      hot
        ? [mix(x0 + w / 2, hot[0], near), mix(y0 + h / 2, hot[1], near)]
        : [x0 + w / 2, y0 + h / 2],
    ],
    first: above + firsts * ROW,
    last: above + h,
    wide: [close, stand.wide],
    label,
    tall,
    aim: [
      [bar.x - LEAD[0] * widen(CUE.on) * close - START * travel, along],
      [bar.x + bar.w - END * BACK * close, along],
      [stand.x, height],
    ],
  };
};

/* --------------------------------------------------------------------- font */

const familyOf = (name: string) =>
  /[,"']|^(system-ui|(ui-)?(sans-serif|serif|monospace))$/.test(name)
    ? name
    : JSON.stringify(name);

/** Whether the browser draws this text in this typeface by now, loaded or installed. */
const has = (family: string, weight: number, text: string) => {
  const c = document.createElement("canvas").getContext("2d");
  if (!c) return true;
  const first = family.split(",")[0];
  const [a, b] = ["monospace", "serif"].map((rest) => {
    c.font = `${weight} 100px ${first}, ${rest}`;
    return c.measureText(text).width;
  });
  return a === b;
};

/**
 * Whether any letter of this text is drawn in this typeface by now. It may hold nothing but figures, or another alphabet
 * than ours. A sign that is as wide in one stand-in as in the other tells nothing.
 */
const comes = (family: string, weight: number, text: string) => {
  const telling = [...new Set(text)].filter(
    (letter) => !has('"nobody has this"', weight, letter),
  );
  return (
    !telling.length || telling.some((letter) => has(family, weight, letter))
  );
};

const rulerFor =
  (family: string, weight: number): Ruler =>
  (text) => {
    const c = document.createElement("canvas").getContext("2d");
    if (!c) return text.length * TYPE * 0.5;
    c.font = `${weight} ${TYPE}px ${family}`;
    const own = "letterSpacing" in c;
    if (own) c.letterSpacing = `${TRACKING * TYPE}px`;
    return (
      c.measureText(text).width + (own ? 0 : [...text].length * TRACKING * TYPE)
    );
  };

/** Measures text once the typeface is there. No frame leaves before that. */
const useRuler = (family: string, weight: number, text: string) => {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const { isRendering } = useRemotionEnvironment();
  const waiting = useRef<number | null>(null);
  const [ready, setReady] = useState<{ font: string; ruler: Ruler } | null>(
    null,
  );
  const font = `${weight} 100px ${family}`;
  useLayoutEffect(() => {
    let live = true;
    waiting.current ??= delayRender("Opening Line is waiting for its typeface");
    const measure = () => setReady({ font, ruler: rulerFor(family, weight) });
    const wait = async () => {
      const start = Date.now();
      let shown = false;
      while (live) {
        await Promise.race([
          document.fonts.load(font, text).catch(() => []),
          new Promise((next) => setTimeout(next, 1000)),
        ]);
        if (!live) return;
        const late = Date.now() - start;
        if (
          comes(family, weight, text) &&
          (late > 3000 || has(family, weight, text))
        )
          return measure();
        if (isRendering && late > 20_000)
          return cancelRender(
            new Error(
              `Opening Line: the typeface ${family} did not arrive. Load it before you use it and check how its name is written.`,
            ),
          );
        // The preview starts with whatever stands in for it and looks again.
        if (!isRendering && late > 1500 && !shown) {
          shown = true;
          measure();
        }
        await new Promise((next) => setTimeout(next, shown ? 500 : 40));
      }
    };
    void wait();
    return () => {
      live = false;
    };
  }, [font, text, family, weight, isRendering, delayRender, cancelRender]);
  useLayoutEffect(() => {
    if (ready?.font !== font || waiting.current === null) return;
    continueRender(waiting.current);
    waiting.current = null;
  }, [ready, font, continueRender]);
  useLayoutEffect(
    () => () => {
      if (waiting.current !== null) continueRender(waiting.current);
      waiting.current = null;
    },
    [continueRender],
  );
  return ready?.font === font ? ready.ruler : null;
};

/* -------------------------------------------------------------------- light */

const LOOK = {
  dark: {
    room: "#030303",
    /** The wall without the lamp, and in its light. */
    wall: "#0b0b0a",
    lit: "#5c5852",
    /** What the wall right below the lamp adds. */
    hot: "rgba(255,238,216,.3)",
    ink: "#FAF8F3",
    /** The statement before the light reaches it. */
    dim: "rgba(250,248,243,.006)",
    quiet: "#DDDAD3",
    body: "#1b1a18",
    lamp: "#FFF3DF",
    shadow: 0.26,
    light: 1,
  },
  light: {
    room: "#B3B2B0",
    wall: "#7b7a78",
    lit: "#FDFCF9",
    hot: "rgba(255,255,255,0)",
    ink: "#141312",
    dim: "rgba(20,19,18,.05)",
    quiet: "#3a3836",
    body: "#242321",
    lamp: "#FFFFFF",
    shadow: 0.16,
    light: 1,
  },
} as const;

type Look = (typeof LOOK)[SceneTheme];

/** Where the light is at second `t`. Everything the picture needs follows from these few numbers. */
const lightAt = (t: number, layout: Layout) => {
  const { bar, first, last, aim, wide, tall } = layout;
  // The end of the light stays in the picture: it runs ahead of the camera's middle and the camera travels with it.
  const looks = mix(aim[0][0], aim[1][0], pace(progress(t, 0, CUE.swept)));
  const lead = mix(LEAD[0], LEAD[1], smooth(progress(t, CUE.on, CUE.on + 1)));
  const drawn = clamp((looks + lead * wide[0] * widen(t) - bar.x) / bar.w);
  const down = smooth(progress(t, CUE.drop, CUE.dropped));
  // It sets off gently and then slows for as long as the scene lasts.
  const gone = progress(t, CUE.reach[0], CUE.reach[1]);
  const further = 1 - (1 - (gone * gone) / (gone + 0.08)) ** 2.2;
  // The lower edge of the light, counted from the bar: first under the first line, then past the last, then on down the wall.
  const edge =
    first -
    6 +
    (last + 76 - first) * down +
    Math.max(1500, tall * 1.32) * further;
  return {
    drawn,
    tip: bar.x + bar.w * drawn,
    power: smooth(progress(t, CUE.on, CUE.on + 0.2)),
    edge,
    // A shade close to the lamp cuts sharply close to it and softly far away.
    soft: 38 + Math.max(0, edge - first) * 0.3,
    // How evenly the lamp washes the wall. A taller statement or a wider picture hangs under a deeper lamp, and at the end it opens.
    deep: mix(
      Math.max(600, tall * 0.53, last * 1.7),
      Math.max(1050, tall * 0.93, last * 2.5),
      further,
    ),
    // A statement that hangs deeper than its lamp is long would end in the dim: there the light opens at both ends too.
    open: 1 + clamp((last / (bar.w / 2) - 1) * 1.5, 0, 1.2) * further,
  };
};

type Light = ReturnType<typeof lightAt>;

const stops = (
  f: (k: number) => number,
  steps: number,
  unit: string,
  span: number,
) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const k = i / steps;
    return `rgba(0,0,0,${clamp(f(k)).toFixed(4)}) ${(k * span).toFixed(2)}${unit}`;
  }).join(", ");

/**
 * The light of a long, thin lamp on the wall below it, as three masks that multiply.
 * Down the wall it thins out and ends at the edge of its shade. At each end of the lit part
 * it does what the end of any line of light does: it falls off with the angle seen from that end,
 * sharp close to the lamp and wide further down.
 */
const maskOf = (light: Light, layout: Layout, top: number, tall: number) => {
  const { bar } = layout;
  const y = bar.y - top;
  // The lamp stands a little off the wall, so even right below it no end is razor sharp.
  const off = 46;
  const half = Math.max(0, light.tip - bar.x) / 2;
  const down = `linear-gradient(to bottom, ${stops(
    (k) => {
      const dy = k * tall - y;
      // A short piece of lamp gives little light: as much as the angle it fills, seen from the wall.
      // The two ends below multiply to (1 + s)² / 4 under its middle where s is right, so this puts it right.
      const s = half / Math.hypot(half, dy, off);
      const power = (light.power * 4 * s) / (1 + s) ** 2;
      // Nothing goes up but a breath of what the wall throws back.
      if (dy < 0) return power * 0.07 * Math.exp(dy / 70);
      const cut =
        1 -
        smooth(progress(dy, light.edge - light.soft, light.edge + light.soft));
      return (power * cut) / (1 + (dy / light.deep) ** 2) ** 1.25;
    },
    96,
    "px",
    tall,
  )})`;
  const end = (x: number, sign: number) =>
    `conic-gradient(from 0deg at ${x.toFixed(2)}px ${(y - off).toFixed(2)}px, ${stops(
      (k) => 1 - (0.5 + sign * 0.5 * Math.sin(k * 2 * Math.PI)) ** light.open,
      36,
      "deg",
      360,
    )})`;
  const image = `${end(light.tip, 1)}, ${end(bar.x, -1)}, ${down}`;
  return {
    maskImage: image,
    WebkitMaskImage: image,
    maskComposite: "intersect",
    maskRepeat: "no-repeat",
  } as CSSProperties;
};

/* ------------------------------------------------------------------- pieces */

/** Sets a word: its letters with the hairlines between them closed. */
type Setter = (text: string) => ReactNode;

const Statement = ({
  layout,
  set,
  kicker,
  ink,
  hot,
  quiet,
  mono,
}: {
  layout: Layout;
  set: Setter;
  kicker: string;
  ink: string;
  hot: string;
  quiet: string;
  mono: string;
}) => (
  <>
    {kicker && layout.label ? (
      <div
        style={at(4, -Math.round(layout.label * 1.65), {
          fontFamily: mono,
          fontWeight: 500,
          fontSize: layout.label,
          lineHeight: `${Math.round(layout.label * 1.3)}px`,
          letterSpacing: "0.01em",
          color: quiet,
        })}
      >
        {kicker}
      </div>
    ) : null}
    {layout.rows.map((row) =>
      row.words.map((word) => (
        <span
          key={`${row.y}-${word.x}`}
          style={at(word.x, row.y, { color: word.hot ? hot : ink })}
        >
          {set(word.text)}
        </span>
      )),
    )}
  </>
);

/**
 * The letters stand a little proud of the wall, so each one throws a shadow away from the lamp.
 * Every lit point of the lamp throws it away from itself: down by a share of how far the letter hangs
 * below the lamp, and sideways by the same share of how far that point lies to the side. The lamp is long,
 * so three of its points do it: the shadow hangs longer and softer the further down a row stands. While the
 * light is still on its way, the only lit points lie to the left, and the shadow leans right.
 */
const Shadows = ({
  layout,
  set,
  light,
  look,
}: {
  layout: Layout;
  set: Setter;
  light: Light;
  look: Look;
}) => {
  const { bar, x0, y0 } = layout;
  const lit = Math.max(light.tip, bar.x + 1);
  return (
    <>
      {layout.rows.flatMap((row) => {
        const dy = y0 + row.y + ROW * 0.55 - bar.y;
        return FAN.map((lean) => (
          <div
            key={`${row.y}-${lean}`}
            style={at(x0, y0, {
              width: layout.w,
              height: layout.h,
              opacity: look.shadow,
              filter: `blur(${(1.6 + dy * 0.011).toFixed(2)}px)`,
            })}
          >
            {row.words.map((word) => {
              const middle = x0 + word.x + word.w / 2;
              const from = clamp(middle + dy * lean, bar.x, lit);
              return (
                <span
                  key={word.x}
                  style={at(word.x, row.y, {
                    color: "#000",
                    transformOrigin: `0 ${(bar.y - y0 - row.y).toFixed(2)}px`,
                    transform: `translateX(${((middle - from) * FAR).toFixed(2)}px) scaleY(${1 + FAR})`,
                  })}
                >
                  {set(word.text)}
                </span>
              );
            })}
          </div>
        ));
      })}
    </>
  );
};

const Wall = ({
  layout,
  set,
  light,
  look,
  kicker,
  accent,
  type,
  mono,
}: {
  layout: Layout;
  set: Setter;
  light: Light;
  look: Look;
  kicker: string;
  accent: string;
  type: CSSProperties;
  mono: string;
}) => {
  const { bar, x0, y0, size } = layout;
  const top = Math.max(0, bar.y - 420);
  const tall = size[1] - top;
  return (
    <div
      style={{
        position: "relative",
        width: size[0],
        height: size[1],
        overflow: "hidden",
        background: look.wall,
      }}
    >
      {/* The statement before the light: it is there, and you cannot read it yet. */}
      <div style={at(x0, y0, type)}>
        <Statement
          layout={layout}
          set={set}
          kicker={kicker}
          ink={look.dim}
          hot={look.dim}
          quiet={look.dim}
          mono={mono}
        />
      </div>
      {/* The same wall in the light of the lamp, shown only where that light falls. */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top,
          width: size[0],
          height: tall,
          ...maskOf(light, layout, top, tall),
        }}
      >
        <div style={{ position: "absolute", inset: 0, background: look.lit }} />
        <div
          style={{
            position: "absolute",
            left: 0,
            width: size[0],
            top: bar.y - top,
            height: 420,
            background: `linear-gradient(to bottom, ${look.hot}, transparent)`,
          }}
        />
        <div style={at(0, -top, type)}>
          <Shadows layout={layout} set={set} light={light} look={look} />
        </div>
        <div style={at(x0, y0 - top, type)}>
          <Statement
            layout={layout}
            set={set}
            kicker={kicker}
            ink={look.ink}
            hot={accent}
            quiet={look.quiet}
            mono={mono}
          />
        </div>
      </div>
      {/* The lamp: a slim housing that stands off the wall. Its light leaves through the underside. */}
      <div
        data-lift={14}
        style={at(bar.x, bar.y - BODY, {
          width: bar.w,
          height: BODY,
          borderRadius: 3,
          background: look.body,
          overflow: "hidden",
        })}
      >
        <div
          style={{
            position: "absolute",
            left: 0,
            bottom: 0,
            width: bar.w,
            height: 5,
            background: look.lamp,
            opacity: light.power,
            transformOrigin: "0 50%",
            transform: `scaleX(${light.drawn.toFixed(5)})`,
          }}
        />
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------- the scene */

export function OpeningLine({
  lines = openingLineSample.lines,
  kicker = "",
  highlight = openingLineSample.highlight,
  accent = SCENE_ACCENT,
  theme = "dark",
  fontFamily,
  fontWeight = 500,
  delay = 0,
  speed = 1,
  samples = 128,
}: OpeningLineProps) {
  const { width, height } = useSceneConfig();
  const { isRendering } = useRemotionEnvironment();
  const frame = useSceneFrame();
  const own = fontFamily || SCENE_FONT;
  useSceneFont(own);
  useSceneMono();
  const family = familyOf(own);
  const look = LOOK[theme === "light" ? "light" : "dark"];

  // A list written directly into the JSX is new on every frame. Its content is what counts.
  const key = JSON.stringify([lines, highlight]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: key stands for the list
  const letters = useMemo(() => [...new Set(lines.join(""))].join(""), [key]); // eslint-disable-line
  const ruler = useRuler(family, fontWeight, letters);
  const aspect = width / height;
  // biome-ignore lint/correctness/useExhaustiveDependencies: key stands for the list
  const layout = useMemo(
    () => (ruler ? arrange({ lines, highlight, kicker, ruler, aspect }) : null),
    // eslint-disable-next-line -- `key` stands for the list
    [ruler, key, kicker, aspect],
  );
  // Measured again with every new ruler: that is when the typeface has arrived.
  const set = useMemo(
    () =>
      ruler
        ? letterJoins({ family, weight: fontWeight, tracking: TRACKING })
        : null,
    [ruler, family, fontWeight],
  );
  if (!layout || !set)
    return <AbsoluteFill style={{ background: look.room }} />;

  const t = (Math.max(0, frame - delay) * speed) / SCENE_FPS;
  const light = lightAt(t, layout);
  const when = (s: number) => delay / SCENE_FPS + s / speed;
  // Close to where the light starts, from the left and a little from below.
  const view = (i: 0 | 1 | 2) => {
    const [on, aim] = [layout.focus[i], layout.aim[i]];
    return { hold: 0, on, shift: [on[0] - aim[0], on[1] - aim[1]] } as const;
  };
  const start: Omit<Shot, "at"> = {
    ...view(0),
    wide: layout.wide[0],
    turn: -18,
    tilt: 17,
    roll: 1.6,
    sharp: 0.74,
    blur: 0.6,
    light: look.light,
  };
  // The whole statement in the picture. It stays at an angle.
  const whole: Omit<Shot, "at"> = {
    ...view(2),
    ...STAND,
    wide: layout.wide[1],
    light: look.light,
    sharp: 0.82,
    blur: 0.85,
  };
  const type: CSSProperties = {
    fontFamily: family,
    fontWeight,
    fontSize: TYPE,
    lineHeight: `${ROW}px`,
    letterSpacing: `${TRACKING}em`,
    fontKerning: "normal",
    textAlign: "left",
  };
  return (
    <AbsoluteFill style={{ background: look.room }}>
      <CameraMove
        size={layout.size}
        radius={0}
        room={look.room}
        lightsOn={0}
        // Words pass close to the lens. A shorter shutter keeps them readable on the way.
        shutter={0.35}
        samples={isRendering ? samples : undefined}
        shots={[
          ...(delay > 0 ? [{ ...start, at: 0 }] : []),
          { ...start, at: when(0) },
          // It travels along the first line with the end of the light …
          {
            ...start,
            ...view(1),
            at: when(CUE.swept),
            // It is already standing back as it gets there.
            wide: layout.wide[0] * BACK,
            turn: -15,
            tilt: 16,
            roll: 1.3,
          },
          // … and stands back until the whole statement is in the picture. It is there as soon as the last row is
          // lit, and that leaves time to read.
          { ...whole, at: when(CUE.stands) },
          {
            ...whole,
            wide: layout.wide[1] * DRIFT,
            at: when(OPENING_LINE_SECONDS),
          },
        ]}
      >
        <Wall
          layout={layout}
          set={set}
          light={light}
          look={look}
          kicker={kicker}
          accent={accent}
          type={type}
          mono={monoStack()}
        />
      </CameraMove>
    </AbsoluteFill>
  );
}
