"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AbsoluteFill,
  Internals,
  useDelayRender,
  useRemotionEnvironment,
} from "remotion";
import {
  SCENE_FPS,
  useSceneConfig,
  useSceneFrame,
  useSceneFrameCount,
} from "@/lib/rolldot/frame-rate";
import { SCENE_FONT, useSceneFont } from "@/lib/rolldot/scene-font";
import {
  monoStack,
  SCENE_ACCENT,
  type SceneTheme,
  sceneStyle,
  useSceneMono,
} from "@/lib/rolldot/scene-style";
import { graphemes, reasonOf } from "./check";
import { EMPTY, Film } from "./film";
import { clamp, exposure } from "./math";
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
const NAME = "Chart Race";
const LET_GO =
  "the graphics card keeps letting go of the picture. Close other tabs that draw a lot, or render with --concurrency=1.";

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
  // The frame rate of the video, for the shutter. Everything else counts at 30.
  const fps = SCENE_FPS / useSceneFrameCount()(1);
  const t = (useSceneFrame() - delay) / 30;
  const { isRendering } = useRemotionEnvironment();
  const { cancelRender } = useDelayRender();
  const [problem, setProblem] = useState<string | null>(null);
  // Who comes back to a moment has not rested there yet.
  const visit = useMemo(() => ({ t }), [t]);
  const [rested, setRested] = useState<typeof visit | null>(null);
  const [lost, setLost] = useState(0);
  const [warm, setWarm] = useState(0);
  // A laptop that wakes up may lose its picture now and then. Five times without a good stretch in between means it cannot hold it.
  const held = useRef({ canvas: -1, falls: 0, good: 0 });
  const data = JSON.stringify([series, times]);
  const [rows, points] = useMemo(
    () => JSON.parse(data) as [ChartRaceSeries[], string[]],
    [data],
  );
  const [race, wrong] = useMemo(() => {
    const why = problemWith(rows, points, highlight, {
      title,
      period,
      prefix,
      suffix,
    });
    if (why) return [null, why] as const;
    const made = planRace(rows, points.length);
    return made.crowded
      ? ([
          null,
          `The order changes ${made.swaps.length} times, too often to follow in ${Math.round(RACE)} seconds. Show fewer points in time or fewer series.`,
        ] as const)
      : ([made, null] as const);
  }, [rows, points, highlight, title, period, prefix, suffix]);

  useSceneFont(fontFamily);
  useSceneMono();
  const family = familyOf(fontFamily);
  const signs = (texts: string[]) =>
    // A text that is turned away is not loaded either.
    [...new Set(texts.flatMap((text) => graphemes(wrong ? "" : text)))]
      .join("")
      .trim() || "0";
  const figures = [...points, prefix, suffix, "0123456789.,KMBT"];
  const {
    ready,
    error: unset,
    hold,
    release,
  } = useFaces(
    [
      {
        family,
        weight: 600,
        text: signs([title, period, ...rows.map((s) => s.name), ...figures]),
      },
      { family: monoStack(), weight: 700, text: signs(figures) },
    ],
    NAME,
  );

  // Once the preview stands still there is time for the finished picture.
  useEffect(() => {
    if (isRendering) return;
    const timer = setTimeout(() => setRested(visit), 250);
    return () => clearTimeout(timer);
  }, [visit, isRendering]);
  // Asked of the frame itself: the next one is quick again from its first drawing on.
  const paused = rested === visit;

  const aspect = width / height;
  const dpr = isRendering
    ? window.devicePixelRatio
    : Math.min(1, 1280 / Math.max(width, height));
  const [w, h] = [Math.round(width * dpr), Math.round(height * dpr)];
  const fine = isRendering && Math.max(w, h) > 1300;
  // Without the colours, which may change from frame to frame.
  const { plan, refused } = useMemo((): {
    plan?: { press: Press; scene: Scene };
    refused?: string;
  } => {
    if (!ready || !race) return {};
    try {
      const press = new Press(
        (s) => `600 ${s}px ${family}`,
        (s) => `700 ${s}px ${monoStack()}`,
        fine,
      );
      const names = rows.map((s) => s.name);
      const write = writer(race.max, format, decimalsOf(rows), {
        prefix,
        suffix,
      });
      return {
        plan: {
          press,
          scene: sceneOf(
            race,
            { title, period, times: points, names, write },
            press,
            aspect,
          ),
        },
      };
    } catch (error) {
      return { refused: reasonOf(error) };
    }
  }, [
    ready,
    race,
    rows,
    points,
    family,
    fine,
    format,
    prefix,
    suffix,
    title,
    period,
    aspect,
  ]);
  const scene = plan?.scene;
  const dressed = useMemo(
    () =>
      race &&
      scene?.dressed(
        lookOf(
          theme === "dark" ? "dark" : "light",
          accent,
          background,
          rows,
          race,
          highlight === undefined
            ? (race.final[0] ?? 0)
            : rows.findIndex((s) => s.name === highlight),
        ),
      ),
    [scene, race, rows, highlight, theme, accent, background],
  );
  const note =
    wrong ?? (unset === undefined ? (refused ?? problem) : reasonOf(unset));

  useEffect(
    () => () => {
      film.current?.film.dispose();
      film.current = null;
    },
    [],
  );
  // The browser may say that the graphics card is gone, or a drawing may notice. Both lead to the same next canvas.
  const renew = useCallback(() => {
    const { canvas: told, falls, good } = held.current;
    if (told === lost) return;
    held.current = {
      canvas: lost,
      falls: good < 60 ? falls + 1 : 1,
      good: 0,
    };
    film.current = null;
    if (held.current.falls >= 5) return setProblem(LET_GO);
    hold();
    setLost(lost + 1);
  }, [hold, lost]);
  useLayoutEffect(() => {
    const own = canvas.current;
    if (!own || note) return;
    own.addEventListener("webglcontextlost", renew);
    return () => own.removeEventListener("webglcontextlost", renew);
  }, [renew, note]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `warm` counts how often it looked whether the graphics card is ready
  useLayoutEffect(() => {
    if (note) {
      if (!isRendering) release();
      return;
    }
    const own = canvas.current;
    if (!plan || !dressed || !own) return;
    let blank = false;
    const fail = (error: unknown) => {
      // A canvas the graphics card has let go of never draws again. A new one does.
      const gone = film.current
        ? film.current.film.lost
        : own.getContext("webgl2")?.isContextLost();
      if (gone && !blank) return renew();
      const why = reasonOf(error);
      const text = film.current
        ? why
        : `this picture needs WebGL 2 and a graphics card. Render with --gl=angle (on Linux --gl=angle-egl), or put Config.setChromiumOpenGlRenderer("angle") in remotion.config.ts. ${why}`;
      // Before anything else: an error boundary around the scene would keep a thrown error to itself.
      if (isRendering) return cancelRender(new Error(`${NAME}: ${text}`));
      setProblem(text);
      release();
    };
    try {
      const first = !film.current;
      film.current ??= { film: new Film(own), scene: null };
      const { film: camera } = film.current;
      if (camera.lost) return renew();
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
      // The shutter is open for half a frame of the video, whatever its frame rate.
      const { now, at } = exposure(t, speed, fps, 0.5, SECONDS);
      const shot = {
        ...dressed.shot(now),
        parts: (within: number) => dressed.parts(at(within), now),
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
            else {
              camera.finish(false);
              held.current.good = 60;
            }
            if (camera.lost) renew();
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
        camera.finish(true);
        blank = camera.lost;
        // Without this the frame would go out empty: the browser shows nothing of what a new canvas draws in it.
        if (blank) throw new Error(EMPTY);
      }
      if (camera.lost) return renew();
      if (isRendering)
        return camera.settle(release, (error) =>
          cancelRender(new Error(`${NAME}: ${reasonOf(error)}`)),
        );
      release();
    } catch (error) {
      fail(error);
    }
  }, [
    plan,
    dressed,
    t,
    speed,
    w,
    h,
    fps,
    samples,
    paused,
    isRendering,
    note,
    warm,
    renew,
    release,
    cancelRender,
  ]);

  return (
    <AbsoluteFill
      style={{ backgroundColor: background ?? sceneStyle(theme).room }}
    >
      <canvas
        key={lost}
        ref={canvas}
        width={w}
        height={h}
        style={{ width: "100%", height: "100%", display: "block" }}
      />
      {note ? <Notice theme={theme}>{note}</Notice> : null}
    </AbsoluteFill>
  );
};

/** What the preview shows in place of a picture. A render stops with the same words, whatever stands around the scene. */
const Notice = ({
  theme,
  children,
}: {
  theme: SceneTheme;
  children: string;
}) => {
  const { width } = useSceneConfig();
  const { isRendering } = useRemotionEnvironment();
  const { cancelRender } = useDelayRender();
  if (isRendering) cancelRender(new Error(`${NAME}: ${children}`));
  const style = sceneStyle(theme);
  return (
    <AbsoluteFill
      style={{
        alignItems: "center",
        justifyContent: "center",
        padding: "8%",
        background: style.room,
        color: style.text.main,
        font: `500 ${Math.max(16, width / 48)}px/1.45 system-ui, sans-serif`,
        textAlign: "center",
      }}
    >
      <div>
        {NAME}: {children}
      </div>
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
