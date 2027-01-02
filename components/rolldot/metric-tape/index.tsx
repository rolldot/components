"use client";

import {
  type CSSProperties,
  type ReactNode,
  useId,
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
import { useGlide } from "@/lib/rolldot/glide";
import { letterJoins } from "@/lib/rolldot/letter-joins";
import { SCENE_FONT, useSceneFont } from "@/lib/rolldot/scene-font";
import {
  monoStack,
  SCENE_ACCENT,
  type SceneTheme,
  sceneStyle,
  useSceneMono,
} from "@/lib/rolldot/scene-style";
import { CameraMove, type Shot } from "../camera-move";
import {
  makeTape,
  metricTapeSample,
  passed,
  RUN,
  readAt,
  TRAVEL,
  write,
} from "./scale";

export {
  METRIC_TAPE_SECONDS,
  metricTapeSample,
  metricTapeSeconds,
} from "./scale";

/**
 * The one figure a launch film rests on, read off a measuring tape: the tape runs under a fixed reading head,
 * brakes, and stops with your value at the mark. The head shows the division that has just passed.
 * With `from`, the tape starts at the old value and the stretch between the two is laid in your colour.
 */
export interface MetricTapeProps {
  /** The figure. Type it the way it should be written: "1,204,551", "99.99", "4.2". A number gets commas between thousands. */
  value?: number | string;
  /** Stands in front of the figure, for example "$". */
  prefix?: string;
  /** Stands behind the figure: "×", " %", " ms". */
  suffix?: string;
  /** What the figure means. One or two lines. */
  label?: string;
  /** The value before. The tape starts there and runs to `value`, up or down. Without it the tape runs a fixed stretch. */
  from?: number | string;
  /** A small line under the label: the source or the comparison in words. */
  note?: string;
  /** The one colour: the mark and the stretch between before and now. */
  accent?: string;
  /** A dark tape in a dark room, or a light tape in a gray room. */
  theme?: SceneTheme;
  /** The room behind the tape. */
  background?: string;
  /** How large the tape is in the picture. */
  scale?: number;
  /** 2 is twice as fast. */
  speed?: number;
  /** Frames (at 30 fps) before the tape starts. */
  delay?: number;
  /** Typeface of figure and label. Load it yourself; Instrument Sans by default, that one comes along. */
  fontFamily?: string;
  /** One of the weights you load. */
  fontWeight?: number;
  /** Pictures averaged into every rendered frame. More is smoother and slower. */
  samples?: number;
}

/* ------------------------------------------------------------------ numbers */

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const progress = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const smooth = (k: number) => k * k * (3 - 2 * k);

/** Along the run and across it, whichever way the tape lies. */
type Plan = {
  upright: boolean;
  size: readonly [number, number];
  /** The reading edge, along the run. */
  mark: number;
  /** Where the tape begins across the run, and how broad it is. */
  edge: number;
  breadth: number;
  /** The strips the two scales run in, beside the head. */
  strips: readonly [number, number];
  /** How far the head reaches from the mark, at most and at least. It follows what stands on it. */
  head: number;
  headMin: number;
  /** The largest the figure is set. */
  figure: number;
  label: number;
};

const planFor = (aspect: number): Plan =>
  aspect < 0.85
    ? {
        upright: true,
        size: [2400, 4600],
        mark: 1960,
        edge: 600,
        breadth: 1200,
        strips: [214, 168],
        head: 960,
        headMin: 520,
        figure: 440,
        label: 66,
      }
    : aspect < 1.2
      ? {
          upright: false,
          size: [4200, 2700],
          mark: 1700,
          edge: 800,
          breadth: 1100,
          strips: [196, 154],
          head: 1000,
          headMin: 600,
          figure: 300,
          label: 56,
        }
      : {
          upright: false,
          size: [4600, 2400],
          mark: 1960,
          edge: 710,
          breadth: 980,
          strips: [196, 154],
          head: 1320,
          headMin: 640,
          figure: 372,
          label: 58,
        };

/** Free tape at both ends of the sheet, so the strip never ends in the picture. */
const OVER = 60;
const BAR = 22;
const LIFT = { tape: 16, head: 70 };
/** Blank tape before the first and after the last mark, where a tape ends. */
const LEAD = 220;
const NOTE = 32;
const FIGURE_SPACING = -0.035;
/** And of the line below it. */
const LABEL_SPACING = -0.02;
/** Digits after the point a step needs to be written out. */
const digitsOf = (step: number) =>
  [0, 1, 2, 3, 4, 5, 6].find(
    (d) => Math.abs(step * 10 ** d - Math.round(step * 10 ** d)) < 1e-6,
  ) ?? 6;

/* ------------------------------------------------------------------- measure */

const GENERIC = /^(system-ui|(ui-)?(sans-serif|serif|monospace))$/;
const familyOf = (name: string) =>
  /[,"']/.test(name) || GENERIC.test(name) ? name : JSON.stringify(name);

/** Width of a text as the browser sets it: tabular figures and letter spacing included. */
const widthOf = (font: string, text: string, spacing: number) => {
  const probe = document.createElement("span");
  probe.style.font = font;
  probe.style.cssText += `;position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;font-variant-numeric:tabular-nums;letter-spacing:${spacing}em`;
  probe.textContent = text;
  document.body.appendChild(probe);
  const width = probe.offsetWidth;
  probe.remove();
  return width;
};

/** Whether the browser sets this text in this typeface by now, loaded or installed. */
const has = (family: string, weight: number, text: string) => {
  const first = family.split(",")[0];
  const [a, b] = ["monospace", "serif"].map((rest) =>
    widthOf(`${weight} 100px ${first}, ${rest}`, text, 0),
  );
  return a === b;
};

/**
 * Whether any letter of this text is set in this typeface by now. It may hold nothing but figures, or another alphabet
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

/** Width of a text at a font size of 1. */
type Ruler = (text: string, spacing?: number) => number;

const rulerFor = (family: string, weight: number): Ruler => {
  const known = new Map<string, number>();
  return (text, spacing = FIGURE_SPACING) => {
    const key = `${spacing} ${text}`;
    const width =
      known.get(key) ??
      (widthOf(`${weight} 200px ${family}`, text, spacing) / 200 ||
        [...text].length * 0.58);
    known.set(key, width);
    return width;
  };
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
    waiting.current ??= delayRender("Metric Tape is waiting for its typeface");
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
              `Metric Tape: the typeface ${family} did not arrive. Load it before you use it and check how its name is written.`,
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

/* ----------------------------------------------------------------- the scene */

type Paint = {
  tape: string;
  head: string;
  /** Paint in the engraved marks, strong and soft. */
  mark: string;
  soft: string;
  faint: string;
  /** A groove without paint. */
  bare: string;
  /** The two walls of a groove: the one the lamp does not reach, and the lip that catches it. */
  shade: string;
  lip: string;
  /** The lip of the large figures, which the lamp catches clearly. */
  bright: string;
  /** The bevel of the head: the edge towards the lamp and the one away from it. */
  rim: string;
  away: string;
};

const paintFor = (theme: SceneTheme): Paint =>
  theme === "light"
    ? {
        tape: "#E9E8E4",
        head: "#FFFFFF",
        mark: "rgba(20,19,18,.92)",
        soft: "rgba(20,19,18,.62)",
        faint: "rgba(20,19,18,.42)",
        bare: "rgba(20,19,18,.2)",
        shade: "rgba(20,19,18,.3)",
        lip: "rgba(255,255,255,.95)",
        bright: "rgba(255,255,255,1)",
        rim: "rgba(255,255,255,1)",
        away: "rgba(20,19,18,.1)",
      }
    : {
        tape: "#2B2927",
        head: "#403D3A",
        mark: "rgba(250,248,243,.94)",
        soft: "rgba(250,248,243,.6)",
        faint: "rgba(250,248,243,.4)",
        bare: "rgba(250,248,243,.2)",
        shade: "rgba(0,0,0,.72)",
        lip: "rgba(250,248,243,.3)",
        bright: "rgba(250,248,243,.58)",
        rim: "rgba(250,248,243,.42)",
        away: "rgba(0,0,0,.5)",
      };

type StripProps = {
  shift: number;
  moving: boolean;
  children: ReactNode;
};

/**
 * The scale of an upright tape, shifted in one piece. It asks for the tilt of its text in here, inside
 * the scene: that way the text is set before the camera takes its picture of the frame.
 */
const Upright = ({ shift, moving, children }: StripProps) => {
  const glide = useGlide();
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        transform: `translate(0px, ${shift.toFixed(3)}px)${glide(moving)}`,
      }}
    >
      {children}
    </div>
  );
};

/**
 * The same for a tape that runs sideways. Chrome sets text on whole pixels from top to bottom only, so it
 * needs no tilt. Looking for text to tilt among hundreds of marks would take a sixth of every frame.
 */
const Sideways = ({ shift, children }: StripProps) => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      transform: `translate(${shift.toFixed(3)}px, 0px)`,
    }}
  >
    {children}
  </div>
);

/** A fast tape is drawn as the shutter of a film at 60 frames a second sees it, at any frame rate. */
const SHUTTER = 60;

export function MetricTape({
  value: given,
  prefix = "",
  suffix,
  label,
  from,
  note,
  accent = SCENE_ACCENT,
  theme = "dark",
  background,
  scale = 1,
  speed = 1,
  delay = 0,
  fontFamily,
  fontWeight = 600,
  samples = 128,
}: MetricTapeProps) {
  // Without a value of your own it shows the sample, complete.
  const sample = given === undefined;
  const value = given ?? metricTapeSample.value;
  const after = suffix ?? (sample ? metricTapeSample.suffix : "");
  const meaning = label ?? (sample ? metricTapeSample.label : "");
  const before = from ?? (sample ? metricTapeSample.from : undefined);
  const small = note ?? (sample ? metricTapeSample.note : "");

  const { width, height } = useSceneConfig();
  const { isRendering } = useRemotionEnvironment();
  const frame = useSceneFrame();
  const own = fontFamily || SCENE_FONT;
  useSceneFont(own);
  useSceneMono();
  const id = useId().replaceAll(":", "");
  const style = sceneStyle(theme);
  const paint = paintFor(theme);
  const mono = monoStack();
  const family = `${familyOf(own)}, sans-serif`;
  const room = background ?? style.room;
  const aspect = width / height;
  const plan = planFor(aspect);
  const { upright, mark, edge, breadth, strips } = plan;

  const tape = makeTape(value, before);
  const t = Math.max(0, ((frame - delay) / SCENE_FPS) * speed);
  const when = (seconds: number) => delay / SCENE_FPS + seconds / speed;
  const { under, shown, moving } = readAt(tape, t);
  const sign = Math.sign(tape.perUnit);
  const perUnit = Math.abs(tape.perUnit);
  /** Where a value stands along the run once the tape has arrived. What has passed lies before the mark. */
  const rest = (v: number) => mark + (v - tape.end) * tape.perUnit;
  // The way the tape still has to go. The whole scale is shifted by it in one piece,
  // so no mark is moved by layout, which would place it on whole pixels.
  const shift = (tape.end - under) * tape.perUnit;
  /** Where a value stands right now. */
  const along = (v: number) => rest(v) + shift;

  // What the shutter sees of a fast tape: streaks as long as the way it makes while the shutter is open.
  const rate =
    (passed(t + 0.5 / SHUTTER) - passed(t - 0.5 / SHUTTER)) * SHUTTER * speed;
  const open = clamp(0.5 + rate / 3200, 0.5, 1);
  const streak = (Math.abs(rate) / SHUTTER) * open * 0.36;

  const Strip = upright ? Upright : Sideways;

  const text = (n: number, decimals?: number) =>
    write(n, tape.figure, decimals);
  const whole = (n: number) => `${prefix}${text(n)}${after}`;
  const ruler = useRuler(
    family,
    fontWeight,
    [...new Set(whole(tape.end) + whole(tape.start) + meaning)].join(""),
  );

  // Measured again with every new ruler: that is when the typeface has arrived.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  const join = useMemo(
    () => letterJoins({ family, weight: fontWeight, tracking: LABEL_SPACING }),
    // eslint-disable-next-line -- `ruler` is new once the typeface has arrived
    [ruler, family, fontWeight],
  );

  /* ---------------------------------------------------------------- layout */

  /** A box on the tape: along the run, across it. */
  const box = (u: number, v: number, du: number, dv: number): CSSProperties =>
    upright
      ? { position: "absolute", left: v, top: u + OVER, width: dv, height: du }
      : { position: "absolute", left: u + OVER, top: v, width: du, height: dv };
  /** A box in the room. */
  const set = (u: number, v: number, du: number, dv: number): CSSProperties =>
    upright
      ? { position: "absolute", left: edge + v, top: u, width: dv, height: du }
      : { position: "absolute", left: u, top: edge + v, width: du, height: dv };
  /** A groove filled with paint. The wall towards the lamp shades it, the lip across catches the light. */
  const groove = (fill: string, deep = 1.5): CSSProperties => ({
    background: fill,
    boxShadow: `inset ${deep}px ${deep}px 0 ${paint.shade}, ${deep * 0.75}px ${deep * 0.75}px 0 ${paint.lip}`,
  });
  const cut = (fill: string, deep = 1.5, lip = paint.lip): CSSProperties => ({
    color: fill,
    textShadow: `${-deep * 0.7}px ${-deep * 0.7}px 0 ${paint.shade}, ${deep * 0.75}px ${deep * 0.75}px 0 ${lip}`,
  });

  const length = plan.size[upright ? 1 : 0];
  const spacing = tape.minor * perUnit;
  // Every mark that comes into the picture on the way, from the start of the run to its end.
  // They are laid out once and stand still on the scale. Only the scale moves.
  const valueAt = (u: number) => tape.end + (u - mark) / tape.perUnit;
  const [low, high] = [
    valueAt(-OVER - TRAVEL - 80),
    valueAt(length + OVER + 80),
  ].sort((a, b) => a - b);
  const firstMark = Math.ceil((low as number) / tape.minor - 1e-6);
  const lastMark = Math.floor((high as number) / tape.minor + 1e-6);
  // A scale stays true to what it measures: a count has nothing before 0, a share nothing after 100.
  // There the tape ends, with a blank lead like a rule.
  const share = `${prefix}${after}`.includes("%");
  const floor = Math.min(tape.start, tape.end) >= 0 ? 0 : null;
  const ceiling = share && Math.max(tape.start, tape.end) <= 100 ? 100 : null;
  const within = (v: number) =>
    (floor === null || v > floor - 1e-9) &&
    (ceiling === null || v < ceiling + 1e-9);
  const marks = Array.from(
    { length: Math.max(0, lastMark - firstMark + 1) },
    (_, i) => firstMark + i,
  ).filter((i) => within(i * tape.minor));
  const [behind, ahead] = sign > 0 ? [floor, ceiling] : [ceiling, floor];
  // Layout counts in 64ths of a pixel. On that grid the scale inside can be set back
  // by exactly as much as the end of the tape has come in.
  const tapeFrom =
    behind === null
      ? -OVER
      : Math.round(clamp(along(behind) - LEAD, -OVER, length + OVER) * 64) / 64;
  const tapeTo =
    ahead === null
      ? length + OVER
      : clamp(along(ahead) + LEAD, -OVER, length + OVER);

  // The fine scale names every mark that has room for its number.
  // A figure without decimals is counted in whole units, so the fine scale names none between them.
  const unit = 10 ** -tape.figure.decimals;
  const fineWidth = text(tape.end, tape.minorDecimals).length * 15.2 + 30;
  const named =
    [1, 2, 5, 10, 20, 50].find(
      (n) =>
        n * spacing >= fineWidth &&
        (tape.figure.decimals > 0 || digitsOf((n * tape.minor) / unit) === 0),
    ) ?? 10;
  const fineDigits = digitsOf(named * tape.minor);
  const fineText = (n: number) => text(n, fineDigits);
  const majorSpace = tape.major * perUnit;
  const majorText = (n: number) => text(n, tape.majorDecimals);
  const majorChars = Math.max(
    majorText(tape.end).length,
    majorText(tape.start).length,
  );
  const majorSize = clamp(
    (upright ? 250 : Math.min(majorSpace, 5 * spacing) - 44) /
      (majorChars * 0.58),
    34,
    72,
  );
  const bandRoom = upright
    ? breadth - strips[0] - strips[1] - 120
    : majorSpace - 110;
  const bandSize = clamp(
    bandRoom / (majorChars * 0.58),
    56,
    upright ? 150 : 170,
  );

  /** A large figure keeps clear of the line where the tape began and of its caption. */
  const clearOfStart = (v: number) => {
    if (!tape.compared) return true;
    const d = sign * (v - tape.start) * perUnit;
    return upright
      ? d > bandSize + 70 || d < -110
      : d > majorText(v).length * 0.56 * bandSize + 90 || d < -280;
  };

  /** The large figure of the first mark would stand in the blank lead, beside the head that shows it. */
  const atLead = (v: number) => behind !== null && Math.abs(v - behind) < 1e-9;

  /* ------------------------------------------------------------------ tape */

  // What is cut into the tape stays as it is for the whole run. It is built once and kept,
  // so a frame has nothing to set but the way the tape has gone.
  const cutKey = JSON.stringify([
    value,
    before,
    prefix,
    after,
    accent,
    theme,
    plan.size,
    mono,
    id,
  ]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the key holds everything the scale is made of
  const engraved = useMemo(() => {
    const [fromAt, toAt] = [rest(tape.start), rest(tape.end)];

    // A groove is three shapes: the lip that catches the light, the paint, and the shade of the wall
    // towards the lamp. Grooves of one kind are one path.
    type Grooves = Map<
      string,
      { fill: string; lip: string[]; body: string[]; shade: string[] }
    >;
    const n = (x: number) => Number(x.toFixed(2));
    const rect = (x: number, y: number, w: number, h: number) =>
      `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`;
    const carve = (
      into: Grooves,
      fill: string,
      deep: number,
      [u, v, du, dv]: [number, number, number, number],
    ) => {
      const [x, y, w, h] = upright ? [v, u, dv, du] : [u, v, du, dv];
      const kind = `${fill} ${deep}`;
      const one = into.get(kind) ?? { fill, lip: [], body: [], shade: [] };
      into.set(kind, one);
      one.body.push(rect(x, y, w, h));
      if (!deep) return;
      const out = deep * 0.75;
      one.lip.push(
        rect(x + w, y + out, out, h),
        rect(x + out, y + h, w - out, out),
      );
      one.shade.push(rect(x, y, w, deep), rect(x, y + deep, deep, h - deep));
    };
    const shapes = (grooves: Grooves) =>
      [...grooves].map(([kind, { fill, lip, body, shade }]) => (
        <g key={kind}>
          <path d={lip.join("")} fill={paint.lip} />
          <path d={body.join("")} fill={fill} />
          <path d={shade.join("")} fill={paint.shade} />
        </g>
      ));
    const tick = (i: number) => {
      const [major, half] = [i % 10 === 0, i % 5 === 0];
      return {
        fill: major ? paint.mark : paint.soft,
        deep: major ? 2.5 : 1.5,
        long: major ? 136 : half ? 96 : 60,
        thick: major ? 9 : 5,
      };
    };

    // The marks repeat from one named mark to the next. A thousand small boxes are slow to film,
    // so one such stretch is drawn once and laid along the tape as a pattern.
    const period = 10 * spacing;
    const tile: Grooves = new Map();
    for (let k = 0; k <= 10; k += 1) {
      const u = k * spacing;
      const { fill, deep, long, thick } = tick(k);
      carve(tile, fill, deep, [u - thick, 0, thick, long]);
      const low = k % 5 === 0 ? 62 : 46;
      carve(tile, paint.soft, 1, [u - 3, breadth - low, 3, low]);
      // The half step between two fine marks.
      carve(tile, paint.faint, 0, [u - 2 - spacing / 2, breadth - 26, 2, 26]);
    }
    // The pattern starts at a named mark near the value. A scale stops where what it measures stops.
    const origin = rest(Math.round(tape.end / tape.major) * tape.major) + OVER;
    const begin =
      behind === null
        ? -TRAVEL - 80
        : Math.max(-TRAVEL - 80, rest(behind) + OVER - 10);
    const end =
      ahead === null
        ? length + 2 * OVER + 80
        : Math.min(length + 2 * OVER + 80, rest(ahead) + OVER + 3);

    // What does not repeat: the mark the value stands at, in colour, and a line at every large figure.
    const single: Grooves = new Map();
    const last = Math.round(tape.end / tape.minor);
    const reachedAt =
      Math.abs(last * tape.minor - tape.end) < tape.minor / 2 &&
      within(last * tape.minor)
        ? rest(last * tape.minor) + OVER
        : null;
    if (reachedAt !== null) {
      const { deep, long, thick } = tick(last);
      carve(single, accent, deep, [reachedAt - thick, 0, thick, long]);
    }
    const fine: ReactNode[] = [];
    const scales: ReactNode[] = [];
    for (const i of marks) {
      const v = i * tape.minor;
      const u = rest(v);
      const major = i % 10 === 0;
      const reached = Math.abs(v - tape.end) < tape.minor / 2;
      if (i % named === 0)
        fine.push(
          <tspan
            key={i}
            x={upright ? breadth - 73 : u + OVER + 9}
            y={upright ? u + OVER - 12 : breadth - 83}
          >
            {fineText(v)}
          </tspan>,
        );
      if (!major) continue;
      scales.push(
        <div
          key={`e${i}`}
          style={{
            position: "absolute",
            ...(upright
              ? { left: 74, top: u + OVER + 12 }
              : { left: u + OVER + 18, top: 74 }),
            fontSize: majorSize,
            lineHeight: 1,
            fontWeight: 600,
            letterSpacing: "-0.03em",
            whiteSpace: "nowrap",
            ...cut(paint.soft, 2, paint.bright),
          }}
        >
          {majorText(v)}
        </div>,
      );
      // Every named mark is cut in large as well, all along the tape.
      // It stands on the side that has passed, so it never runs under the mark and the last one stays in view.
      if (reached || !clearOfStart(v) || atLead(v)) continue;
      scales.push(
        <div
          key={`f${i}`}
          style={{
            position: "absolute",
            ...(upright
              ? { left: strips[0] + 64, bottom: length + OVER - u + 26 }
              : { right: length + OVER - u + 40, top: strips[0] + 74 }),
            fontSize: bandSize,
            lineHeight: 1,
            fontWeight: 600,
            letterSpacing: "-0.035em",
            whiteSpace: "nowrap",
            ...cut(paint.bare, 3, paint.bright),
          }}
        >
          {majorText(v)}
        </div>,
      );
      carve(single, paint.bare, 1, [
        u + OVER - 3,
        strips[0] + 54,
        3,
        breadth - strips[0] - strips[1] - 108,
      ]);
    }
    const run = length + 2 * OVER;
    // It is kept outside the tape: the camera hides a floating element in the picture of the screen,
    // and a pattern in there would be hidden with it.
    const pattern = (
      <pattern
        id={`${id}-marks`}
        patternUnits="userSpaceOnUse"
        {...(upright
          ? { x: 0, y: origin, width: breadth, height: period }
          : { x: origin, y: 0, width: period, height: breadth })}
      >
        {shapes(tile)}
      </pattern>
    );
    const cuts = (
      <svg
        aria-hidden="true"
        width={upright ? breadth : run}
        height={upright ? run : breadth}
        style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}
      >
        <path
          d={
            upright
              ? rect(0, begin, breadth, end - begin)
              : rect(begin, 0, end - begin, breadth)
          }
          fill={`url(#${id}-marks)`}
        />
        {reachedAt === null ? null : (
          // The mark of the value is cut in colour, over the one the pattern drew.
          <path
            d={
              upright
                ? rect(0, reachedAt - 10, 140, 13)
                : rect(reachedAt - 10, 0, 13, 140)
            }
            fill={paint.tape}
          />
        )}
        {shapes(single)}
        <text
          textAnchor={upright ? "end" : "start"}
          style={{
            font: `500 24px ${mono}`,
            letterSpacing: "0.02em",
            fill: paint.faint,
            textShadow: cut(paint.faint, 1).textShadow,
          }}
        >
          {fine}
        </text>
      </svg>
    );

    const stretch = tape.compared ? (
      <>
        {/* The way between before and now, laid in colour. */}
        <div
          style={{
            ...box(
              Math.min(fromAt, toAt),
              strips[0] + 18,
              Math.abs(toAt - fromAt),
              22,
            ),
            ...groove(accent, 3),
          }}
        />
        {/* Where it began. */}
        <div
          style={{
            ...box(fromAt - 6, 0, 6, breadth),
            ...groove(paint.soft, 1.5),
          }}
        />
        <div
          style={{
            position: "absolute",
            whiteSpace: "nowrap",
            ...(upright
              ? { left: strips[0] + 64, bottom: length + OVER - fromAt + 34 }
              : { right: length + OVER - fromAt + 40, top: strips[0] + 84 }),
            font: `500 34px/1.2 ${mono}`,
            letterSpacing: "0.12em",
            ...cut(paint.soft, 1.5),
          }}
        >
          BEFORE
        </div>
      </>
    ) : null;
    return {
      pattern,
      cut: (
        <>
          {cuts}
          {scales}
          {stretch}
        </>
      ),
    };
    // eslint-disable-next-line -- `cutKey` stands for everything in the picture
  }, [cutKey]);

  // The head is as large as what stands on it: figure, line and note.
  const headAcross = breadth - strips[0] - strips[1];
  const pad = upright ? 58 : 64;
  const most = (upright ? headAcross : plan.head) - 2 * pad;
  const widest = ruler
    ? Math.max(ruler(whole(tape.end)), ruler(whole(tape.start)))
    : 0;
  const labelWide = ruler ? ruler(meaning, -0.02) * plan.label : 0;
  const labelLines = Math.max(1, Math.ceil(labelWide / most));
  const noteWide = [...small].length * NOTE * 0.6;
  const noteLines = Math.max(1, Math.ceil(noteWide / most));
  // Every further line of the label leaves less height for the figure.
  const tall = plan.figure - (labelLines - 1) * 60;
  const figureSize = widest ? clamp(most / widest, 60, tall) : tall;
  /** A text that wraps is balanced, so it is about as wide as its share of one line. */
  const block = (wide: number, lines: number) =>
    lines > 1 ? Math.min(most, (wide / lines) * 1.18) : wide;
  const content = Math.max(
    widest * figureSize,
    meaning ? block(labelWide, labelLines) : 0,
    small ? block(noteWide, noteLines) : 0,
  );
  const stack =
    figureSize * 0.98 +
    (meaning ? figureSize * 0.06 + labelLines * plan.label * 1.14 : 0) +
    (small ? 18 + noteLines * NOTE * 1.42 : 0);
  const head = upright
    ? clamp(stack + 150, plan.headMin, plan.head)
    : clamp(content + 2 * pad + 12, plan.headMin, plan.head);

  if (!ruler) return <AbsoluteFill style={{ background: room }} />;

  /* ---------------------------------------------------------------- camera */

  const across = edge + breadth / 2;
  // The camera keeps its angle. It slides a little along the tape, from the edge to the head, and comes
  // slightly closer. Where it ends follows the head. A long figure leaves less way to slide.
  const far = upright
    ? 1300
    : aspect < 1.2
      ? clamp((305 + head) / 0.76, 1350, 1760)
      : clamp((580 + head) / 0.955, 1850, 1990);
  // A short value has a short head. The closing picture then goes closer, so that the head still
  // takes more than half of its width. The opening stays where it is for every value.
  const near = Math.min(far, Math.max(head / 0.5, aspect < 1.2 ? 1100 : 1340));
  const closing = upright
    ? { wide: far, at: head / 2 - 230 }
    : {
        wide: near,
        at: head / 2 - ((aspect < 1.2 ? 200 : 158) * near) / far,
      };
  const figureEnd = 136 + widest * figureSize;
  const openingWide = far * 1.035;
  const need = figureEnd - 0.37 * openingWide;
  const openingAt = clamp(
    need,
    Math.min(aspect < 1.2 ? 120 : 170, closing.at),
    closing.at,
  );
  // A figure that does not fit beside the scale: the opening looks where the closing does.
  const tight = clamp((need - closing.at) / 150);
  const point = (u: number, v: number): [number, number] =>
    upright ? [v, u] : [u, v];
  // Two pictures: at the edge with the scale sharp, and on the head. Between them the sharpness
  // goes over to the figure as soon as the tape takes off and its marks become streaks.
  const first: Shot = upright
    ? {
        at: when(0),
        hold: 0.3 / speed,
        on: point(mark + 40, edge + 520),
        wide: 1345 / scale,
        turn: 7,
        tilt: 31,
        roll: -1.2,
        blur: 1.25,
        sharp: 0.45,
      }
    : {
        at: when(0),
        hold: 0.3 / speed,
        on: point(mark + openingAt, mix(edge + 150, across + 14, tight)),
        wide: openingWide / scale,
        turn: 12,
        tilt: 27,
        roll: -1.6,
        blur: 1.25,
        sharp: 0.45,
      };
  const last: Shot = upright
    ? {
        at: when(RUN.brake + 0.4),
        on: point(mark + closing.at, across + 10),
        wide: closing.wide / scale,
        turn: 7,
        tilt: 31,
        roll: -1.2,
        sharp: 1,
        blur: 0.75,
        light: 1.06,
      }
    : {
        at: when(RUN.brake + 0.4),
        on: point(mark + closing.at, across + 14),
        wide: closing.wide / scale,
        turn: 12,
        tilt: 27,
        roll: -1.6,
        sharp: 1,
        blur: 0.75,
        light: 1.06,
      };
  const part = (a: number | undefined, b: number | undefined, k: number) =>
    mix(a ?? 0, b ?? 0, k);
  const [a, b] = [first.on as [number, number], last.on as [number, number]];
  const shots: Shot[] = [
    first,
    {
      ...last,
      at: when(RUN.start + 1.05),
      hold: 0,
      on: [part(a[0], b[0], 0.4), part(a[1], b[1], 0.4)],
      wide: part(first.wide, last.wide, 0.3),
    },
    last,
  ];

  const landed = smooth(progress(t, RUN.brake + 0.05, RUN.brake + 0.6));

  return (
    <CameraMove
      size={plan.size}
      radius={0}
      room={room}
      lightsOn={0.3 / speed}
      samples={isRendering ? samples : undefined}
      shots={shots}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: room,
          fontFamily: family,
          color: style.text.main,
        }}
      >
        <svg width="0" height="0" style={{ position: "absolute" }}>
          <title>shutter</title>
          <filter id={id} x="-2%" y="-2%" width="104%" height="104%">
            <feGaussianBlur
              stdDeviation={upright ? `0 ${streak}` : `${streak} 0`}
            />
          </filter>
          {engraved.pattern}
        </svg>

        {/* The tape: one strip. It runs out of the picture, or ends where its scale ends. */}
        <div
          data-lift={LIFT.tape}
          style={{
            ...set(tapeFrom, 0, Math.max(0, tapeTo - tapeFrom), breadth),
            background: paint.tape,
            borderRadius: 6,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              position: "absolute",
              ...(upright
                ? { left: 0, top: -OVER - tapeFrom, width: breadth }
                : { top: 0, left: -OVER - tapeFrom, height: breadth }),
              [upright ? "height" : "width"]: length + 2 * OVER,
              filter: streak > 0.7 ? `url(#${id})` : undefined,
            }}
          >
            {/* Two fine lines that run along the scales. */}
            <div
              style={{
                ...box(-OVER, strips[0] - 2, length + 2 * OVER, 2),
                background: paint.bare,
              }}
            />
            <div
              style={{
                ...box(-OVER, breadth - strips[1], length + 2 * OVER, 2),
                background: paint.bare,
              }}
            />
            <Strip shift={shift} moving={moving}>
              {engraved.cut}
            </Strip>
          </div>
        </div>

        {/* The mark: a bar across the tape. Its edge is where the reading is taken. */}
        <div
          data-lift={LIFT.head}
          style={{
            ...set(mark, -56, BAR, breadth + 112),
            background: accent,
            borderRadius: 5,
          }}
        />

        {/* The reading head. It stands still and shows the division that has just passed. */}
        <div
          data-lift={LIFT.head}
          style={{
            ...set(mark + BAR, strips[0], head, headAcross),
            background: paint.head,
            borderRadius: 16,
            boxShadow: `inset 4px 4px 0 ${paint.rim}, inset -4px -4px 0 ${paint.away}`,
            boxSizing: "border-box",
            padding: `0 ${pad}px`,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              fontSize: figureSize,
              lineHeight: 0.98,
              fontWeight,
              letterSpacing: `${FIGURE_SPACING}em`,
              fontVariantNumeric: "tabular-nums",
              whiteSpace: "nowrap",
              marginLeft: -figureSize * 0.02,
            }}
          >
            {whole(shown)}
          </div>
          {meaning ? (
            <div
              style={{
                marginTop: figureSize * 0.06,
                fontSize: plan.label,
                lineHeight: 1.14,
                fontWeight,
                letterSpacing: `${LABEL_SPACING}em`,
                textWrap: "balance",
                color: style.text.main,
              }}
            >
              {join(meaning)}
            </div>
          ) : null}
          {small ? (
            <div
              style={{
                marginTop: 18,
                font: `500 ${NOTE}px/1.42 ${mono}`,
                color: style.text.soft,
                textWrap: "balance",
                opacity: mix(0.35, 1, landed),
              }}
            >
              {small}
            </div>
          ) : null}
        </div>
      </div>
    </CameraMove>
  );
}
