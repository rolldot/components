import {
  type CSSProperties,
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
import { useSceneFrameCount } from "@/lib/rolldot/frame-rate";
import type { useProductMotion } from "@/lib/rolldot/product-motion";
import type { ResolvedElement } from "@/lib/rolldot/timeline";
import { momentAt, planFor, zoomed } from "./action";
import { familyOf, useFaces } from "./faces";
import { EMPTY, Film, type Look } from "./film";
import { inkOn, labelPage, linear, numberPage } from "./print";

const NAME = "Target Tracker";
/** The room behind the glass, unless `background` brings another one. */
export const ROOM = ["#4a4a49", "#e9e9ea"];
/** So often it asks for a new canvas when the graphics card has let go of the last one. */
const LIVES = 5;
/** Pictures averaged into every frame of an export. */
const SAMPLES = 24;

const saidBy = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)) ||
  "something went wrong, and the browser does not say what.";

export type GlassProps = {
  scene: ReturnType<typeof useProductMotion>;
  sweep: ResolvedElement;
  speed: number;
  /** Start and end as shares of the goal. */
  from: number;
  to: number;
  label: string;
  /** The goal in full and short. */
  goals: [string, string];
  percent: string;
  rest: string;
  /** The widest percentage and rest of the scene. */
  widest: { percent: string; rest: string };
  /** What the scene says in the end. */
  last: { percent: string; rest: string };
};

export function Glass(props: GlassProps) {
  // Exporting only the sound skips the picture, and nothing would end the wait for it.
  if (!Internals.useVideoEnabled()) return null;
  const { accent, color, background } = props.scene;
  for (const [name, css] of [
    ["accent", accent],
    ["ink", color],
  ])
    if (typeof CSS !== "undefined" && !CSS.supports("color", css))
      return (
        <Notice scene={props.scene}>
          {`${name} is ${JSON.stringify(css)}, and that is not a color. Write it like "#FF5834" or "tomato".`}
        </Notice>
      );
  if (
    background !== undefined &&
    typeof CSS !== "undefined" &&
    !CSS.supports("background", background)
  )
    return (
      <Notice scene={props.scene}>
        {`background is ${JSON.stringify(background)}, and that is not a CSS background. Write it like "#101010".`}
      </Notice>
    );
  // The light and the colors in the glass are worked out from the background, and nothing tells them what a picture shows.
  if (
    background !== undefined &&
    /\\|\b(?:url|src|image|image-set|element|cross-fade)\(/i.test(background)
  )
    return (
      <Notice scene={props.scene}>
        {`background takes a color or a gradient here, no picture. Over a picture of your own, background="transparent" shows the flat card.`}
      </Notice>
    );
  return <Scene {...props} />;
}

function Scene({
  scene,
  sweep,
  speed,
  from,
  to,
  label,
  goals,
  percent,
  rest,
  widest,
  last,
}: GlassProps) {
  const { dark, accent, color, background, width, height, frame, type } = scene;
  const canvas = useRef<HTMLCanvasElement>(null);
  const film = useRef<Film | null>(null);
  const since = useRef(0);
  const { isRendering } = useRemotionEnvironment();
  const perFrame = useSceneFrameCount()(1);
  const [problem, setProblem] = useState<string | null>(null);
  const [lost, setLost] = useState(0);
  const [step, setStep] = useState(0);
  // Not the time but the stay there: whoever leaves and comes back at once starts anew.
  // biome-ignore lint/correctness/useExhaustiveDependencies: every new time is a new stay
  const stay = useMemo(() => ({}), [frame]);
  const [rested, setRested] = useState<object | null>(null);
  const family = familyOf(String(type.fontFamily ?? "sans-serif"));
  // The same letters in every frame, or the typeface would be asked for again and again.
  const letters = `0123456789%,.…KMBT Goal reached over target remaining ${label}${goals.join("")}`;
  const {
    ready,
    error: unset,
    hold,
    release,
  } = useFaces(
    [
      { family, weight: 600, text: letters },
      { family, weight: 700, text: "0123456789.%KMBT" },
    ],
    NAME,
  );

  // Once the preview stands still there is time for the finished picture.
  useEffect(() => {
    if (isRendering) return;
    const timer = setTimeout(() => setRested(stay), 250);
    return () => clearTimeout(timer);
  }, [stay, isRendering]);
  const paused = rested === stay;

  const dpr =
    isRendering && typeof window !== "undefined"
      ? window.devicePixelRatio
      : Math.min(1, 1280 / Math.max(width, height));
  const [w, h] = [Math.round(width * dpr), Math.round(height * dpr)];
  const aspect = width / height;
  const plan = useMemo(() => planFor(aspect), [aspect]);
  const fit = Math.min(1.5, Math.max(0.3, scene.scale));
  // So many pixels has a unit on the front of the glass, in the last picture and close up.
  const sharp = Math.min(1100, (h / plan.high) * 1.2 * Math.max(1, fit));

  // Colors are resolved and letters measured by a browser, and only where the typeface is ready there is one for sure.
  const [full, short] = goals;
  const labels = useMemo(
    () =>
      ready &&
      labelPage(
        plan,
        { title: label, goals: [full, short] },
        family,
        Math.min(1400, sharp * (aspect > 1.2 ? 2 : 1.25)),
      ),
    [ready, plan, label, full, short, family, sharp, aspect],
  );
  const { percent: widePercent, rest: wideRest } = widest;
  const { percent: lastPercent, rest: lastRest } = last;
  const numbers = useMemo(
    () =>
      ready &&
      numberPage(
        plan,
        { percent, rest },
        { percent: widePercent, rest: wideRest },
        { percent: lastPercent, rest: lastRest },
        family,
        sharp,
      ),
    [
      ready,
      plan,
      percent,
      rest,
      widePercent,
      wideRest,
      lastPercent,
      lastRest,
      family,
      sharp,
    ],
  );
  const look = useMemo((): Look | null => {
    if (!ready) return null;
    const own = background === undefined ? null : linear(background);
    const room = linear(ROOM[dark ? 0 : 1]);
    const [tint, ink] = [linear(accent), linear(color)];
    if (!room || !tint || !ink) return null;
    return {
      dark,
      bare: background !== undefined,
      accent: tint,
      room: own ?? room,
      ink,
      inkWet: inkOn(ink, tint),
    };
  }, [ready, background, dark, accent, color]);
  const unseen =
    ready && !look
      ? "a color is transparent or cannot be worked out. Pass accent and ink as opaque colors."
      : undefined;
  const spent =
    lost < LIVES
      ? undefined
      : `the graphics card let go of the picture ${LIVES} times. Close other tabs that draw a lot, or render with a lower --concurrency.`;
  const note = spent ?? unset ?? unseen ?? problem;

  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      // Strict mode only looks whether it can go, and is back at once.
      setTimeout(() => {
        if (here.current) return;
        film.current?.dispose();
        film.current = null;
      });
    };
  }, []);

  // The browser may tell of a loss, or a drawing may come upon it. Either way this canvas is spent, and a new one takes over.
  const renew = useCallback(() => {
    // In a render the picture may have gone out already, and it was empty.
    if (isRendering) return setProblem(EMPTY);
    film.current = null;
    hold();
    setLost(lost + 1);
  }, [hold, lost, isRendering]);
  useLayoutEffect(() => {
    const own = canvas.current;
    if (!own || note) return;
    own.addEventListener("webglcontextlost", renew);
    return () => own.removeEventListener("webglcontextlost", renew);
  }, [renew, note]);

  const { start, length } = sweep;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `step` calls for another look at the shader
  useLayoutEffect(() => {
    // A render ends with the note, the preview shows it.
    if (note) return isRendering ? undefined : release();
    if (!labels || !numbers || !look || !canvas.current) return;
    let again = 0;
    const fail = (error: unknown) => {
      // A canvas the graphics card has let go of never draws again. A new one does.
      const gone = film.current
        ? film.current.lost
        : canvas.current?.getContext("webgl2")?.isContextLost();
      if (gone) return renew();
      setProblem(
        film.current
          ? saidBy(error)
          : `this picture needs WebGL 2 and a graphics card. Render with --gl=angle (on Linux --gl=angle-egl), or put Config.setChromiumOpenGlRenderer("angle") in remotion.config.ts. ${saidBy(error)}`,
      );
    };
    try {
      if (film.current?.lost) return renew();
      if (!film.current) {
        film.current = new Film(canvas.current);
        since.current = performance.now();
      }
      const own = film.current;
      // The preview gives way while the driver is busy with the shader, for ten seconds at most.
      if (
        !isRendering &&
        !own.compiled &&
        performance.now() - since.current < 10_000
      ) {
        again = requestAnimationFrame(() => setStep((k) => k + 1));
        return () => cancelAnimationFrame(again);
      }
      own.check();
      own.print(0, labels);
      own.print(1, numbers);
      const at = (share: number) => {
        const moment = momentAt(
          plan,
          from,
          to,
          // The shutter is open for half of the time between two frames.
          frame - start + share * 0.5 * speed * perFrame,
          length,
        );
        return zoomed(plan, moment, fit);
      };
      const pages: [typeof labels, typeof numbers] = [labels, numbers];
      if (
        !isRendering &&
        performance.now() - since.current < 10_000 &&
        !own.warm(plan, at(0), look, pages)
      ) {
        again = requestAnimationFrame(() => setStep((k) => k + 1));
        return () => cancelAnimationFrame(again);
      }
      if (isRendering) {
        own.fine(plan, at, look, pages, w, h, SAMPLES);
        own.finish();
        // Without this the frame would go out empty.
        if (own.lost) return renew();
        return own.settle(release, fail);
      }
      own.live(plan, at(0), look, pages, w, h);
      if (own.lost) return renew();
      // A few looks at a time, so that nothing else on the page has to wait.
      const more = (done: number) => {
        try {
          own.fine(plan, () => at(0), look, pages, w, h, 12, done, done + 2);
          if (done + 2 < 12)
            again = requestAnimationFrame(() => more(done + 2));
          else own.finish();
          if (own.lost) renew();
        } catch (error) {
          fail(error);
        }
      };
      if (paused) again = requestAnimationFrame(() => more(0));
      release();
    } catch (error) {
      fail(error);
    }
    return () => cancelAnimationFrame(again);
  }, [
    labels,
    numbers,
    look,
    note,
    renew,
    release,
    plan,
    from,
    to,
    frame,
    start,
    length,
    speed,
    perFrame,
    fit,
    w,
    h,
    paused,
    isRendering,
    step,
  ]);

  return (
    <AbsoluteFill style={{ background: background ?? ROOM[dark ? 0 : 1] }}>
      <canvas
        key={lost}
        ref={canvas}
        width={w}
        height={h}
        role="img"
        aria-label={`${label}: ${percent}, ${rest}`}
        style={{ width: "100%", height: "100%", display: "block" }}
      />
      {note ? <Notice scene={scene}>{note}</Notice> : null}
    </AbsoluteFill>
  );
}

/** What the preview shows in place of a picture. A render stops with the same words, whatever the film around it does with errors. */
function Notice({
  scene,
  children,
}: {
  scene: GlassProps["scene"];
  children: string;
}) {
  const { isRendering } = useRemotionEnvironment();
  const { delayRender, cancelRender } = useDelayRender();
  if (isRendering) {
    // Never continued: where something else catches the error, the frame would count as ready and go out empty.
    delayRender(`${NAME} has stopped.`);
    cancelRender(new Error(`${NAME}: ${children}`));
  }
  const style: CSSProperties = {
    alignItems: "center",
    justifyContent: "center",
    padding: "8%",
    background: scene.dark ? "#101010" : "#ececee",
    color: scene.dark ? "#fafafa" : "#191919",
    font: `500 ${Math.max(16, scene.width / 48)}px/1.45 system-ui, sans-serif`,
    textAlign: "center",
  };
  return (
    <AbsoluteFill style={style}>
      <div>
        {NAME}: {children}
      </div>
    </AbsoluteFill>
  );
}
