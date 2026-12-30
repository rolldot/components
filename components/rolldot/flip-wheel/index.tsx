"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AbsoluteFill, Internals, useRemotionEnvironment } from "remotion";
import {
  SCENE_FPS,
  useCompositionFrames,
  useSceneConfig,
  useSceneFrame,
} from "@/lib/rolldot/frame-rate";
import { SCENE_FONT, useSceneFont } from "@/lib/rolldot/scene-font";
import {
  monoStack,
  SCENE_ACCENT,
  SCENE_MONO,
  type SceneTheme,
  sceneStyle,
  useSceneMono,
} from "@/lib/rolldot/scene-style";
import { Film, SECOND_SHEET } from "./film";
import { type FlipWheelEntry, leavesFor } from "./history";
import { clamp } from "./math";
import { familyOf, measure, type Printed, printPage, useFaces } from "./print";
import { flipWheelSample } from "./sample";
import {
  FALLS,
  fieldOf,
  type Leaf,
  layoutFor,
  lensAt,
  lookOf,
  SECONDS,
  SETTLED,
  type Size,
  wheelMeshes,
  wheelParts,
} from "./wheel";

export type { FlipWheelEntry } from "./history";
export { flipWheelSeconds } from "./wheel";

export type FlipWheelProps = {
  /** The figure the wheel stops at, one to about seven characters: a version, a date, a number. From 10,000 on a plain number gets commas. */
  value?: string | number;
  /** What the leaves said before, the oldest first. Without it the wheel counts up to `value`, and before a word like "LIVE" the leaves stay blank. */
  history?: readonly (string | FlipWheelEntry)[];
  /** The figure the count starts from, for example "31,000". */
  from?: string | number;
  /** A name, small at the upper left of every leaf. */
  brand?: string;
  /** A date or a note, small at the upper right of the last leaf. */
  date?: string;
  /** Color of the last leaf. Its print turns dark or white, whichever reads better. */
  accent?: string;
  /** A pale room in daylight or a dark one with a single lamp. */
  theme?: SceneTheme;
  /** Color of the room behind the wheel. The theme picks one by default. */
  background?: string;
  /** Typeface of the figures and the name. Load any other than Instrument Sans yourself. */
  fontFamily?: string;
  /** Weight of the figures. Has to be one of the weights you load. */
  fontWeight?: number;
  /** Size of the wheel in the picture. */
  scale?: number;
  /** How fast the scene runs. 2 is twice as fast. */
  speed?: number;
  /** Frames to wait before the wheel starts, at 30 frames per second. */
  delay?: number;
  /** Pictures averaged into every rendered frame. More is smoother and slower. */
  samples?: number;
};

/** A plain number from 10,000 on gets its commas. Below that it may be a year. */
const written = (value: string | number) =>
  typeof value === "number" && Math.abs(value) >= 10_000
    ? value.toLocaleString("en-US")
    : String(value);

const SPACING = -0.03;
/** The last figures stand still long enough to be looked at closely. */
const FINE = 3;

type Plan = {
  size: Size;
  pages: { slot: 0 | 1; page: number; texts: Printed[] }[];
  sheets: { w: number; h: number; pages: number }[];
  leaf: (j: number) => Leaf;
};

/** Sets the type of every leaf: one size for all figures, as large as the widest one allows. */
const plan = (
  entries: FlipWheelEntry[],
  brand: string,
  aspect: number,
  fine: number,
  font: (s: number) => string,
  small: (s: number) => string,
  mono: (s: number) => string,
): Plan => {
  const inks = entries.map((e) => measure(e.value, font, SPACING));
  const wide = Math.max(0.1, ...inks.map((m) => m.left + m.right));
  const cap = inks[0]?.cap ?? 0.7;
  // A short figure stands on a narrow leaf, a long one gets a wider one before its type shrinks.
  const share = 0.86;
  const size = layoutFor(
    aspect,
    (wide * ((0.64 * 2 * layoutFor(aspect, 0).h) / cap)) / share,
  );
  const field = fieldOf(size);
  const type = Math.min((0.64 * 2 * field[1]) / cap, (share * size.w) / wide);
  const leaves = entries.length;
  const pages: Plan["pages"] = [];
  const known = new Map<string, number>();
  const at: number[] = [];
  const sheets = [fine / 2, fine].map((w) => ({
    w,
    h: Math.round((w * field[1]) / field[0] / 4) * 4,
    pages: 0,
  }));
  entries.forEach((e, j) => {
    const slot = j >= leaves - FINE ? 1 : 0;
    const key = `${slot}\n${e.value}\n${e.date ?? ""}`;
    if (!e.value && !brand) {
      at.push(-1);
      return;
    }
    let page = known.get(key);
    const sheet = sheets[slot];
    if (page === undefined && sheet) {
      page = sheet.pages++;
      known.set(key, page);
      const px = sheet.w / (2 * field[0]);
      const [s, edge] = [
        0.064 * px * Math.max(size.h / 0.9, size.w / 2.9),
        0.115 * px,
      ];
      pages.push({
        slot,
        page,
        texts: [
          {
            text: e.value,
            font,
            size: type * px,
            spacing: SPACING,
            x: sheet.w / 2,
            hold: "middle",
            base: sheet.h / 2 + (type * cap * px) / 2,
          },
          {
            text: brand,
            font: small,
            size: s * 1.3,
            spacing: -0.01,
            x: edge,
            hold: "left",
            base: edge + s * 0.85,
          },
          {
            text: e.date ?? "",
            font: mono,
            size: s * 1.08,
            spacing: 0,
            x: sheet.w - edge,
            hold: "right",
            base: edge + s * 0.85,
          },
        ],
      });
    }
    at.push((page ?? 0) + slot * SECOND_SHEET);
  });
  return {
    size,
    pages,
    sheets,
    leaf: (j) => ({ page: at[j] ?? -1, accent: j === leaves - 1 }),
  };
};

const Wheel = ({
  value,
  history,
  from,
  brand,
  date,
  accent,
  theme,
  background,
  fontFamily,
  fontWeight,
  scale,
  speed,
  delay,
  samples,
}: Required<Omit<FlipWheelProps, "history" | "from" | "background">> &
  Pick<FlipWheelProps, "history" | "from" | "background">) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const film = useRef<{
    film: Film;
    meshes: string;
    print: Plan | null;
  } | null>(null);
  const { width, height } = useSceneConfig();
  // The shutter is open for half a frame of the video, whatever its frame rate.
  const fps = useCompositionFrames()(SCENE_FPS);
  const t = (useSceneFrame() - delay) / 30;
  const { isRendering } = useRemotionEnvironment();
  const [problem, setProblem] = useState<string | null>(null);
  const [rested, setRested] = useState<number | null>(null);
  const [lost, setLost] = useState(0);
  const list = JSON.stringify([
    ...leavesFor(
      written(value),
      FALLS,
      from === undefined || from === "" ? undefined : written(from),
      history,
    ),
    { value: written(value), date },
  ]);
  const entries = useMemo(() => JSON.parse(list) as FlipWheelEntry[], [list]);
  const dated = entries.some((e) => e.date);
  useSceneFont(fontFamily);
  // Without a date nothing is set in it, and nothing has to be fetched.
  useSceneMono(dated ? SCENE_MONO : "monospace");
  const family = familyOf(fontFamily);
  const signs = (texts: (string | undefined)[]) =>
    [...new Set(texts.join(""))].join("");
  const { ready, release } = useFaces(
    [
      {
        family,
        weight: fontWeight,
        text: signs(entries.map((e) => e.value)) || "0",
      },
      { family, weight: 600, text: brand || "a" },
      ...(dated
        ? [
            {
              family: monoStack(),
              weight: 500,
              text: signs(entries.map((e) => e.date)),
            },
          ]
        : []),
    ],
    "Flip Wheel",
  );

  // Once the preview stands still there is time for the finished picture.
  useEffect(() => {
    if (isRendering) return;
    const timer = setTimeout(() => setRested(t), 250);
    return () => clearTimeout(timer);
  }, [t, isRendering]);
  // Asked of the frame itself: the next one is quick again from its first drawing on.
  const paused = rested === t;

  const aspect = width / height;
  const dpr = isRendering
    ? window.devicePixelRatio
    : Math.min(1, 1280 / Math.max(width, height));
  const [w, h] = [Math.round(width * dpr), Math.round(height * dpr)];
  const fine = Math.min(2048, Math.max(w, h) * 1.1 > 1100 ? 2048 : 1024);
  const print = useMemo(
    () =>
      ready
        ? plan(
            entries,
            brand,
            aspect,
            fine,
            (s) => `${fontWeight} ${s}px ${family}`,
            (s) => `600 ${s}px ${family}`,
            (s) => `500 ${s}px ${monoStack()}`,
          )
        : null,
    [ready, entries, brand, aspect, fine, family, fontWeight],
  );
  const look = useMemo(
    () => lookOf(theme === "dark" ? "dark" : "light", accent, background),
    [theme, accent, background],
  );

  useEffect(
    () => () => {
      film.current?.film.dispose();
      film.current = null;
    },
    [],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: every new canvas is listened to
  useEffect(() => {
    const own = canvas.current;
    const gone = () => {
      if (film.current) setLost((n) => n + 1);
    };
    own?.addEventListener("webglcontextlost", gone);
    return () => own?.removeEventListener("webglcontextlost", gone);
  }, [lost]);

  useLayoutEffect(() => {
    if (!print || !canvas.current || problem) return;
    try {
      const meshes = JSON.stringify(print.size);
      if (film.current?.film.lost) film.current = null;
      film.current ??= {
        film: new Film(canvas.current),
        meshes: "",
        print: null,
      };
      const { film: camera } = film.current;
      if (film.current.meshes !== meshes) {
        camera.build(wheelMeshes(print.size));
        film.current.meshes = meshes;
      }
      if (film.current.print !== print) {
        const paper = document.createElement("canvas");
        for (const slot of [0, 1] as const) {
          const sheet = print.sheets[slot];
          if (!sheet) continue;
          [paper.width, paper.height] = [sheet.w, sheet.h];
          camera.sheet(slot, sheet.w, sheet.h, sheet.pages);
          for (const page of print.pages) {
            if (page.slot !== slot) continue;
            printPage(paper, page.texts);
            camera.print(slot, page.page, paper);
          }
          camera.dry(slot);
        }
        film.current.print = print;
      }
      const still = isRendering || paused;
      const now = clamp(t * speed, 0, SECONDS);
      const shutter = (0.5 * speed) / fps;
      camera.shoot(
        {
          lens: lensAt(now, { size: print.size, aspect, scale }),
          ...look,
          parts: (within) =>
            wheelParts(
              clamp(now + within * shutter, 0, SECONDS),
              print.size,
              look.paint,
              print.leaf,
            ),
          moving: still && now < SETTLED,
        },
        w,
        h,
        {
          samples: clamp(isRendering ? samples : paused ? 96 : 4, 1, 1024),
          map: still ? 2048 : 1024,
          domes: still ? 2 : 3,
        },
      );
      if (isRendering) camera.finish();
      release();
    } catch (error) {
      // A canvas the graphics card has let go of never draws again. A new one does.
      const gone = film.current
        ? film.current.film.lost
        : canvas.current.getContext("webgl2")?.isContextLost();
      if (gone && lost < 5) return setLost(lost + 1);
      const why = error instanceof Error ? error.message : String(error);
      if (isRendering)
        throw new Error(
          film.current
            ? `Flip Wheel: ${why}`
            : `Flip Wheel needs WebGL 2 and a graphics card. Render with --gl=angle (on Linux --gl=angle-egl), or put Config.setChromiumOpenGlRenderer("angle") in remotion.config.ts. ${why}`,
        );
      setProblem(why);
      release();
    }
  }, [
    print,
    look,
    t,
    speed,
    scale,
    aspect,
    w,
    h,
    fps,
    samples,
    paused,
    isRendering,
    problem,
    lost,
    release,
  ]);

  return (
    <AbsoluteFill style={{ background: background ?? sceneStyle(theme).room }}>
      <canvas
        key={lost}
        ref={canvas}
        width={w}
        height={h}
        style={{ width: "100%", height: "100%", display: "block" }}
      />
      {problem ? (
        <AbsoluteFill
          style={{
            alignItems: "center",
            justifyContent: "center",
            font: `500 28px ${family}`,
            color: sceneStyle(theme).text.main,
          }}
        >
          Flip Wheel: {problem}
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};

/** A wheel of printed leaves rattles through what came before and stops at one figure. */
export const FlipWheel = ({
  value,
  history,
  from,
  brand,
  date,
  accent = SCENE_ACCENT,
  theme = "light",
  background,
  fontFamily = SCENE_FONT,
  fontWeight = 600,
  scale = 1,
  speed = 1,
  delay = 0,
  samples = 192,
}: FlipWheelProps) => {
  // Without a figure of your own it shows the sample, complete.
  const sample = value === undefined ? flipWheelSample : undefined;
  // Exporting only the sound skips the picture, and nothing would end the wait for it.
  if (!Internals.useVideoEnabled()) return null;
  return (
    <Wheel
      value={value ?? flipWheelSample.value}
      history={history}
      from={from}
      brand={brand ?? sample?.brand ?? ""}
      date={date ?? sample?.date ?? ""}
      accent={accent}
      theme={theme}
      background={background}
      fontFamily={fontFamily}
      fontWeight={fontWeight}
      scale={scale}
      speed={speed}
      delay={delay}
      samples={samples}
    />
  );
};
