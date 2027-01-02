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
import { useSceneConfig, useSceneFrameCount } from "@/lib/rolldot/frame-rate";
import { type SceneTheme, sceneStyle } from "@/lib/rolldot/scene-style";
import { at, timesFor } from "./action";
import { lensAt, viewsFor } from "./camera";
import { clean, NAME } from "./check";
import { EMPTY } from "./film";
import { lookOf } from "./look";
import { familyOf, useFaces } from "./print";
import { FINE, LIVE, Setup } from "./setup";
import { shapeFor } from "./shape";
import { amountsOf, splitOf } from "./split";
import { type Scene, shotAt } from "./stage";
import { settingFor } from "./words";

export type BarProps = {
  /** Frames of the scene that have passed. */
  frame: number;
  /** When the amounts begin to change, and how many frames that takes. */
  from: number;
  length: number;
  speed: number;
  previous: readonly number[];
  values: readonly number[];
  labels: readonly string[];
  title: string;
  prefix: string;
  accent: string;
  theme: SceneTheme;
  ink?: string;
  background?: string;
  fontFamily: string;
  scale: number;
};

/** Pictures averaged into every rendered frame. */
const SAMPLES = 160;

/** From a frame to its moment in the action, which is made for a change that takes 60 frames. */
const momentOf = (frame: number, from: number, length: number) => {
  const passed = frame - from;
  // A change without a length flips at its start.
  const takes = length > 0 ? length : 0;
  if (passed >= takes) return 60 + passed - takes;
  return 60 * Math.max(0, passed / takes);
};

/** So often it asks for a new canvas when the graphics card has let go of the last one. */
const LIVES = 5;
/** An error without words is an error all the same. */
const saidBy = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)) ||
  "something went wrong, and the browser does not say what.";

const Stage = ({
  frame,
  from,
  length,
  speed,
  previous,
  values,
  labels,
  title,
  prefix,
  accent,
  theme,
  ink,
  background,
  fontFamily,
  scale,
}: BarProps) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Setup | null>(null);
  const { width, height } = useSceneConfig();
  // The shutter follows the frame rate the film is really made with.
  const step = useSceneFrameCount()(1) * speed;
  const { isRendering } = useRemotionEnvironment();
  const [problem, setProblem] = useState<string | null>(null);
  // Not the time but the stay there: whoever leaves and comes back at once starts anew.
  // biome-ignore lint/correctness/useExhaustiveDependencies: every new time is a new stay
  const stay = useMemo(() => ({}), [frame]);
  const [rested, setRested] = useState<object | null>(null);
  const [lost, setLost] = useState(0);
  const [preparing, setStep] = useState(0);
  const family = familyOf(fontFamily);
  const given = JSON.stringify([
    amountsOf(previous),
    amountsOf(values),
    labels.map(clean),
    clean(title),
    prefix,
  ]);
  const {
    ready,
    error: unset,
    hold,
    release,
  } = useFaces(
    [{ family, weight: 600, text: `0123456789$%,${labels.join("")}${title}` }],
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

  // Letters are measured and colours resolved by a browser, and only where the typeface is ready there is one for sure.
  const { made, wrong } = useMemo(() => {
    if (!ready) return {};
    try {
      const [a, b, c, d, e] = JSON.parse(given) as [
        number[],
        number[],
        string[],
        string,
        string,
      ];
      const shape = shapeFor(aspect);
      const split = splitOf(a, b);
      const times = timesFor(split);
      const wording = { labels: c, title: d, prefix: e, family };
      const setting = settingFor(split, shape, wording);
      return { made: { shape, split, times, wording, setting } };
    } catch (error) {
      return { wrong: saidBy(error) };
    }
  }, [ready, given, aspect, family]);
  const scene = useMemo((): Scene | null => {
    if (!made) return null;
    const { shape, split, times, setting } = made;
    const look = lookOf(theme, accent, shape, ink, background);
    return { shape, split, times, setting, look };
  }, [made, theme, accent, ink, background]);
  const views = useMemo(
    () =>
      made
        ? viewsFor(
            made.split,
            made.shape,
            made.times,
            made.setting,
            aspect,
            scale,
          )
        : null,
    [made, aspect, scale],
  );
  const spent =
    lost < LIVES
      ? undefined
      : `the graphics card let go of the picture ${LIVES} times. Close other tabs that draw a lot, or render with a lower --concurrency.`;
  const note = spent ?? unset ?? wrong ?? problem ?? null;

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

  // biome-ignore lint/correctness/useExhaustiveDependencies: `preparing` calls for the next step of the preparation
  useLayoutEffect(() => {
    // A render ends with the note, the preview shows it.
    if (note !== null) return isRendering ? undefined : release();
    if (!made || !scene || !views || !canvas.current) return;
    let again = 0;
    const later = () => {
      again = requestAnimationFrame(() => setStep((k) => k + 1));
      return () => cancelAnimationFrame(again);
    };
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
      stage.current ??= new Setup(canvas.current);
      const { film } = stage.current;
      const { shape, split, times, setting, wording } = made;
      stage.current.build(shape);
      // In a render everything at once. In the preview a little in every frame, so that the page never stops.
      if (!stage.current.work(isRendering ? undefined : 6)) return later();
      const time = (k: number) =>
        momentOf(frame + k * step * 0.9, from, length);
      const now = at(split, shape, times, time(0));
      stage.current.print(
        now,
        split,
        shape,
        setting,
        wording,
        Math.max(w, h),
        ready,
      );
      const shot = (time: (within: number) => number) =>
        shotAt(scene, (k) => lensAt(views, shape, times, time(k)), time);
      if (
        !isRendering &&
        !stage.current.rehearse([3, 16, 28.5, 66].map((f) => shot(() => f)))
      )
        return later();

      const moves = time(-0.5) !== time(0.5) && time(0) < 90;
      const begin = (fine: boolean, count: number) =>
        film.begin({ ...shot(time), moving: fine && moves }, w, h, {
          ...(fine ? FINE : LIVE),
          samples: count,
        });
      const count = isRendering ? SAMPLES : LIVE.samples;
      begin(isRendering, count);
      film.add(count);
      film.show();
      canvas.current.style.visibility = "visible";
      if (paused && !isRendering) {
        // The quick picture is there at once, also while somebody drags a slider. The finished one takes its place as soon as
        // nothing changes any more. It grows in small portions.
        let begun = false;
        const more = () => {
          try {
            if (film.lost) return renew();
            if (!begun) begin(true, FINE.samples);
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
    made,
    scene,
    views,
    note,
    ready,
    renew,
    release,
    frame,
    from,
    length,
    step,
    w,
    h,
    paused,
    isRendering,
    preparing,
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
        style={{
          width: "100%",
          height: "100%",
          display: "block",
          visibility: "hidden",
        }}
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

/** A bar of soap is cut anew: the blade waits over the old shares, goes along to the new ones, and falls. */
export const Bar = (props: BarProps) =>
  // Exporting only the sound skips the picture, and nothing would end the wait for it.
  Internals.useVideoEnabled() ? <Stage {...props} /> : null;
