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
import { letterJoins } from "@/lib/rolldot/letter-joins";
import { SCENE_FONT, useSceneFont } from "@/lib/rolldot/scene-font";
import {
  monoStack,
  SCENE_ACCENT,
  SCENE_MONO,
  type SceneTheme,
  sceneStyle,
  useSceneMono,
} from "@/lib/rolldot/scene-style";
import { CameraMove, type Shot } from "../camera-move";
import {
  arrange,
  cue,
  type Layout,
  lampAt,
  NAME_TRACKING,
  type Row,
  RUN,
  type Ruler,
  TAGLINE_TRACKING,
} from "./layout";

export { logoCloseSeconds } from "./layout";

/**
 * The last picture of a launch film: your logo, one sentence and your address stand as a relief on a wall,
 * filmed by Camera Move. The lamp comes in low from the left and climbs. First only the edges catch its light,
 * then long shadows swing round and shrink, and the colour arrives last.
 */
export interface LogoCloseProps {
  /** Your logo with a transparent background, as a file, `staticFile("logo.svg")`, or as the source of an SVG. Its shape is what stands on the wall. */
  logo?: string;
  /** Your name as text, beside the logo or instead of it. */
  name?: string;
  /** One short sentence. */
  tagline?: string;
  /** Where people find you, or what they should do next. */
  url?: string;
  /** A picture without transparency stands on the wall as a tile with round corners. Files that end in .jpg do so by themselves. */
  tile?: boolean;
  /** The one colour: the address. */
  accent?: string;
  /** A dark wall or a light one behind your logo. */
  theme?: SceneTheme;
  /** The wall, fully lit. */
  background?: string;
  /** What the lamp shows of the wall: a fine grain, or one joint between two panels. */
  wall?: "grain" | "joint";
  /** Size of logo and text. */
  scale?: number;
  /** 2 is twice as fast. */
  speed?: number;
  /** Frames (at 30 fps) before the lamp starts. The wall is there from the beginning. */
  delay?: number;
  /** Typeface. Load it yourself; Instrument Sans by default, that one comes along. */
  fontFamily?: string;
  /** Pictures averaged into every rendered frame. More is smoother and slower. */
  samples?: number;
}

/** The mark of the invented brand the samples use, in your accent. */
export const logoCloseSample = (accent: string = SCENE_ACCENT) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="${/^#[0-9a-f]{3,8}$/i.test(accent) ? accent : SCENE_ACCENT}" stroke-width="3.4" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-4.2-7"/><path d="M12 12h.01" stroke-width="5"/></svg>`;

const SAMPLE = {
  name: "Tenure",
  tagline: "Keep the customers you have.",
  url: "tenure.example",
};

/* ------------------------------------------------------------------ numbers */

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

type Box = { x: number; y: number; w: number; h: number };

/** A colour, as light as the lamp leaves it. In sRGB, like the filters. */
const lit = (hex: readonly [number, number, number], k: number) =>
  `rgb(${hex.map((v) => Math.round(clamp(v * k, 0, 255))).join(" ")})`;

let probe: CanvasRenderingContext2D | null = null;
/** Any CSS colour as three numbers. The browser parses, nothing is read from a picture. */
const parse = (css: string): [number, number, number] => {
  probe ??= document.createElement("canvas").getContext("2d");
  if (!probe) return [128, 128, 128];
  probe.fillStyle = "#000";
  probe.fillStyle = css;
  const hex = probe.fillStyle;
  const m = /^#(..)(..)(..)/.exec(hex);
  if (m)
    return [1, 2, 3].map((i) => parseInt(m[i] ?? "80", 16)) as [
      number,
      number,
      number,
    ];
  const n = /rgba?\(([^)]+)\)/
    .exec(hex)?.[1]
    ?.split(/[ ,/]+/)
    .map(Number);
  return n ? [n[0] ?? 128, n[1] ?? 128, n[2] ?? 128] : [128, 128, 128];
};

/* --------------------------------------------------------------- what is set */

const GENERIC = /^(system-ui|(ui-)?(sans-serif|serif|monospace))$/;
const familyOf = (name: string) =>
  /[,"']/.test(name) || GENERIC.test(name) ? name : JSON.stringify(name);

/** A path, an address or the source of an SVG, as something an image can load. */
const sourceOf = (logo: string) => {
  const svg = logo.trim();
  if (!svg.startsWith("<")) return logo;
  const named = /<svg[^>]*\sxmlns\s*=/.test(svg)
    ? svg
    : svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(named)}`;
};

/** Whether the logo lies at another address than the film. The camera only films such a picture when its server allows it. */
const foreign = (src: string | null) => {
  if (!src || /^(data|blob):/i.test(src) || typeof location === "undefined")
    return false;
  try {
    return new URL(src, location.href).origin !== location.origin;
  } catch {
    return false;
  }
};

const load = (src: string, shared: boolean) => {
  const img = new Image();
  if (shared) img.crossOrigin = "anonymous";
  img.src = src;
  return img.decode().then(
    () => img,
    () => null,
  );
};

const WEIGHT = { name: 600, tagline: 550, url: 500 } as const;

/** Whether the browser draws this text in the typeface by now. Measured, not read from pixels. */
const arrived = (family: string, weight: number, text: string) => {
  const c = document.createElement("canvas").getContext("2d");
  if (!c) return true;
  const [a, b] = ["monospace", "serif"].map((rest) => {
    c.font = `${weight} 100px ${family}, ${rest}`;
    return c.measureText(text || "iiii").width;
  });
  return a === b;
};

type Ready = {
  key: string;
  /** Width and height of the logo file. Only its size is ever asked for. */
  logo: readonly [number, number] | null;
  ruler: Ruler;
};

/** Waits for the logo and the typefaces, then measures. No frame leaves before that. */
const useMeasures = (
  src: string | null,
  sans: string,
  mono: string,
  text: string,
) => {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const { isRendering } = useRemotionEnvironment();
  const waiting = useRef<number | null>(null);
  const [ready, setReady] = useState<Ready | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const key = JSON.stringify([src, sans, mono, text]);
  useLayoutEffect(() => {
    let live = true;
    waiting.current ??= delayRender(
      "Logo Close is waiting for its logo and typefaces",
    );
    const fail = (message: string) => {
      if (!live) return;
      if (isRendering) cancelRender(new Error(message));
      else setProblem(message);
    };
    const wait = async () => {
      setProblem(null);
      let logo: Ready["logo"] = null;
      if (src) {
        const far = foreign(src);
        const img = await load(src, far);
        if (!live) return;
        if (!img) {
          // Found, but not open to others: the camera would leave it out without a word.
          if (far && (await load(src, false)))
            return fail(
              `Logo Close: the logo ${src} lies at another address, and that address does not let it be filmed. Put the file into your public folder and use staticFile("logo.svg").`,
            );
          return fail(
            `Logo Close: the logo ${src.startsWith("data:") ? "is not a valid SVG" : `${src} was not found`}. Use staticFile("logo.svg") for a file in your public folder.`,
          );
        }
        logo = [img.naturalWidth || 300, img.naturalHeight || 150];
      }
      const ruler: Ruler = (s, px, tracking, kind) => {
        const c = document.createElement("canvas").getContext("2d");
        if (!c) return s.length * px * 0.5;
        c.font = `${WEIGHT[kind]} ${px}px ${kind === "url" ? mono : sans}`;
        const own = "letterSpacing" in c;
        if (own) c.letterSpacing = `${tracking * px}px`;
        return (
          c.measureText(s).width + (own ? 0 : [...s].length * tracking * px)
        );
      };
      const measure = () => setReady({ key, logo, ruler });
      if (!text) return measure();
      const start = Date.now();
      let shown = false;
      while (live) {
        await Promise.race([
          Promise.all(
            [`600 100px ${sans}`, `550 100px ${sans}`, `500 100px ${mono}`].map(
              (font) => document.fonts.load(font, text),
            ),
          ).catch(() => []),
          new Promise((next) => setTimeout(next, 1000)),
        ]);
        if (!live) return;
        const late = Date.now() - start;
        if (
          (arrived(sans, 600, text) && arrived(mono, 500, text)) ||
          late > 4000
        )
          return measure();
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
  }, [key, src, sans, mono, text, isRendering, delayRender, cancelRender]);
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
  return { ready: ready?.key === key ? ready : null, problem };
};

/* ------------------------------------------------------------------- filters */

const fill: CSSProperties = { position: "absolute", inset: 0 };
/** How many times the shape is doubled along its shadow: 2^7 copies close the sweep without a gap. */
const DOUBLINGS = 7;
/** How strongly the grain of the wall shows when the lamp has arrived. Lower light shows more of it. */
const GRAIN = { dark: 0.2, light: 0.05 };
/** How much wider the edge of a shadow gets per pixel it travels: the size of the lamp. */
const PENUMBRA = 0.075;

/**
 * The shadow of a shape, drawn from the shape itself. The shape is copied along the direction of the light,
 * each time twice as far, and the far copy is blurred a little more: a sweep that is sharp at the foot and soft
 * at the tip. No pixel is read, so a logo from another address works like any other. This is the shadow of the
 * film; the player draws a plainer one, see `Swept`.
 *
 * Every doubling is a filter of its own on a box of its own. Inside one filter the browser works a step out again
 * for everything that uses it, which made seven doublings cost as much as 128 copies.
 */
const Cast = ({
  id,
  reach,
  dx,
  dy,
  paint,
  strength = 1,
  region,
  children,
}: {
  id: string;
  /** Length in pixels. */
  reach: number;
  dx: number;
  dy: number;
  /** The colour of what lies in the shadow, 0 to 255. Two shadows of one lamp that overlap are then no darker than one. */
  paint: readonly [number, number, number];
  strength?: number;
  region: Box;
  children: ReactNode;
}) => {
  const first = reach / 2 ** DOUBLINGS;
  const box = {
    filterUnits: "userSpaceOnUse" as const,
    x: region.x,
    y: region.y,
    width: region.w,
    height: region.h,
    colorInterpolationFilters: "sRGB" as const,
  };
  const filters: ReactNode[] = [
    <filter key="p" id={`${id}p`} {...box}>
      <feGaussianBlur in="SourceAlpha" stdDeviation={0.45} />
      <feColorMatrix
        type="matrix"
        values={`${paint.map((v) => `0 0 0 0 ${clamp(v / 255)}`).join("  ")}  0 0 0 1 0`}
      />
    </filter>,
  ];
  let layer = <div style={{ ...fill, filter: `url(#${id}p)` }}>{children}</div>;
  for (let k = 0; k < DOUBLINGS; k++) {
    const far = first * 2 ** k;
    filters.push(
      <filter key={k} id={`${id}${k}`} {...box}>
        <feOffset in="SourceGraphic" dx={dx * far} dy={dy * far} result="o" />
        <feGaussianBlur in="o" stdDeviation={PENUMBRA * far} result="o" />
        <feMerge>
          <feMergeNode in="SourceGraphic" />
          <feMergeNode in="o" />
        </feMerge>
      </filter>,
    );
    layer = <div style={{ ...fill, filter: `url(#${id}${k})` }}>{layer}</div>;
  }
  return (
    <>
      <svg aria-hidden width={0} height={0} style={{ position: "absolute" }}>
        <defs>{filters}</defs>
      </svg>
      <div style={{ ...fill, opacity: strength }}>{layer}</div>
    </>
  );
};

/**
 * The face of a shape under the lamp: as bright as the light leaves it, with a bright rim where its edge looks
 * at the lamp and a dark one where it looks away. Both rims come from moving the shape along the same direction
 * the shadow falls in, so they cannot disagree with it.
 */
const Face = ({
  id,
  dx,
  dy,
  light,
  rim,
  edge,
  white,
  shade,
  region,
}: {
  id: string;
  dx: number;
  dy: number;
  /** Brightness of the face, 0 to 1. */
  light: number;
  /** Width of the rims in pixels. */
  rim: number;
  /** Strength of the bright rim. */
  edge: number;
  /** How far the bright rim leaves the colour of the face towards white. */
  white: number;
  /** Strength of the dark rim. */
  shade: number;
  region: Box;
}) => (
  <filter
    id={id}
    filterUnits="userSpaceOnUse"
    x={region.x}
    y={region.y}
    width={region.w}
    height={region.h}
    colorInterpolationFilters="sRGB"
  >
    <feComponentTransfer in="SourceGraphic" result="face">
      <feFuncR type="linear" slope={light} />
      <feFuncG type="linear" slope={light} />
      <feFuncB type="linear" slope={light} />
    </feComponentTransfer>
    <feOffset in="SourceAlpha" dx={dx * rim} dy={dy * rim} result="behind" />
    <feComposite in="SourceGraphic" in2="behind" operator="out" result="lit" />
    <feComponentTransfer in="lit" result="bright">
      <feFuncR type="linear" slope={1 - white} intercept={white} />
      <feFuncG type="linear" slope={1 - white} intercept={white * 0.97} />
      <feFuncB type="linear" slope={1 - white} intercept={white * 0.93} />
      <feFuncA type="linear" slope={edge} />
    </feComponentTransfer>
    <feOffset
      in="SourceAlpha"
      dx={-dx * rim * 0.8}
      dy={-dy * rim * 0.8}
      result="before"
    />
    <feComposite in="SourceAlpha" in2="before" operator="out" result="away" />
    <feComponentTransfer in="away" result="dark">
      <feFuncA type="linear" slope={shade} />
    </feComponentTransfer>
    <feMerge>
      <feMergeNode in="face" />
      <feMergeNode in="dark" />
      <feMergeNode in="bright" />
    </feMerge>
  </filter>
);

/** Only the edge that looks at the lamp. It lies on top of everything: a grazing lamp reaches it before any face. */
const Rim = ({
  id,
  dx,
  dy,
  rim,
  edge,
  white,
  region,
}: {
  id: string;
  dx: number;
  dy: number;
  rim: number;
  edge: number;
  white: number;
  region: Box;
}) => (
  <filter
    id={id}
    filterUnits="userSpaceOnUse"
    x={region.x}
    y={region.y}
    width={region.w}
    height={region.h}
    colorInterpolationFilters="sRGB"
  >
    <feOffset in="SourceAlpha" dx={dx * rim} dy={dy * rim} result="behind" />
    <feComposite in="SourceGraphic" in2="behind" operator="out" result="lit" />
    <feComponentTransfer in="lit">
      <feFuncR type="linear" slope={1 - white} intercept={white} />
      <feFuncG type="linear" slope={1 - white} intercept={white * 0.97} />
      <feFuncB type="linear" slope={1 - white} intercept={white * 0.93} />
      <feFuncA type="linear" slope={edge} />
    </feComponentTransfer>
  </filter>
);

/** The wall as the lamp shows it: every grain has a side that looks at the lamp, and the lower the lamp, the more it shows. */
const Grain = ({
  id,
  dx,
  dy,
  strength,
  size,
}: {
  id: string;
  dx: number;
  dy: number;
  strength: number;
  size: readonly [number, number];
}) => (
  <filter
    id={id}
    filterUnits="userSpaceOnUse"
    x={0}
    y={0}
    width={size[0]}
    height={size[1]}
    colorInterpolationFilters="sRGB"
  >
    <feTurbulence
      type="fractalNoise"
      baseFrequency={0.11}
      numOctaves={3}
      seed={11}
      result="noise"
    />
    <feColorMatrix
      in="noise"
      type="matrix"
      values="1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 0 1"
      result="high"
    />
    <feOffset in="high" dx={dx * 2.6} dy={dy * 2.6} result="moved" />
    <feComposite
      in="moved"
      in2="high"
      operator="arithmetic"
      k1={0}
      k2={1}
      k3={-1}
      k4={0.5}
      result="slope"
    />
    <feComposite
      in="SourceGraphic"
      in2="slope"
      operator="arithmetic"
      k1={2 * strength}
      k2={1 - strength}
      k3={0}
      k4={0}
    />
  </filter>
);

/* ---------------------------------------------------------------------- wall */

/** Text of one kind: its lines, its typeface, and `set`, which closes the hairlines between its letters. */
type Text = {
  rows: readonly Row[];
  family: string;
  weight: number;
  set: (text: string) => ReactNode;
};

const Texts = ({
  text: { rows, family, weight, set },
  size,
  colour,
}: {
  text: Text;
  size: readonly [number, number];
  colour: string;
}) =>
  rows.length ? (
    <svg
      aria-hidden
      width={size[0]}
      height={size[1]}
      style={{ ...fill, fontFamily: family, fontWeight: weight }}
      fill={colour}
    >
      {rows.map((row) => (
        <text
          key={`${row.text}${row.y}`}
          x={row.x}
          y={row.y}
          fontSize={row.size}
          letterSpacing={row.size * row.tracking}
        >
          {set(row.text)}
        </text>
      ))}
    </svg>
  ) : null;

/** How many copies the shadow of the player is made of at most. */
const COPIES = 72;

/**
 * The shadow for the player, without a filter: the shapes in the colour of their shadow, laid out side by side
 * along the light. Its edge is hard, and slightly stepped while the shadow is long, where the film has a soft one.
 * The filters of the film cost the player little on a free machine and several frames on a busy one. This costs
 * little on both.
 */
const Swept = ({
  id,
  reach,
  dx,
  dy,
  paint,
  strength = 1,
  size,
  mark,
  src,
  tile,
  texts,
}: {
  id: string;
  reach: number;
  dx: number;
  dy: number;
  paint: readonly [number, number, number];
  strength?: number;
  size: readonly [number, number];
  mark: Box | null;
  src: string | null;
  tile: boolean;
  texts: readonly Text[];
}) => {
  const count = Math.round(clamp(reach / 5, 1, COPIES));
  const steps = Array.from(
    { length: count + 1 },
    (_, j) => [(dx * reach * j) / count, (dy * reach * j) / count] as const,
  );
  const colour = `rgb(${paint.map((v) => Math.round(clamp(v, 0, 255))).join(" ")})`;
  const [x0, y0] = [Math.min(0, dx * reach), Math.min(0, dy * reach)];
  const file = src ? `url("${src.replaceAll('"', "%22")}")` : "";
  const places = steps.map(([x, y]) => `${x - x0}px ${y - y0}px`).join(",");
  const masks = steps.map(() => file).join(",");
  return (
    <div style={{ ...fill, opacity: strength }}>
      {mark && src && tile
        ? steps.map(([x, y], j) => (
            <div
              key={j}
              style={{
                position: "absolute",
                left: mark.x + x,
                top: mark.y + y,
                width: mark.w,
                height: mark.h,
                borderRadius: Math.min(mark.w, mark.h) * 0.16,
                background: colour,
              }}
            />
          ))
        : null}
      {mark && src && !tile ? (
        <div
          style={{
            position: "absolute",
            left: mark.x + x0,
            top: mark.y + y0,
            width: mark.w + Math.abs(dx * reach),
            height: mark.h + Math.abs(dy * reach),
            background: colour,
            maskImage: masks,
            WebkitMaskImage: masks,
            maskSize: `${mark.w}px ${mark.h}px`,
            WebkitMaskSize: `${mark.w}px ${mark.h}px`,
            maskRepeat: "no-repeat",
            WebkitMaskRepeat: "no-repeat",
            maskPosition: places,
            WebkitMaskPosition: places,
          }}
        />
      ) : null}
      {texts.some((t) => t.rows.length) ? (
        <svg
          aria-hidden
          width={size[0]}
          height={size[1]}
          style={fill}
          fill={colour}
        >
          <g id={id}>
            {texts.map((t) => (
              <g
                key={t.family + t.weight}
                fontFamily={t.family}
                fontWeight={t.weight}
              >
                {t.rows.map((row) => (
                  <text
                    key={`${row.text}${row.y}`}
                    x={row.x}
                    y={row.y}
                    fontSize={row.size}
                    letterSpacing={row.size * row.tracking}
                  >
                    {t.set(row.text)}
                  </text>
                ))}
              </g>
            ))}
          </g>
          {steps.slice(1).map(([x, y], j) => (
            <use key={j} href={`#${id}`} x={x} y={y} />
          ))}
        </svg>
      ) : null}
    </div>
  );
};

const grow = (
  b: Box,
  left: number,
  top: number,
  right: number,
  bottom: number,
) => ({
  x: b.x - left,
  y: b.y - top,
  w: b.w + left + right,
  h: b.h + top + bottom,
});

const Wall = ({
  layout,
  src,
  tile,
  theme,
  base,
  accent,
  wall,
  sans,
  mono,
  delay,
  speed,
}: {
  layout: Layout;
  src: string | null;
  tile: boolean;
  theme: SceneTheme;
  base: string;
  accent: string;
  wall: "grain" | "joint";
  sans: string;
  mono: string;
  delay: number;
  speed: number;
}) => {
  // Every copy the camera makes of the wall needs names of its own.
  const id = useId().replaceAll(/[^a-zA-Z0-9]/g, "");
  const t = ((useSceneFrame() - delay) / SCENE_FPS) * speed;
  const lamp = lampAt(t);
  // The film works its shadows out with filters. The player lays copies of the shapes side by side instead.
  const quick = !useRemotionEnvironment().isRendering;
  const s = sceneStyle(theme);
  const dark = theme !== "light";
  const { size, group, mark, titles, rows, address, height, low } = layout;
  const stone = useMemo(() => parse(base), [base]);
  // Measured again with every new layout: that is when the typeface has arrived.
  const [title, sentence, where] = useMemo((): [Text, Text, Text] => {
    const text = (
      rows: readonly Row[],
      family: string,
      weight: number,
      tracking: number,
    ) => ({
      rows,
      family,
      weight,
      set: letterJoins({ family, weight, tracking, svg: true }),
    });
    return [
      text(titles, sans, WEIGHT.name, NAME_TRACKING),
      text(rows, sans, WEIGHT.tagline, TAGLINE_TRACKING),
      text(address ? [address] : [], mono, WEIGHT.url, 0),
    ];
  }, [titles, rows, address, sans, mono]);

  // What is left without the lamp, and what a flat surface gets with it.
  const rest = dark ? 0.1 : 0.5;
  const flat = rest + (1 - rest) * lamp.wall;
  const cos = Math.cos(lamp.elevation);
  const edge = dark
    ? clamp(0.16 + 0.84 * cos * cos * (1 - 0.6 * lamp.direct))
    : clamp(0.45 + 0.55 * cos * cos);
  const faceRest = dark ? 0.15 : 0.42;
  const face = faceRest + (1 - faceRest) * lamp.direct;
  // The shadow of the logo falls on the wall and on the small text. Both keep what the room gives them without the lamp.
  // It is painted in two parts: one below the small text, one over it. Together they leave the wall at `rest`.
  const kept = faceRest / face;
  // On a light wall the small text is dark like its shadow. Its relief is nearly flat there, and so is its shadow.
  const faint = stone.map((v) => v * mix(rest, flat, dark ? 0 : 0.45)) as [
    number,
    number,
    number,
  ];
  const below = stone.map((v) => Math.min(v * flat, (v * rest) / kept)) as [
    number,
    number,
    number,
  ];

  const [highReach, lowReach] = [height * lamp.reach, low * lamp.reach];
  const pad = (reach: number) => reach * 1.25 + 30;
  // No shadow is worked out beyond the wall.
  const around = (reach: number) => {
    const far = pad(reach);
    const b = grow(
      group,
      24 + Math.max(0, -lamp.dx) * far,
      24 + Math.max(0, -lamp.dy) * far,
      24 + Math.max(0, lamp.dx) * far,
      24 + Math.max(0, lamp.dy) * far,
    );
    const [x, y] = [Math.max(0, b.x), Math.max(0, b.y)];
    return {
      x,
      y,
      w: Math.min(b.x + b.w, size[0]) - x,
      h: Math.min(b.y + b.h, size[1]) - y,
    };
  };

  // The edge of the light runs across the wall, from the side of the lamp to the far corner. Before it the wall and
  // the faces only have what the room gives them. One layer of darkness lies over both, so they cannot disagree.
  const run = (RUN * Math.PI) / 180;
  const [rx, ry] = [Math.cos(run), Math.sin(run)];
  const [fw, fh] = [layout.wide, (layout.wide * size[1]) / size[0]];
  const along = (x: number, y: number) => x * rx + y * ry;
  // `front` is 0 when it stands on the corner of the group nearest to the lamp and 1 on the far corner.
  // It goes on until the last corner of the picture is lit.
  const first = along(group.x, group.y);
  const last = along(group.x + group.w, group.y + group.h);
  const soft = (last - first) * 0.22;
  const beyond =
    along(layout.middle[0], layout.middle[1]) +
    (Math.abs(rx) * fw + Math.abs(ry) * fh) * 0.56;
  const edgeAt = mix(first, last, lamp.front) + soft / 2;
  const night = dark ? 0.94 : 0.62;
  const STEPS = 6;
  // Along the line a CSS gradient of this angle is measured on.
  const line = Math.abs(size[0] * rx) + Math.abs(size[1] * ry);
  const onLine = (at: number) =>
    at - ((size[0] / 2) * rx + (size[1] / 2) * ry) + line / 2;
  const dusk = Array.from({ length: STEPS + 1 }, (_, i) => {
    const k = i / STEPS;
    return `rgb(0 0 0 / ${(night * k * k * (3 - 2 * k)).toFixed(3)}) ${onLine(edgeAt - soft + soft * k).toFixed(1)}px`;
  }).join(", ");
  const near = grow(group, 12, 12, 12, 12);

  const high = (
    <>
      {src && mark ? (
        /* biome-ignore lint/performance/noImgElement: the camera waits for it by itself */ // eslint-disable-next-line
        <img
          alt=""
          src={src}
          crossOrigin={foreign(src) ? "anonymous" : undefined}
          style={{
            position: "absolute",
            left: mark.x,
            top: mark.y,
            width: mark.w,
            height: mark.h,
            maxWidth: "none",
            borderRadius: tile ? Math.min(mark.w, mark.h) * 0.16 : undefined,
          }}
        />
      ) : null}
      <Texts text={title} size={size} colour={s.text.main} />
    </>
  );
  const flatParts = (
    <>
      <Texts text={sentence} size={size} colour={s.text.main} />
      <Texts text={where} size={size} colour={accent} />
    </>
  );

  const shade = (
    name: string,
    reach: number,
    paint: readonly [number, number, number],
    strength: number,
    logo: boolean,
  ) =>
    quick ? (
      <Swept
        id={name}
        reach={reach}
        dx={lamp.dx}
        dy={lamp.dy}
        paint={paint}
        strength={strength}
        size={size}
        mark={logo ? mark : null}
        src={src}
        tile={tile}
        texts={logo ? [title] : [sentence, where]}
      />
    ) : (
      <Cast
        id={name}
        reach={reach}
        dx={lamp.dx}
        dy={lamp.dy}
        paint={paint}
        strength={strength}
        region={around(reach)}
      >
        {logo ? high : flatParts}
      </Cast>
    );

  // The joint between two panels: a groove. Its near side throws a shadow into it, its far side looks at the lamp.
  const joint = Math.round(group.x + group.w * 0.618);
  const GROOVE = { wide: 8, deep: 3, side: 3 };
  const dim = clamp(GROOVE.deep * lamp.reach * lamp.dx, 0, GROOVE.wide);
  return (
    <div
      style={{
        position: "relative",
        width: size[0],
        height: size[1],
        overflow: "hidden",
        // The camera reads the kind of room from this colour. It stays as it is; the lamp is painted on top.
        background: base,
      }}
    >
      <svg aria-hidden width={0} height={0} style={{ position: "absolute" }}>
        <defs>
          <Grain
            id={`${id}g`}
            dx={lamp.dx}
            dy={lamp.dy}
            strength={clamp(
              (dark ? GRAIN.dark : GRAIN.light) * (1 + 2.4 * (1 - lamp.wall)),
              0,
              0.7,
            )}
            size={size}
          />
          <Face
            id={`${id}hf`}
            dx={lamp.dx}
            dy={lamp.dy}
            light={face}
            rim={clamp(height * 0.13, 1.6, 3.4)}
            edge={edge}
            white={dark ? 0.5 : 0.82}
            shade={dark ? 0.3 * lamp.direct : 0.25}
            region={near}
          />
          <Rim
            id={`${id}hr`}
            dx={lamp.dx}
            dy={lamp.dy}
            rim={clamp(height * 0.13, 1.6, 3.4)}
            edge={edge}
            white={dark ? 0.5 : 0.82}
            region={near}
          />
          <Rim
            id={`${id}lr`}
            dx={lamp.dx}
            dy={lamp.dy}
            rim={clamp(low * 0.2, 1.1, 1.8)}
            edge={edge}
            white={dark ? 0.5 : 0.82}
            region={near}
          />
          <Face
            id={`${id}lf`}
            dx={lamp.dx}
            dy={lamp.dy}
            light={face}
            rim={clamp(low * 0.2, 1.1, 1.8)}
            edge={edge}
            white={dark ? 0.5 : 0.82}
            shade={dark ? 0.24 * lamp.direct : 0.2}
            region={near}
          />
        </defs>
      </svg>
      <div
        style={{
          ...fill,
          background: lit(stone, flat),
          filter: wall === "grain" ? `url(#${id}g)` : undefined,
        }}
      />
      {wall === "joint" ? (
        <>
          <div
            style={{
              position: "absolute",
              left: joint,
              top: 0,
              width: dim,
              height: size[1],
              background: lit(stone, rest),
            }}
          />
          <div
            style={{
              position: "absolute",
              left: joint + GROOVE.wide,
              top: 0,
              width: GROOVE.side,
              height: size[1],
              background: lit(stone, flat + 1.6 * edge),
            }}
          />
        </>
      ) : null}
      {/* The small text first: the shadow of the logo may fall across it. */}
      {shade(`${id}ls`, lowReach, faint, 1, false)}
      {shade(`${id}ha`, highReach, below, 1, true)}
      <div style={{ ...fill, filter: `url(#${id}lf)` }}>{flatParts}</div>
      {shade(`${id}hb`, highReach, [0, 0, 0], 1 - kept, true)}
      <div style={{ ...fill, filter: `url(#${id}hf)` }}>{high}</div>
      {edgeAt - soft < beyond ? (
        <>
          <div
            style={{
              ...fill,
              background: `linear-gradient(${90 + RUN}deg, ${dusk})`,
            }}
          />
          <div style={{ ...fill, filter: `url(#${id}lr)` }}>{flatParts}</div>
          <div style={{ ...fill, filter: `url(#${id}hr)` }}>{high}</div>
        </>
      ) : null}
    </div>
  );
};

/* ---------------------------------------------------------------- component */

export function LogoClose({
  logo,
  name,
  tagline,
  url,
  tile,
  accent = SCENE_ACCENT,
  theme = "dark",
  background,
  wall = "grain",
  scale = 1,
  speed = 1,
  delay = 0,
  fontFamily,
  samples = 128,
}: LogoCloseProps) {
  const { width, height } = useSceneConfig();
  const { isRendering } = useRemotionEnvironment();
  // Without anything of your own it shows an invented brand.
  const sample = logo === undefined && name === undefined;
  const mark = sample ? logoCloseSample(accent) : logo;
  const label = sample ? SAMPLE.name : name;
  const line = tagline ?? (sample ? SAMPLE.tagline : undefined);
  const where = url ?? (sample ? SAMPLE.url : undefined);

  const text = [label, line, where].join("");
  const own = fontFamily || (text ? SCENE_FONT : "sans-serif");
  useSceneFont(own);
  // The address is set in the mono typeface of the scenes, unless you bring a typeface of your own.
  useSceneMono(fontFamily ? "" : SCENE_MONO);
  const sans = `${familyOf(own)}, sans-serif`;
  const mono = fontFamily ? sans : monoStack();
  const src = mark ? sourceOf(mark) : null;
  const { ready, problem } = useMeasures(
    src,
    sans,
    mono,
    [...new Set(text)].join(""),
  );
  const dark = theme !== "light";
  const aspect = width / height;
  const layout = useMemo(
    () =>
      ready
        ? arrange({
            logo: ready.logo,
            name: label,
            tagline: line,
            url: where,
            ruler: ready.ruler,
            aspect,
            scale,
            flat: dark ? 0.34 : 0.12,
            // On a light wall letter and shadow are both dark: a lower relief keeps them apart.
            high: dark ? 0.105 : 0.072,
          })
        : null,
    [ready, label, line, where, aspect, scale, dark],
  );
  const base = background ?? (dark ? "#3E3D3A" : "#F5F5F3");
  const s = sceneStyle(theme);
  if (problem)
    return (
      <AbsoluteFill
        style={{
          background: base,
          color: s.text.main,
          padding: "6%",
          font: `500 ${width / 48}px/1.45 system-ui, sans-serif`,
        }}
      >
        {problem}
      </AbsoluteFill>
    );
  if (!ready || !layout) return <AbsoluteFill style={{ background: s.room }} />;

  const when = (t: number) => delay / SCENE_FPS + t / speed;
  const [mx, my] = layout.middle;
  const wide = layout.wide;
  // The light pool of the camera sits where the shot looks. It starts on the side of the lamp and comes to the middle with it.
  const side: [number, number] = [-wide * 0.16, -wide * 0.04];
  const start: Omit<Shot, "at"> = {
    hold: 0.2 / speed,
    on: [mx + side[0], my + side[1]],
    shift: side,
    wide: wide * 1.16,
    turn: 8,
    tilt: 12,
    roll: 1.2,
    sharp: 1,
    blur: 0.6,
    light: 1,
  };
  return (
    <CameraMove
      size={layout.size}
      radius={0}
      room={s.room}
      lightsOn={0}
      samples={isRendering ? samples : undefined}
      shots={[
        ...(delay > 0 ? [{ ...start, at: 0, hold: 0 }] : []),
        { ...start, at: when(0) },
        {
          at: when(cue.rest),
          on: [mx, my],
          wide,
          turn: 3.5,
          tilt: 8,
          roll: 0.4,
          sharp: 1,
          blur: 0.6,
          light: 1.06,
        },
      ]}
    >
      <Wall
        layout={layout}
        src={src}
        tile={tile ?? /\.jpe?g($|\?)|^data:image\/jpeg/i.test(mark ?? "")}
        theme={theme}
        base={base}
        accent={accent}
        wall={wall}
        sans={sans}
        mono={mono}
        delay={delay}
        speed={speed}
      />
    </CameraMove>
  );
}
