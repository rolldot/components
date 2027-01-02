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
import { timesFor } from "./action";
import { lensAt, viewsFor } from "./camera";
import { clean, NAME, troubleWith } from "./check";
import { dialFor } from "./count";
import { type Counter, counterParts, paneAt, rodsAt } from "./counter";
import { EMPTY, Film } from "./film";
import { type Look, lookOf } from "./look";
import { clamp } from "./math";
import { planFor } from "./plan";
import { familyOf, useFaces } from "./print";
import {
  figurePages,
  type Page,
  type Setting,
  settingFor,
  tapePage,
  thumbPage,
  widthIn,
} from "./prints";
import { tallyCounterSample } from "./sample";
import { type Print, Setup } from "./setup";

export { tallyCounterSeconds } from "./check";
export { tallyCounterSample } from "./sample";

export type TallyCounterProps = {
  /** The number everybody waits for, from 10 to 9,999,999. The counter races to the one before it, stops, and clicks once more. */
  to?: number;
  /** Where it begins to count. */
  from?: number;
  /** What is counted. It is pressed into a strip of tape under the window. A long one goes on two lines, so up to about 50 characters. */
  label?: string;
  /** A second, smaller strip, for example "since March". */
  sublabel?: string;
  /** Language that decides how the number is grouped: "en-US" gives 10,000, "de-DE" 10.000, "fr-FR" 10 000. */
  locale?: string;
  /** Color of the row that comes up with the last click, any opaque CSS color. Its figures turn dark or white, whichever reads better. */
  accent?: string;
  /** "light" is a pale studio with a window, "dark" a dark one. */
  theme?: SceneTheme;
  /** Color of the table and of the room behind it, any opaque CSS color. The theme picks one by default. */
  background?: string;
  /** Typeface of the figures and the label. Load your own first. Instrument Sans, the default, loads by itself. */
  fontFamily?: string;
  /** Weight of that typeface. It has to be one you load. */
  fontWeight?: number;
  /** Size of the counter in the picture, from 0.5 to 1. */
  scale?: number;
  /** 2 is twice as fast, from 0.25 to 4. Pass it to `tallyCounterSeconds` as well. */
  speed?: number;
  /** Frames, counted at 30 a second, that the first picture waits. Pass it to `tallyCounterSeconds` as well. */
  delay?: number;
  /** Pictures averaged into every rendered frame, up to 1024. More is smoother and slower. */
  samples?: number;
};

/** What the housing has to know of a printed strip. */
const tapeOf = (s: Setting | null) => s && { w: s.w, h: s.h, y: s.y };
/** The print of a thumb never changes. */
const THUMB = thumbPage();
const BLANK: Page = { w: 1, h: 1, draw: () => undefined };
/** So often it asks for a new canvas when the graphics card has let go of the last one. */
const LIVES = 5;
/** An error without words is an error all the same. */
const saidBy = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)) ||
  "something went wrong, and the browser does not say what.";

/** What was made, or what went wrong. */
const tried = <T,>(make: () => T): { made?: T; wrong?: string } => {
  try {
    return { made: make() };
  } catch (error) {
    return { wrong: saidBy(error) };
  }
};

type Settings = Required<Omit<TallyCounterProps, "background">> &
  Pick<TallyCounterProps, "background">;
const Scene = ({
  to,
  from,
  label,
  sublabel,
  locale,
  accent,
  theme,
  background,
  fontFamily,
  fontWeight,
  scale,
  speed,
  delay,
  samples,
}: Settings) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Setup | null>(null);
  const { width, height } = useSceneConfig();
  // The shutter follows the frame rate the film is really made with.
  const fps = SCENE_FPS / useSceneFrameCount()(1);
  const t = (useSceneFrame() - delay) / SCENE_FPS;
  const { isRendering } = useRemotionEnvironment();
  const [problem, setProblem] = useState<string | null>(null);
  // Not the time but the stay there: whoever leaves and comes back at once starts anew.
  // biome-ignore lint/correctness/useExhaustiveDependencies: every new time is a new stay
  const stay = useMemo(() => ({}), [t]);
  const [rested, setRested] = useState<object | null>(null);
  const [lost, setLost] = useState(0);
  const [step, setStep] = useState(0);
  const mode = theme === "dark" ? "dark" : "light";
  useSceneFont(fontFamily);
  const family = familyOf(fontFamily);
  // The rings only depend on how many figures there are: a number that changes with every frame keeps them.
  const largest = 10 ** String(to).length - 1;
  const dial = useMemo(() => dialFor(largest, locale), [largest, locale]);
  const {
    ready,
    error: unset,
    hold,
    release,
  } = useFaces(
    [
      {
        family,
        weight: fontWeight,
        text: `0123456789${dial.mark}${label}${sublabel}`,
      },
    ],
    NAME,
  );

  // Once the preview stands still there is time for the finished picture.
  useEffect(() => {
    if (isRendering) return;
    const timer = setTimeout(() => setRested(stay), 250);
    return () => clearTimeout(timer);
  }, [stay, isRendering]);
  // Asked of the frame itself: the next one is quick again from its first drawing on.
  const paused = rested === stay;

  const aspect = width / height;
  const dpr =
    isRendering && typeof window !== "undefined"
      ? window.devicePixelRatio
      : Math.min(1, 1280 / Math.max(width, height));
  const [w, h] = [Math.round(width * dpr), Math.round(height * dpr)];
  const fine = Math.max(w, h) > 1400 ? 1024 : 512;
  const plan = useMemo(() => planFor(dial, aspect), [dial, aspect]);
  const times = useMemo(() => timesFor(from, to), [from, to]);
  // Colours are resolved and letters measured by a browser, and only where the typeface is ready there is one for sure.
  // Everything on its own, so that a colour or a number that moves with every frame does not have the letters printed again.
  const font = useCallback(
    (s: number) => `${fontWeight} ${s}px ${family}`,
    [fontWeight, family],
  );
  const figures = useMemo(
    () => (ready ? tried(() => figurePages(dial, plan, font)) : {}),
    [ready, dial, plan, font],
  );
  const strips = useMemo(() => {
    if (!ready) return {};
    return tried(() => {
      const first = settingFor(label, plan, "label", plan.under, widthIn(font));
      const second = settingFor(
        sublabel,
        plan,
        "sublabel",
        first ? first.y - first.h / 2 - 0.08 : plan.under,
        widthIn(font),
      );
      return {
        label: tapeOf(first),
        line: tapeOf(second),
        words: [
          ...[first, second].map((s) => (s ? tapePage(s, font) : BLANK)),
          THUMB,
        ],
      };
    });
  }, [ready, label, sublabel, plan, font]);
  const print = useMemo(
    (): Print | null =>
      figures.made && strips.made
        ? { plan, ...strips.made, figures: figures.made, fine }
        : null,
    [plan, figures, strips, fine],
  );
  const { made: look, wrong: unlit } = useMemo(
    (): { made?: Look; wrong?: string } =>
      ready ? tried(() => lookOf(mode, accent, plan, background)) : {},
    [ready, mode, accent, plan, background],
  );
  const views = useMemo(
    () => viewsFor(plan, times, aspect),
    [plan, times, aspect],
  );
  const spent =
    lost < LIVES
      ? undefined
      : `the graphics card let go of the picture ${LIVES} times. Close other tabs that draw a lot, or render with a lower --concurrency.`;
  const trouble =
    spent ?? unset ?? figures.wrong ?? strips.wrong ?? unlit ?? problem;
  const note =
    trouble === undefined || trouble === null ? null : trouble || saidBy("");

  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      // Strict mode only looks whether it can go, and is back at once.
      setTimeout(() => {
        if (here.current) return;
        stage.current?.film.dispose();
        stage.current = null;
      });
    };
  }, []);

  // The browser may tell of a loss, or a drawing may come upon it. Either way this canvas is spent once, and a new one takes over.
  const renew = useCallback(() => {
    // In a render the picture may have gone out already, and it was empty.
    if (isRendering) return setProblem(EMPTY);
    stage.current = null;
    hold();
    setLost(lost + 1);
  }, [hold, lost, isRendering]);
  useLayoutEffect(() => {
    const own = canvas.current;
    if (!own || note !== null) return;
    own.addEventListener("webglcontextlost", renew);
    return () => own.removeEventListener("webglcontextlost", renew);
  }, [renew, note]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `step` calls for the next step of the preparation
  useLayoutEffect(() => {
    // A render ends with the note, the preview shows it.
    if (note !== null) return isRendering ? undefined : release();
    if (!print || !look || !canvas.current) return;
    let again = 0;
    const fail = (error: unknown) => {
      // A canvas the graphics card has let go of never draws again. A new one does.
      const gone = stage.current
        ? stage.current.film.lost
        : canvas.current?.getContext("webgl2")?.isContextLost();
      if (gone) return renew();
      const said = stage.current
        ? saidBy(error)
        : `this picture needs WebGL 2 and a graphics card. Render with --gl=angle (on Linux --gl=angle-egl), or put Config.setChromiumOpenGlRenderer("angle") in remotion.config.ts. ${saidBy(error)}`;
      setProblem(said);
    };
    try {
      if (stage.current?.film.lost) return renew();
      stage.current ??= new Setup(new Film(canvas.current));
      const { film } = stage.current;
      stage.current.want(print);
      // In a render everything at once. In the preview a little in every frame, so that the page never stops.
      if (!stage.current.work(isRendering ? undefined : 6)) {
        again = requestAnimationFrame(() => setStep((k) => k + 1));
        return () => cancelAnimationFrame(again);
      }

      const counter: Counter = {
        plan: print.plan,
        dial,
        times,
        label: print.label,
        line: print.line,
      };
      const { end } = times;
      const now = t * speed;
      /** Seconds of the scene from one frame of the film to the next. The shutter is open for most of them. */
      const frame = speed / fps;
      /** So many of them really pass: before the start and after the end everything stands. */
      const passed =
        clamp(now + frame / 2, 0, end) - clamp(now - frame / 2, 0, end);
      const within = (k: number) => clamp(now + k * frame * 0.9, 0, end);
      /** The finished picture has its own sharpness of shadows and the blur of the shutter, the quick one goes without. */
      const begin = (fine: boolean, count: number) =>
        film.begin(
          {
            ...look,
            lens: (k) => lensAt(views, times, scale, within(k)),
            parts: (k) => counterParts(counter, look.paint, within(k), passed),
            pane: (k) => paneAt(counter, look.paint, within(k)),
            rods: (k) => rodsAt(counter, within(k)),
            moving: fine && now + frame / 2 > 0 && now - frame / 2 < end,
          },
          w,
          h,
          { samples: count, map: fine ? 2048 : 1024, domes: fine ? 2 : 3 },
        );
      const count = isRendering ? clamp(Math.round(samples), 1, 1024) : 4;
      begin(isRendering, count);
      film.add(count);
      film.show();
      if (paused && !isRendering) {
        // The quick picture is there at once, also while somebody drags a slider. The finished one takes its place as soon as
        // nothing changes any more. It grows in small portions.
        let begun = false;
        const more = () => {
          try {
            if (film.lost) return renew();
            if (!begun) begin(true, 96);
            begun = true;
            if (!film.add(6)) {
              again = requestAnimationFrame(more);
              return;
            }
            film.show();
            film.finish();
            if (film.lost) renew();
          } catch (error) {
            fail(error);
          }
        };
        again = requestAnimationFrame(more);
      }
      if (isRendering) film.finish();
      // Without this the frame would go out empty.
      if (film.lost) return renew();
      if (isRendering) return film.settle(release, fail);
      release();
    } catch (error) {
      fail(error);
    }
    return () => cancelAnimationFrame(again);
  }, [
    print,
    look,
    note,
    renew,
    views,
    scale,
    dial,
    times,
    t,
    speed,
    w,
    h,
    fps,
    samples,
    paused,
    isRendering,
    step,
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
      {note === null ? null : <Notice theme={theme}>{note}</Notice>}
    </AbsoluteFill>
  );
};

/** What the preview shows in place of a picture. A render stops with the same words, whatever the film around it does with errors. */
const Notice = ({
  theme,
  children,
}: {
  theme: SceneTheme;
  children: string;
}) => {
  const { width } = useSceneConfig();
  const { isRendering } = useRemotionEnvironment();
  const { delayRender, cancelRender } = useDelayRender();
  if (isRendering) {
    // Never continued: where something else catches the error, the frame would count as ready and go out empty.
    delayRender(`${NAME} has stopped.`);
    cancelRender(new Error(`${NAME}: ${children}`));
  }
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

/** A chrome hand counter clicks, races, stops one short of the goal, hesitates, and clicks once more. */
export const TallyCounter = ({
  to = tallyCounterSample.to,
  from = 0,
  label = tallyCounterSample.label,
  sublabel = "",
  locale = "en-US",
  accent = SCENE_ACCENT,
  theme = "light",
  background,
  fontFamily = SCENE_FONT,
  fontWeight = 600,
  scale = 1,
  speed = 1,
  delay = 0,
  samples = 160,
}: TallyCounterProps) => {
  // Exporting only the sound skips the picture, and nothing would end the wait for it.
  if (!Internals.useVideoEnabled()) return null;
  const trouble = troubleWith({
    to,
    from,
    label,
    sublabel,
    locale,
    accent,
    theme,
    background,
    scale,
    speed,
    delay,
    samples,
  });
  if (trouble)
    return (
      <Notice theme={theme === "dark" ? "dark" : "light"}>{trouble}</Notice>
    );
  return (
    <Scene
      to={to}
      from={from}
      label={clean(label)}
      sublabel={clean(sublabel)}
      locale={locale}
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
