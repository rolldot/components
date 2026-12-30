"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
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
  type SceneTheme,
  sceneStyle,
  useSceneMono,
} from "@/lib/rolldot/scene-style";
import { Film } from "./film";
import { clamp } from "./math";
import { Press } from "./press";
import { familyOf, useFaces } from "./print";
import {
  type ChartRaceSeries,
  decimalsOf,
  type FigureFormat,
  planRace,
  problemWith,
  RACE,
  SECONDS,
  START,
  writer,
} from "./race";
import { chartRaceSample } from "./sample";
import { lookOf, type Scene, sceneOf } from "./scene";

export type { ChartRaceSeries } from "./race";
export { chartRaceSeconds } from "./race";

export type ChartRaceProps = {
  /** Your data: three to eight series, each with a `name` and one value for every entry of `times`. */
  series?: readonly ChartRaceSeries[];
  /** Three to 24 points in time, up to 12 letters each: months, quarters, years. */
  times?: readonly string[];
  /** What the figures are, printed on the floor above the runners. */
  title?: string;
  /** What the points in time belong to, for example the year. Stands beside the time. */
  period?: string;
  /** Name of the series in the accent color. The winner by default. */
  highlight?: string;
  /** "full" writes 1,240,000 and "compact" 1.24M. By default it is compact from a million on. */
  format?: FigureFormat;
  /** Stands before every figure, for example "$". */
  prefix?: string;
  /** Stands after every figure, for example "%" or " h". */
  suffix?: string;
  /** Color of the runner that stands out. Its marks turn dark or white, whichever reads better. */
  accent?: string;
  /** A pale floor or a dark one. */
  theme?: SceneTheme;
  /** Color of the floor. The theme picks one by default. */
  background?: string;
  /** Typeface of names and figures. Load any other than Instrument Sans yourself. */
  fontFamily?: string;
  /** How fast the scene runs. 2 is twice as fast. */
  speed?: number;
  /** Frames to wait before the race starts, at 30 frames per second. */
  delay?: number;
  /** Pictures averaged into every rendered frame. More is smoother and slower. */
  samples?: number;
};

type Full = Required<Omit<ChartRaceProps, "highlight" | "background">> &
  Pick<ChartRaceProps, "highlight" | "background">;

/** Of the picture a paused preview ends on: how many samples, and how many of them at a time. */
const FINE = 96;
const SLICE = 8;
const LET_GO =
  "The graphics card let go of the picture again and again. Close other tabs or render at a smaller size.";

const Track = ({
  series,
  times,
  title,
  period,
  highlight,
  format,
  prefix,
  suffix,
  accent,
  theme,
  background,
  fontFamily,
  speed,
  delay,
  samples,
}: Full) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const film = useRef<{ film: Film; scene: Scene | null } | null>(null);
  const { width, height } = useSceneConfig();
  // The shutter is open for half a frame of the video, whatever its frame rate.
  const fps = useCompositionFrames()(SCENE_FPS);
  const t = (useSceneFrame() - delay) / 30;
  const { isRendering } = useRemotionEnvironment();
  const [problem, setProblem] = useState<string | null>(null);
  const [rested, setRested] = useState<number | null>(null);
  const [lost, setLost] = useState(0);
  const [warm, setWarm] = useState(0);
  // A laptop that wakes up may lose its picture now and then. Six times without a good stretch in between means it cannot hold it.
  const held = useRef({ falls: 0, good: 0 });
  const again = useCallback(() => {
    held.current = {
      falls: held.current.good < 60 ? held.current.falls + 1 : 1,
      good: 0,
    };
    return held.current.falls < 6;
  }, []);
  const data = JSON.stringify([series, times]);
  const [rows, points] = useMemo(
    () => JSON.parse(data) as [ChartRaceSeries[], string[]],
    [data],
  );
  const [race, wrong] = useMemo(() => {
    const why = problemWith(rows, points, highlight);
    if (why) return [null, why] as const;
    const made = planRace(rows, points.length);
    return made.crowded
      ? ([
          null,
          `The order changes ${made.swaps.length} times, too often to follow in ${Math.round(RACE)} seconds. Show fewer points in time or fewer series.`,
        ] as const)
      : ([made, null] as const);
  }, [rows, points, highlight]);
  if (wrong && isRendering) throw new Error(`Chart Race: ${wrong}`);

  useSceneFont(fontFamily);
  useSceneMono();
  const family = familyOf(fontFamily);
  const letters = [
    ...new Set(
      [
        title,
        period,
        prefix,
        suffix,
        ...points,
        ...rows.map((s) => s.name),
        "0123456789.,KMBT",
      ].join(""),
    ),
  ].join("");
  const { ready, release } = useFaces(
    [
      { family, weight: 600, text: letters },
      {
        family: monoStack(),
        weight: 700,
        text: [
          ...new Set(`${points.join("")}0123456789.,KMBT${prefix}${suffix}`),
        ].join(""),
      },
    ],
    "Chart Race",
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
  const plan = useMemo(() => {
    if (!ready || !race) return null;
    const marked =
      highlight === undefined
        ? (race.final[0] ?? 0)
        : rows.findIndex((s) => s.name === highlight);
    const press = new Press(
      (s) => `600 ${s}px ${family}`,
      (s) => `700 ${s}px ${monoStack()}`,
      isRendering && Math.max(w, h) > 1300,
    );
    const look = lookOf(
      theme === "dark" ? "dark" : "light",
      accent,
      background,
      rows,
      race,
      marked,
    );
    const write = writer(race.max, format, decimalsOf(rows), {
      prefix,
      suffix,
    });
    const scene = sceneOf(
      race,
      { title, period, times: points, names: rows.map((s) => s.name), write },
      look,
      press,
      aspect,
    );
    return { press, scene };
  }, [
    ready,
    race,
    rows,
    points,
    highlight,
    family,
    isRendering,
    w,
    h,
    theme,
    accent,
    background,
    format,
    prefix,
    suffix,
    title,
    period,
    aspect,
  ]);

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
      if (!film.current) return;
      if (again()) setLost((n) => n + 1);
      else setProblem(LET_GO);
    };
    own?.addEventListener("webglcontextlost", gone);
    return () => own?.removeEventListener("webglcontextlost", gone);
  }, [lost, again]);
  useEffect(() => {
    if (wrong) release();
  }, [wrong, release]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `warm` counts how often it looked whether the graphics card is ready
  useLayoutEffect(() => {
    const own = canvas.current;
    if (!plan || !own || problem) return;
    const fail = (error: unknown) => {
      // A canvas the graphics card has let go of never draws again. A new one does.
      const gone = film.current
        ? film.current.film.lost
        : own.getContext("webgl2")?.isContextLost();
      if (gone && again()) {
        film.current = null;
        return setLost(lost + 1);
      }
      const why = gone
        ? LET_GO
        : error instanceof Error
          ? error.message
          : String(error);
      if (isRendering)
        throw new Error(
          film.current
            ? `Chart Race: ${why}`
            : `Chart Race needs WebGL 2 and a graphics card. Render with --gl=angle (on Linux --gl=angle-egl), or put Config.setChromiumOpenGlRenderer("angle") in remotion.config.ts. ${why}`,
        );
      setProblem(why);
      release();
    };
    try {
      if (film.current?.film.lost) film.current = null;
      const first = !film.current;
      film.current ??= { film: new Film(own), scene: null };
      const { film: camera } = film.current;
      // The page goes on while the graphics card gets ready for its first picture.
      if (!isRendering && (first || !camera.ready)) {
        const timer = setTimeout(() => setWarm((n) => n + 1), 16);
        return () => clearTimeout(timer);
      }
      const fresh = film.current.scene !== plan.scene;
      if (fresh) {
        camera.build(plan.scene.meshes);
        plan.press.run(camera);
        film.current.scene = plan.scene;
      }
      const still = isRendering || paused;
      const now = clamp(t * speed, 0, SECONDS);
      const shutter = (0.5 * speed) / fps;
      const shot = {
        ...plan.scene.shot(now),
        parts: (within: number) =>
          plan.scene.parts(clamp(now + within * shutter, 0, SECONDS), now),
        moving: still && now > START - 0.1 && now < START + RACE + 0.2,
      };
      const quick = { samples: 4, map: 2048, domes: 3 } as const;
      if (!isRendering && paused) {
        // A little of the finished picture at a time, so that the page never waits for it.
        let from = 0;
        let next = 0;
        const more = () => {
          try {
            camera.shoot(shot, w, h, {
              samples: FINE,
              map: 4096,
              domes: 2,
              part: [from, from + SLICE],
            });
            from += SLICE;
            if (from < FINE) next = requestAnimationFrame(more);
            else held.current.good = 60;
          } catch (error) {
            fail(error);
          }
        };
        // What is new shows at once, and gets better from there.
        if (fresh) {
          camera.shoot(shot, w, h, quick);
          next = requestAnimationFrame(more);
        } else more();
        release();
        return () => cancelAnimationFrame(next);
      }
      camera.shoot(
        shot,
        w,
        h,
        isRendering
          ? { samples: clamp(samples, 1, 1024), map: 4096, domes: 2 }
          : quick,
      );
      held.current.good++;
      if (isRendering) {
        camera.finish();
        if (camera.lost) throw new Error(LET_GO);
      }
      release();
    } catch (error) {
      fail(error);
    }
  }, [
    plan,
    t,
    speed,
    w,
    h,
    fps,
    samples,
    paused,
    isRendering,
    problem,
    lost,
    warm,
    release,
    again,
  ]);

  const says = wrong ?? problem;
  return (
    <AbsoluteFill style={{ background: background ?? sceneStyle(theme).room }}>
      <canvas
        key={lost}
        ref={canvas}
        width={w}
        height={h}
        style={{ width: "100%", height: "100%", display: "block" }}
      />
      {says ? (
        <AbsoluteFill
          style={{
            alignItems: "center",
            justifyContent: "center",
            padding: "8%",
            textAlign: "center",
            font: `500 ${Math.round(Math.min(width, height) / 26)}px ${family}`,
            color: sceneStyle(theme).text.main,
            background: background ?? sceneStyle(theme).room,
          }}
        >
          Chart Race: {says}
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};

/** A bar chart race: strips of felt roll out over time and climb over each other. Length, scale and figure agree in every frame. */
export const ChartRace = ({
  series,
  times,
  title,
  period,
  highlight,
  format = "auto",
  prefix = "",
  suffix = "",
  accent = SCENE_ACCENT,
  theme = "light",
  background,
  fontFamily = SCENE_FONT,
  speed = 1,
  delay = 0,
  samples = 128,
}: ChartRaceProps) => {
  // Without figures of your own it shows the sample, complete.
  const sample =
    series === undefined && times === undefined ? chartRaceSample : undefined;
  // Exporting only the sound skips the picture, and nothing would end the wait for it.
  if (!Internals.useVideoEnabled()) return null;
  return (
    <Track
      series={series ?? sample?.series ?? []}
      times={times ?? sample?.times ?? []}
      title={title ?? sample?.title ?? ""}
      period={period ?? sample?.period ?? ""}
      highlight={highlight}
      format={format}
      prefix={prefix}
      suffix={suffix}
      accent={accent}
      theme={theme}
      background={background}
      fontFamily={fontFamily}
      speed={speed}
      delay={delay}
      samples={samples}
    />
  );
};
