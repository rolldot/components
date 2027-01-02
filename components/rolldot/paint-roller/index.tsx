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
  SCENE_ACCENT,
  type SceneTheme,
  sceneStyle,
} from "@/lib/rolldot/scene-style";
import { actFor } from "./action";
import { clean, graphemes, troubleWith, wordsOf } from "./check";
import { EMPTY, Film } from "./film";
import {
  fitLetters,
  type Letters,
  measureLetters,
  type Piece,
  piecesOf,
  printLetters,
} from "./letters";
import { lookOf } from "./look";
import { mix } from "./math";
import { placeOf, planFor, type Shape, spot } from "./plan";
import { familyOf, useFaces } from "./print";
import { paintRollerSample } from "./sample";
import {
  dripFor,
  farOf,
  meshesFor,
  type Setup,
  shotAt,
  viewsFor,
} from "./scene";
import { PAGE, pagesFor, paintPage, type Sheet, titleFor } from "./wall";

export { paintRollerSeconds } from "./check";
export { paintRollerSample } from "./sample";

export type PaintRollerProps = {
  /** What gets done, printed on the wall above the stripe. Up to about 20 characters stay in one line. */
  title?: string;
  /** What the paint leaves free, up to 14 characters. The percentage it ends at by default. */
  text?: string;
  /** Where the paint begins, in percent. What lies before it is painted already and dry. */
  from?: number;
  /** Where the paint ends, in percent, from 20 to 100. */
  to?: number;
  /** The roller runs dry and gets stuck just before the end, like every progress bar. false paints it in one go. */
  stall?: boolean;
  /** Marks and percentages along the stripe. */
  showScale?: boolean;
  /** Color of the paint, any CSS color. */
  accent?: string;
  /** "light" is a pale grey wall by day, "dark" a dark one in the evening. */
  theme?: SceneTheme;
  /** Color of the wall. The theme picks one by default. */
  background?: string;
  /** Typeface of everything on the wall. Load your own first. Instrument Sans, the default, loads by itself. */
  fontFamily?: string;
  /** Weight of the large text. It has to be one you load. */
  fontWeight?: number;
  /** Size of the stripe in the picture, from 0.5 to 1. */
  scale?: number;
  /** 2 is twice as fast, from 0.25 to 4. Pass it to `paintRollerSeconds` as well. */
  speed?: number;
  /** Frames, counted at 30 a second, that the first picture waits. Pass it to `paintRollerSeconds` as well. */
  delay?: number;
  /** Pictures averaged into every rendered frame, up to 1024. More is smoother and slower. */
  samples?: number;
};

const NAME = "Paint Roller";
const TITLE_WEIGHT = 600;

const LET_GO =
  "the graphics card let go of the picture five times. Close other tabs that use it, or render with --concurrency=1.";

/** The scene, and what has to be printed for it. */
type Staged = Omit<Setup, "pieces"> & { sheet: Sheet };
/** What stands between a new canvas and its first picture, in steps small enough not to hold the page up. */
type Stage = {
  film: Film;
  /** What the canvas is ready for once no steps are left. */
  scene: Staged | null;
  /** What is there. Empty while a part of it is missing. */
  bodies: Shape | null;
  sheet: Sheet | null;
  letters: Letters | null;
  pieces: Piece[];
  jobs: (() => void)[];
  /** The shaders are there and have been checked. */
  sound: boolean;
};

/** Sets the steps for everything that is not there yet. Whatever interrupts them starts the same part again. */
const prepare = (own: Stage, scene: Staged) => {
  const { film } = own;
  const { plan, sheet, letters } = scene;
  own.scene = scene;
  own.jobs = [];
  if (own.bodies !== plan.shape) {
    own.bodies = null;
    for (const [name, make] of Object.entries(meshesFor(plan)))
      own.jobs.push(() => film.mesh(name, make()));
    own.jobs.push(() => {
      own.bodies = plan.shape;
    });
  }
  if (own.sheet !== sheet) {
    own.sheet = null;
    const paper = document.createElement("canvas");
    own.jobs.push(
      () => film.sheet(...PAGE, sheet.pages),
      ...sheet.pages.map((page, k) => () => {
        paintPage(paper, page);
        film.page(k, paper);
      }),
      () => {
        film.dry();
        own.sheet = sheet;
      },
    );
  }
  if (own.letters !== letters) {
    own.letters = null;
    own.jobs.push(() => {
      const ink = printLetters(letters);
      const far = measureLetters(ink, letters.w, letters.h);
      own.jobs.unshift(
        () => far.down(),
        () => far.across(),
        () => {
          const unit = (2 * letters.box[2]) / letters.w;
          film.letters(letters.w, letters.h, far.read(unit), letters.box);
        },
        () => {
          own.pieces = piecesOf(ink, letters);
          own.letters = letters;
        },
      );
    });
  }
};

/** What comes out, or in words why nothing does. An error boundary around the scene would keep a thrown error to itself. */
const tried = <T,>(make: () => T): { made?: T; refused?: string } => {
  try {
    return { made: make() };
  } catch (error) {
    return { refused: wordsOf(error) };
  }
};

const Wall = ({
  title,
  text,
  from,
  to,
  stall,
  showScale,
  accent,
  theme,
  background,
  fontFamily,
  fontWeight,
  scale,
  speed,
  delay,
  samples,
}: Required<Omit<PaintRollerProps, "background">> &
  Pick<PaintRollerProps, "background">) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const drawing = useRef(false);
  /** The last canvas that was lost, how many were in a row, and the pictures drawn since. */
  const held = useRef({ canvas: -1, falls: 0, good: 0 });
  const { width, height } = useSceneConfig();
  // The shutter is open for less than half a frame of the video, whatever its frame rate. The scene itself counts 30 a second.
  const fps = SCENE_FPS / useSceneFrameCount()(1);
  const t = (useSceneFrame() - delay) / SCENE_FPS;
  const { isRendering } = useRemotionEnvironment();
  const { cancelRender } = useDelayRender();
  const [problem, setProblem] = useState<string | null>(null);
  // Coming back to the same moment is a new visit, even before the timer of the last one has run out.
  const visit = useMemo(() => ({ t }), [t]);
  const [rested, setRested] = useState<typeof visit | null>(null);
  const [lost, setLost] = useState(0);
  const [step, setStep] = useState(0);
  const mode = theme === "dark" ? "dark" : "light";
  useSceneFont(fontFamily);
  const family = familyOf(fontFamily);
  const signs = (all: string) =>
    [...new Set(graphemes(all))].join("").trim() || "0";
  const {
    ready,
    error: fontError,
    hold,
    release,
    holding,
  } = useFaces(
    [
      { family, weight: fontWeight, text: signs(text) },
      {
        family,
        weight: TITLE_WEIGHT,
        text: signs(`${title}${showScale ? "0123456789%" : ""}`),
      },
    ],
    NAME,
  );

  // Once the preview stands still there is time for the finished picture.
  useEffect(() => {
    if (isRendering) return;
    const timer = setTimeout(() => setRested(visit), 250);
    return () => clearTimeout(timer);
  }, [visit, isRendering]);
  const paused = rested === visit;

  const aspect = width / height;
  const dpr =
    isRendering && typeof window !== "undefined"
      ? window.devicePixelRatio
      : Math.min(1, 1280 / Math.max(width, height));
  const [w, h] = [Math.round(width * dpr), Math.round(height * dpr)];
  const plan = useMemo(() => planFor(aspect), [aspect]);
  const act = useMemo(
    () => actFor(plan, { from, to, stall }),
    [plan, from, to, stall],
  );
  const stretched = stall && to >= 100;
  const marks = useMemo(
    () => (stretched ? [0, 25, 50, 75, 99, 100] : [0, 25, 50, 75, 100]),
    [stretched],
  );
  // Each of these stays the same object as long as nothing it shows changes: only then does the canvas keep it.
  const sheet = useMemo(() => {
    if (!ready) return {};
    const small = (s: number) => `${TITLE_WEIGHT} ${s}px ${family}`;
    return tried(() =>
      pagesFor(
        plan,
        titleFor(plan, title, small),
        showScale,
        marks,
        stretched,
        small,
      ),
    );
  }, [ready, plan, title, showScale, marks, stretched, family]);
  const goal = Math.min(act.last, plan.long);
  const letters = useMemo(() => {
    if (!ready) return {};
    const down = plan.shape === "tall";
    const [a, b] = [0.42, goal - 0.42];
    // Where the stripe runs down, the letters stand low, where the paint gets scarce.
    const deep = mix(a, b, down ? 0.62 : 0.5);
    const mid = spot(plan, deep, 0);
    const long = Math.min(deep - a, b - deep);
    const wide = plan.half - (down ? 0.42 : 0.62);
    return tried(() =>
      fitLetters(text, (s) => `${fontWeight} ${s}px ${family}`, [
        mid[0],
        mid[1],
        down ? wide : long,
        down ? long : wide,
      ]),
    );
  }, [ready, plan, goal, text, family, fontWeight]);
  // A colour by its name is asked of the browser, and only once the typefaces are there is this surely one.
  const look = useMemo(
    () => (ready ? tried(() => lookOf(mode, accent, plan, background)) : {}),
    [ready, mode, accent, plan, background],
  );
  const scene = useMemo((): Staged | null => {
    if (!sheet.made || !letters.made || !look.made) return null;
    const { top, low } = sheet.made;
    const views = viewsFor(plan, act, aspect, top, low, scale);
    return {
      ...{ plan, act, aspect, views, look: look.made },
      ...{ sheet: sheet.made, letters: letters.made },
      drip: dripFor(
        plan,
        act,
        showScale
          ? marks.map((m) => [
              placeOf(plan, m, stretched),
              m === 100 ? 0.62 : 0.32,
            ])
          : [],
      ),
      ...farOf(plan, views, aspect),
    };
  }, [
    sheet,
    letters,
    look,
    plan,
    act,
    marks,
    stretched,
    showScale,
    aspect,
    scale,
  ]);

  useEffect(
    () => () => {
      stage.current?.film.dispose();
      stage.current = null;
    },
    [],
  );

  const note =
    fontError == null
      ? (sheet.refused ?? letters.refused ?? look.refused ?? problem)
      : wordsOf(fontError);

  // The event and the drawing can both notice the same loss. Together they count it once, and a new canvas takes over.
  // Once a render has begun to draw it stops instead: the browser would hand over an empty frame.
  const recover = useCallback(() => {
    if (isRendering && drawing.current)
      return cancelRender(new Error(`${NAME}: ${EMPTY}`));
    const { canvas: told, falls, good } = held.current;
    if (told === lost) return;
    // Only losses in a row count. In between it has drawn a second of film or a finished picture.
    held.current = { canvas: lost, falls: good < 60 ? falls + 1 : 1, good: 0 };
    stage.current = null;
    if (held.current.falls >= 5) return setProblem(LET_GO);
    hold();
    setLost(lost + 1);
  }, [hold, lost, isRendering, cancelRender]);
  useLayoutEffect(() => {
    const own = canvas.current;
    if (!own || note) return;
    own.addEventListener("webglcontextlost", recover);
    return () => own.removeEventListener("webglcontextlost", recover);
  }, [recover, note]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `step` calls for the next step of the preparation
  useLayoutEffect(() => {
    if (note) {
      if (!isRendering) release();
      return;
    }
    if (!scene || !canvas.current) return;
    let again = 0;
    const next = () => setStep((k) => k + 1);
    try {
      if (stage.current?.film.lost) return recover();
      stage.current ??= {
        film: new Film(canvas.current),
        ...{ scene: null, bodies: null, sheet: null, letters: null },
        ...{ pieces: [], jobs: [], sound: false },
      };
      const own = stage.current;
      const { film } = own;
      const old = own.scene;
      // What only moves or changes its colour needs no preparation.
      if (
        old?.plan === scene.plan &&
        old.sheet === scene.sheet &&
        old.letters === scene.letters
      )
        own.scene = scene;
      // In the preview the last preparation comes to its end first. A text that changes in every frame would otherwise never be seen.
      else if (isRendering || !own.jobs.length || old?.plan !== scene.plan)
        prepare(own, scene);
      // A little at a time, so that the page never stops. A render may only do so while Remotion waits for this canvas.
      const patient = !isRendering || holding();
      const later = () => {
        if (isRendering) {
          const timer = window.setTimeout(next, 4);
          return () => window.clearTimeout(timer);
        }
        const frame = requestAnimationFrame(next);
        return () => cancelAnimationFrame(frame);
      };
      const start = performance.now();
      while (own.jobs.length) {
        own.jobs.shift()?.();
        if (patient && performance.now() - start > 6 && own.jobs.length)
          return later();
      }
      if (!own.sound) {
        if (film.lost) return recover();
        if (patient && !film.compiled) return later();
        film.check();
        own.sound = true;
      }

      const shown = own.scene ?? scene;
      const behind = shown !== scene;
      const still = isRendering || (paused && !behind);
      const count = isRendering ? samples : still ? 96 : 4;
      drawing.current = true;
      film.passes(shown.act.table);
      film.begin(
        shotAt(
          { ...shown, pieces: own.pieces },
          t * speed,
          (0.42 * speed) / fps,
          !still,
        ),
        w,
        h,
        {
          samples: count,
          map: still ? 2048 : 1024,
          domes: 2,
          relief: still ? 1.5 : 0.7,
          points: 4,
          taps: 4,
        },
      );
      if (still && !isRendering) {
        // The finished picture grows in small portions, and what is there is shown once it is better than the quick one.
        const more = () => {
          if (film.lost) return recover();
          try {
            if (film.add(6)) {
              film.show();
              film.finish(false);
              held.current.good = 60;
            } else again = requestAnimationFrame(more);
            if (film.lost) recover();
          } catch (error) {
            if (film.lost) return recover();
            setProblem(wordsOf(error));
          }
        };
        again = requestAnimationFrame(more);
      } else {
        film.add(count);
        film.show();
        if (behind) again = requestAnimationFrame(next);
      }
      if (isRendering) film.finish();
      // Without this the frame would go out empty.
      if (film.lost) return recover();
      held.current.good++;
      if (isRendering)
        return film.settle(release, (error) =>
          cancelRender(new Error(`${NAME}: ${wordsOf(error)}`)),
        );
      release();
    } catch (error) {
      // A canvas the graphics card has let go of never draws again. A new one does.
      const gone = stage.current
        ? stage.current.film.lost
        : canvas.current.getContext("webgl2")?.isContextLost();
      if (gone) return recover();
      const why = wordsOf(error);
      const what = stage.current
        ? why
        : `this picture needs WebGL 2 and a graphics card. Render with --gl=angle (on Linux --gl=angle-egl), or put Config.setChromiumOpenGlRenderer("angle") in remotion.config.ts. ${why}`;
      if (isRendering) return cancelRender(new Error(`${NAME}: ${what}`));
      setProblem(what);
      release();
    }
    return () => cancelAnimationFrame(again);
  }, [
    scene,
    t,
    speed,
    w,
    h,
    fps,
    samples,
    paused,
    isRendering,
    note,
    recover,
    cancelRender,
    step,
    holding,
    release,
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

/** What the preview shows in place of a picture. A render stops with the same words, before any error boundary can swallow them. */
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

/** A paint roller draws a progress bar along a wall, runs dry at 99 percent, and finishes the rest in one wet stroke. */
export const PaintRoller = ({
  title = paintRollerSample.title,
  text,
  from = 0,
  to = 100,
  stall = true,
  showScale = true,
  accent = SCENE_ACCENT,
  theme = "light",
  background,
  fontFamily = SCENE_FONT,
  fontWeight = 600,
  scale = 1,
  speed = 1,
  delay = 0,
  samples = 160,
}: PaintRollerProps) => {
  // Exporting only the sound skips the picture, and nothing would end the wait for it.
  if (!Internals.useVideoEnabled()) return null;
  const words = {
    title: clean(title),
    text: clean(text ?? `${Math.round(to)}%`),
  };
  const trouble = troubleWith({
    ...words,
    ...{ from, to, scale, speed, delay, samples },
  });
  if (trouble) return <Notice theme={theme}>{trouble}</Notice>;
  return (
    <Wall
      {...words}
      from={from}
      to={to}
      stall={stall}
      showScale={showScale}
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
