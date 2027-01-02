"use client";

import {
  type CSSProperties,
  memo,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AbsoluteFill, useDelayRender, useRemotionEnvironment } from "remotion";
import {
  SCENE_FPS,
  useCompositionFrames,
  useSceneConfig,
  useSceneFrame,
} from "@/lib/rolldot/frame-rate";
import { SCENE_FONT, useSceneFont } from "@/lib/rolldot/scene-font";
import { CameraMove, type Shot } from "../camera-move";
import {
  arrange,
  cue,
  type Layout,
  NAME_TRACKING,
  PITCH,
  type Ruler,
} from "./layout";
import { type Logo, readLogo } from "./logo";

export { dotWallSeconds } from "./layout";

/**
 * The end of a launch film: your logo, one sentence and your address on a wall of fine dots, filmed by Camera Move.
 * The dots inside your symbol light up in close-up and grow until the shape is closed. Then a wave of light runs
 * across the wall and writes the rest behind its front.
 */
export interface DotWallProps {
  /** Your logo with a transparent background, as a file, `staticFile("logo.svg")`, or as the source of an SVG. On a dark wall take the version for dark backgrounds. Colours and shape stay as they are. */
  logo?: string;
  /** Sets your name beside the logo, if the file holds only the symbol. */
  name?: string;
  /** One short sentence. */
  line?: string;
  /** Where people find you, for example your domain. */
  address?: string;
  /** Text and dots. */
  ink?: string;
  /** The wall. Dark or light, the light follows. */
  background?: string;
  /** Typeface. Load it yourself; Instrument Sans by default, that one comes along. */
  fontFamily?: string;
  /** Has to be one of the weights you load. `name` is set in 600 if the typeface has it. */
  fontWeight?: number;
  /** Frames (at 30 fps) before the logo starts. The wall is there from the beginning. */
  delay?: number;
  /** 2 is twice as fast. */
  speed?: number;
  /** Pictures averaged into every rendered frame. More is smoother and slower. */
  samples?: number;
}

const SAMPLE = {
  logo: '<svg viewBox="0 0 24 24" fill="none" stroke="#FF5834" stroke-width="3.4" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-4.2-7"/><path d="M12 12h.01" stroke-width="5"/></svg>',
  name: "Tenure",
  line: "Keep the customers you have.",
  address: "tenure.example",
};

/* ------------------------------------------------------------------ numbers */

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const progress = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const smooth = (k: number) => k * k * (3 - 2 * k);
const bell = (x: number) => Math.exp(-x * x);
const random = (i: number, j: number) => {
  const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Radius of a dot at rest, of the largest in the wave, of one that glows in the symbol, and of one that has closed the gaps to its neighbours. */
const DOT = { quiet: 1.7, loud: 5.9, lit: 5.2, full: PITCH * 0.76 };
/** How bright the wave stays when it has come to rest. */
const REST = 0.8;
/** Dots of about the same size are drawn as one path. With fewer steps they would visibly change in jumps. */
const STEPS = 150;

/* --------------------------------------------------------------------- font */

const GENERIC = /^(system-ui|(ui-)?(sans-serif|serif|monospace))$/;

const familyOf = (name: string) =>
  /[,"']/.test(name) || GENERIC.test(name) ? name : JSON.stringify(name);

/** The typefaces of a list, without "sans-serif" and the like. */
const named = (family: string) =>
  family
    .split(",")
    .map((name) => name.trim())
    .filter((name, i) => i === 0 || !GENERIC.test(name));

/** Whether the browser draws this text in one of these typefaces by now, loaded or installed: then it does not matter what stands behind them. */
const has = (names: string[], weight: number, text: string) => {
  const c = document.createElement("canvas").getContext("2d");
  if (!c) return true;
  const [a, b] = ["monospace", "serif"].map((rest) => {
    c.font = `${weight} 100px ${names.join(", ")}, ${rest}`;
    return c.measureText(text).width;
  });
  return a === b;
};

/**
 * Whether any letter of this text is drawn in one of these typefaces by now. It may hold nothing but figures, or another alphabet
 * than ours. A sign that is as wide in one stand-in as in the other tells nothing.
 */
const comes = (names: string[], weight: number, text: string) => {
  const telling = [...new Set(text)].filter(
    (letter) => !has(['"nobody has this"'], weight, letter),
  );
  return (
    !telling.length || telling.some((letter) => has(names, weight, letter))
  );
};

const rulerFor =
  (family: string, weight: number): Ruler =>
  (s, px, tracking, bold) => {
    const c = document.createElement("canvas").getContext("2d");
    if (!c) return s.length * px * 0.5;
    c.font = `${bold ? 600 : weight} ${px}px ${family}`;
    const own = "letterSpacing" in c;
    if (own) c.letterSpacing = `${tracking * px}px`;
    return c.measureText(s).width + (own ? 0 : [...s].length * tracking * px);
  };

type Ready = { key: string; source: string; ruler: Ruler; logo: Logo };

/** Measures the logo and the text once both are there. No frame leaves before that. */
const useMeasures = (
  source: string,
  family: string,
  weight: number,
  text: string,
) => {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const { isRendering } = useRemotionEnvironment();
  const waiting = useRef<number | null>(null);
  const [ready, setReady] = useState<Ready | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const key = JSON.stringify([source, family, weight, text]);
  useLayoutEffect(() => {
    let live = true;
    waiting.current ??= delayRender(
      "Dot Wall is waiting for its logo and typeface",
    );
    const fail = (message: string) => {
      if (!live) return;
      if (isRendering) cancelRender(new Error(message));
      else setProblem(message);
    };
    const wait = async () => {
      setProblem(null);
      const logo = await readLogo(source).catch(() => null);
      if (!live) return;
      if (!logo)
        return fail(
          `Dot Wall: the logo ${source.trim().startsWith("<") ? "is not a valid SVG" : `${source} was not found`}. Use staticFile("logo.svg") for a file in your public folder.`,
        );
      const start = Date.now();
      const measure = () =>
        setReady({ key, source, logo, ruler: rulerFor(family, weight) });
      // Without any text there is no typeface to wait for.
      if (!text) return measure();
      let shown = false;
      while (live) {
        // Starts typefaces that are declared in CSS. Others announce themselves only once they are loaded.
        await Promise.race([
          Promise.all(
            [weight, 600].map((w) =>
              document.fonts.load(`${w} 100px ${family}`, text),
            ),
          ).catch(() => []),
          new Promise((next) => setTimeout(next, 1000)),
        ]);
        if (!live) return;
        const late = Date.now() - start;
        // Other alphabets can come as files of their own, a little later. An emoji never comes.
        // After a while the next typeface of the list will do.
        const names = named(family).slice(0, late > 3000 ? undefined : 1);
        if (
          comes(names, weight, text) &&
          (late > 3000 || has(names, weight, text))
        )
          return measure();
        if (isRendering && late > 20_000)
          return fail(
            `Dot Wall: the typeface ${family} did not arrive. Load it before you use it and check how its name is written.`,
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
  }, [
    key,
    source,
    text,
    family,
    weight,
    isRendering,
    delayRender,
    cancelRender,
  ]);
  // The camera has asked for its own time by now, so nothing slips through in between.
  useLayoutEffect(() => {
    if (ready?.key !== key || waiting.current === null) return;
    continueRender(waiting.current);
    waiting.current = null;
  }, [ready, key, continueRender]);
  useLayoutEffect(
    () => () => {
      if (waiting.current !== null) continueRender(waiting.current);
      waiting.current = null;
    },
    [continueRender],
  );
  return { ready, problem };
};

/* --------------------------------------------------------------------- dots */

/** Everything about a dot that never changes. */
type Dot = {
  /** Draws nothing but its round end: a dot as wide as the line. */
  d: string;
  /** Distance from the middle of the symbol. */
  far: number;
  /** 0 next to the text, 1 where the wave may shine at full strength. */
  free: number;
  noise: number;
};
type Inner = Dot & { inSymbol: boolean; late: number };

const wallDots = ({ size: [W, H], center: [cx, cy], content }: Layout) => {
  const dots: Dot[] = [];
  for (let j = 0; j * PITCH < H; j++)
    for (let i = 0; i * PITCH < W; i++) {
      const [x, y] = [(i + 0.5) * PITCH, (j + 0.5) * PITCH];
      const away = Math.hypot(
        Math.max(content.x - x, 0, x - content.x - content.w),
        Math.max(content.y - y, 0, y - content.y - content.h - 10),
      );
      dots.push({
        d: `M${x} ${y}h0`,
        far: Math.hypot(x - cx, (y - cy) * 1.12),
        free: smooth(clamp((away - 24) / 250)),
        noise: random(i, j),
      });
    }
  return dots;
};

const innerDots = (layout: Layout) => {
  const { symbol, content, center, headBottom, lines, address } = layout;
  const dots: Inner[] = [];
  const last = address[0] ? address[0].y - address[0].size : Infinity;
  const [i0, i1] = [content.x, content.x + content.w].map((x) =>
    Math.floor(x / PITCH),
  ) as [number, number];
  const [j0, j1] = [content.y, content.y + content.h + 30].map((y) =>
    Math.floor(y / PITCH),
  ) as [number, number];
  for (let j = j0 - 1; j <= j1 + 1; j++)
    for (let i = i0 - 1; i <= i1 + 1; i++) {
      const [x, y] = [(i + 0.5) * PITCH, (j + 0.5) * PITCH];
      dots.push({
        d: `M${x} ${y}h0`,
        far: Math.hypot(x - center[0], y - center[1]),
        free: 1,
        noise: random(i, j),
        inSymbol:
          x < symbol.x + symbol.w + PITCH / 2 &&
          y < symbol.y + symbol.h + PITCH,
        // The sentence follows the name, the address follows the sentence.
        late:
          y > last
            ? lines.length
              ? 190
              : 95
            : y > headBottom + PITCH
              ? 95
              : 0,
      });
    }
  return dots;
};

const collect = () => {
  const bins: string[] = Array.from({ length: STEPS + 1 }, () => "");
  return {
    bins,
    add: (d: string, k: number) => {
      const n = Math.round(clamp(k) * STEPS);
      if (n) bins[n] += d;
    },
  };
};
const Dots = ({
  bins,
  most,
  opacity,
}: {
  bins: string[];
  most: number;
  opacity?: (k: number) => number;
}) => (
  <g fill="none" strokeLinecap="round">
    {bins.map((d, n) =>
      d ? (
        <path
          key={n}
          d={d}
          strokeWidth={(2 * most * n) / STEPS}
          strokeOpacity={opacity?.(n / STEPS)}
        />
      ) : null,
    )}
  </g>
);

const fill: CSSProperties = { position: "absolute", inset: 0 };

const Quiet = memo(({ ink, id }: { ink: string; id: string }) => (
  <svg aria-hidden width="100%" height="100%" style={fill}>
    <defs>
      <pattern
        id={id}
        width={PITCH}
        height={PITCH}
        patternUnits="userSpaceOnUse"
      >
        <circle cx={PITCH / 2} cy={PITCH / 2} r={DOT.quiet} fill={ink} />
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill={`url(#${id})`} fillOpacity={0.27} />
  </svg>
));
Quiet.displayName = "Quiet";

/* --------------------------------------------------------------------- wall */

const Wall = ({
  layout,
  logo,
  ink,
  background,
  fontFamily,
  fontWeight,
  delay,
  speed,
}: {
  layout: Layout;
  logo: Logo;
  ink: string;
  background: string;
  fontFamily: string;
  fontWeight: number;
  delay: number;
  speed: number;
}) => {
  // Every copy the camera makes of the wall needs names of its own.
  const id = useId().replaceAll(/[^a-zA-Z0-9]/g, "");
  const t = ((useSceneFrame() - delay) / SCENE_FPS) * speed;
  const { size, symbol, content, rest, reach, lines, address, name } = layout;
  const wall = useMemo(() => wallDots(layout), [layout]);
  const inner = useMemo(() => innerDots(layout), [layout]);

  // The wave starts fast, gets slower and stays as a quiet ring of light.
  const run = progress(t, cue.wave, cue.rest);
  const since = Math.max(0, t - cue.wave);
  const front =
    mix(-170, rest, 1 - (1 - run) ** 1.9) + 60 * (1 - Math.exp(-since / 4.2));
  const power =
    smooth(progress(t, cue.wave - 0.05, cue.wave + 0.18)) *
    mix(1, REST, smooth(progress(run, 0.35, 1)));
  // The letters close behind the front, even where the wave itself never gets.
  const filled =
    front +
    Math.max(330, reach + 330 - rest) * smooth(progress(run, 0.1, 0.75));
  const done = run >= 1;

  const waves = collect();
  if (power > 0)
    for (const dot of wall) {
      const x = dot.far - front;
      if (x > 330) continue;
      // A bright front and two weaker ones behind it.
      const w =
        bell(x / (x > 0 ? 170 : 230)) +
        0.56 * bell((x + 400) / 120) +
        0.4 * bell((x + 730) / 95);
      if (w < 0.03) continue;
      const passed = smooth(clamp((40 - x) / 220));
      waves.add(
        dot.d,
        Math.min(1, w) *
          power *
          mix(0.05, 1, 1 - passed * (1 - dot.free)) *
          (0.9 + 0.1 * dot.noise),
      );
    }

  // In the logo every dot grows until it touches its neighbours and the surface is closed.
  const grown = collect();
  const radius = Math.hypot(symbol.w, symbol.h) / 2;
  if (!done)
    for (const dot of inner) {
      let r = 0;
      if (dot.inSymbol) {
        const far = dot.far / radius;
        const from = cue.ignite + far * 0.78 + dot.noise * 0.09;
        const on = progress(t, from, from + 0.3);
        const pop = on > 0 ? 1 - Math.exp(-5.5 * on) * Math.cos(6.4 * on) : 0;
        const close = progress(
          t,
          cue.fuse + far * 0.16,
          cue.fuse + 0.36 + far * 0.1,
        );
        r = pop * mix(DOT.lit, DOT.full, smooth(close));
      } else r = DOT.full * smooth(clamp((filled - dot.late - dot.far) / 240));
      grown.add(dot.d, r / DOT.full);
    }

  const flash = bell((t - cue.wave - 0.02) / 0.16);
  const lit =
    smooth(progress(t, cue.ignite, cue.fuse)) *
    (1 - smooth(progress(t, cue.wave + 0.3, cue.wave + 1.8)));
  const middle = Math.min(symbol.w, symbol.h) * 0.6;
  return (
    <div
      style={{
        position: "relative",
        width: size[0],
        height: size[1],
        overflow: "hidden",
        background,
        color: ink,
      }}
    >
      <Quiet ink={ink} id={`${id}q`} />
      {/* Behind the text the quiet dots step back, without an edge. */}
      <div
        style={{
          position: "absolute",
          left: content.x - 60,
          top: content.y - 50,
          width: content.w + 120,
          height: content.h + 110,
          borderRadius: 220,
          background,
          filter: "blur(70px)",
          opacity: 0.96 * smooth(progress(t, cue.wave + 0.05, cue.wave + 1)),
        }}
      />
      <svg aria-hidden width="100%" height="100%" style={fill}>
        <defs>
          <mask
            id={`${id}m`}
            maskUnits="userSpaceOnUse"
            x={0}
            y={0}
            width={size[0]}
            height={size[1]}
          >
            <g stroke="#fff">
              <Dots bins={grown.bins} most={DOT.full} />
            </g>
          </mask>
        </defs>
        <g stroke={ink}>
          <Dots
            bins={waves.bins}
            most={DOT.loud}
            opacity={(k) => mix(0.18, 0.76, k)}
          />
        </g>
      </svg>
      <div style={{ ...fill, mask: done ? undefined : `url(#${id}m)` }}>
        {/* biome-ignore lint/performance/noImgElement: the camera waits for it by itself */}
        <img
          alt=""
          src={logo.src}
          style={{
            position: "absolute",
            left: layout.logo.x,
            top: layout.logo.y,
            width: layout.logo.w,
            height: layout.logo.h,
            maxWidth: "none",
          }}
        />
        <svg
          aria-hidden
          width="100%"
          height="100%"
          style={{ ...fill, fontFamily, fontWeight }}
          fill="currentColor"
        >
          {name ? (
            <text
              x={name.x}
              y={name.y}
              fontSize={name.size}
              fontWeight={600}
              letterSpacing={name.size * NAME_TRACKING}
            >
              {name.text}
            </text>
          ) : null}
          {[...lines, ...address].map((row, i) => (
            <text
              key={row.y}
              x={row.x}
              y={row.y}
              fontSize={row.size}
              letterSpacing={row.size * row.tracking}
              fillOpacity={i < lines.length ? 1 : 0.86}
            >
              {row.text}
            </text>
          ))}
        </svg>
      </div>
      <div
        data-shot="symbol"
        data-glow={0.32 * lit + 0.6 * flash}
        style={{
          position: "absolute",
          left: layout.center[0] - middle / 2,
          top: layout.center[1] - middle / 2,
          width: middle,
          height: middle,
          color: logo.glow ?? ink,
        }}
      />
    </div>
  );
};

/* ---------------------------------------------------------------- component */

export function DotWall({
  logo = SAMPLE.logo,
  name = logo === SAMPLE.logo ? SAMPLE.name : undefined,
  line = logo === SAMPLE.logo ? SAMPLE.line : undefined,
  address = logo === SAMPLE.logo ? SAMPLE.address : undefined,
  ink = "#FAF8F3",
  background = "#0A0909",
  fontFamily,
  fontWeight = 500,
  delay = 0,
  speed = 1,
  samples = 128,
}: DotWallProps) {
  const { width, height } = useSceneConfig();
  // The video's own rate.
  const fps = useCompositionFrames()(SCENE_FPS);
  const { isRendering } = useRemotionEnvironment();
  const text = [name, line, address].join("");
  // A logo on its own needs no typeface.
  const own = fontFamily || (text ? SCENE_FONT : "sans-serif");
  useSceneFont(own);
  const family = familyOf(own);
  const { ready, problem } = useMeasures(
    logo,
    family,
    fontWeight,
    [...new Set(text)].join(""),
  );
  const aspect = width / height;
  // Never the logo from before with the name of the next one.
  const current = ready?.source === logo ? ready : null;
  const layout = useMemo(
    () =>
      current
        ? arrange({
            logo: current.logo,
            name,
            line,
            address,
            ruler: current.ruler,
            aspect,
          })
        : null,
    [current, name, line, address, aspect],
  );
  if (problem)
    return (
      <AbsoluteFill
        style={{
          background,
          color: ink,
          padding: "6%",
          font: `500 ${width / 48}px/1.45 system-ui, sans-serif`,
        }}
      >
        {problem}
      </AbsoluteFill>
    );
  if (!current || !layout) return <AbsoluteFill style={{ background }} />;

  const when = (t: number) => delay / SCENE_FPS + t / speed;
  const { close, wide, content, upright } = layout;
  const start: Omit<Shot, "at"> = {
    hold: 0.4 / speed,
    on: "symbol",
    wide: 300 * Math.sqrt(close),
    shift: [20, 6],
    turn: 27,
    tilt: 50,
    roll: -6,
  };
  const near = Math.max(
    (upright ? 560 : 690) * close,
    layout.symbol.h * 1.5 * aspect,
  );
  return (
    <CameraMove
      size={layout.size}
      radius={0}
      room={background}
      lightsOn={0.18}
      // With few frames a second a fast dot lands where its neighbour just was, and the wall seems to run backwards.
      // An open shutter turns those dots into streaks. Slow ones and the last picture stay as they are.
      shutter={clamp((30 * speed) / fps, 0.5, 1)}
      samples={isRendering ? samples : undefined}
      shots={[
        // The same view twice: the camera waits as long as the dots do.
        ...(delay > 0 ? [{ ...start, at: 0, hold: 0 }] : []),
        { ...start, at: when(0) },
        {
          at: when(1.5),
          hold: 0.25 / speed,
          on: "symbol",
          wide: near,
          // Leaves room on the right, where the name is about to appear.
          shift: [near * (upright ? -0.1 : -0.24), 8],
          turn: 20,
          tilt: 43,
          roll: -4,
        },
        {
          at: when(4.9),
          on: [content.x + content.w / 2, content.y + content.h / 2],
          wide,
          turn: 6,
          tilt: 21,
          roll: -0.8,
          sharp: 1,
          blur: 0.6,
          light: 1.04,
        },
      ]}
    >
      <Wall
        layout={layout}
        logo={current.logo}
        ink={ink}
        background={background}
        fontFamily={family}
        fontWeight={fontWeight}
        delay={delay}
        speed={speed}
      />
    </CameraMove>
  );
}
