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
  SCENE_MONO,
  type SceneTheme,
  sceneStyle,
  useSceneMono,
} from "@/lib/rolldot/scene-style";
import { timesFor } from "./action";
import { lensAt, viewsFor } from "./camera";
import { graphemes, inOrder, reasonOf, troubleWith } from "./check";
import { EMPTY, Film, SECOND_SHEET } from "./film";
import { BACK_PAPERS, DIAL_PAPER, lookOf, papersFor } from "./look";
import { clamp, exposure } from "./math";
import { backPages, frontPage, type Message } from "./paper";
import { planFor } from "./plan";
import { familyOf, useFaces } from "./print";
import { toastNotificationSample } from "./sample";
import { type Print, Setup } from "./setup";
import { dialPage, toasterParts } from "./toaster";

export { toastNotificationSeconds } from "./check";
export { toastNotificationSample } from "./sample";

export type ToastMessage = {
  /** Who sends it: an app, a team, a person. */
  app: string;
  /** What happened. Up to about 40 characters read well. */
  title: string;
  /** One more sentence below the title. */
  line?: string;
  /** When it came, as you want it written: "9:41", "2h ago", "just now". */
  time?: string;
  /** A picture next to the name, for example staticFile("logo.png"). In an SVG data address "currentColor" becomes the color of the print. */
  logo?: string;
};

export type ToastNotificationProps = {
  /** One to five messages, the oldest first. Leave it out to see the sample. */
  notifications?: readonly ToastMessage[];
  /** Which message jumps highest and fills the last picture, counted from 0. The last one by default. */
  highlight?: number;
  /** Color of the highlighted card, any CSS color. Its print turns dark or white, whichever reads better. */
  accent?: string;
  /** "light" is morning light through a window, "dark" a night kitchen lit by the glowing slots. */
  theme?: SceneTheme;
  /** Color of the table and of the room behind it. The theme picks one by default. */
  background?: string;
  /** Typeface of the cards. Load your own first. Instrument Sans, the default, loads by itself. */
  fontFamily?: string;
  /** Weight of the titles. It has to be one you load. */
  fontWeight?: number;
  /** Size of the toaster in the picture, from 0.5 to 1. */
  scale?: number;
  /** 2 is twice as fast, from 0.25 to 4. Pass it to `toastNotificationSeconds` as well. */
  speed?: number;
  /** Frames, counted at 30 a second, that the first picture waits. Pass it to `toastNotificationSeconds` as well. */
  delay?: number;
  /** Pictures averaged into every rendered frame, up to 1024. More is smoother and slower. */
  samples?: number;
};

const NAME = "Toast Notification";
const LET_GO =
  "the graphics card keeps letting go of the picture. Close other tabs that draw a lot, or render with --concurrency=1.";

/** In a drawing that asks for the colour of the text around it, that is the ink of its card. */
const inked = (src: string | undefined, ink: string) =>
  src && /^data:image\/svg\+xml/i.test(src)
    ? src.replace(/currentColor/gi, encodeURIComponent(ink))
    : (src ?? "");

type Logos = { key: string; found: (HTMLImageElement | null)[] };
/** Loads the logos. In a render a missing one is an error, in the preview its card goes without. */
const useLogos = (key: string): Logos | null => {
  const { isRendering } = useRemotionEnvironment();
  const { cancelRender } = useDelayRender();
  const [logos, setLogos] = useState<Logos | null>(null);
  useLayoutEffect(() => {
    let live = true;
    const list = JSON.parse(key) as string[];
    let missing = "";
    void Promise.all(
      list.map(async (src) => {
        if (!src) return null;
        const image = new Image();
        // Without this a picture from another address could not be put on the graphics card.
        image.crossOrigin = "anonymous";
        image.src = src;
        try {
          await image.decode();
          if (image.naturalWidth > 0) return image;
        } catch {
          // The message below says which one is missing.
        }
        missing = `${NAME}: the logo ${src.slice(0, 200)} could not be loaded. Put the file in your public folder and pass logo: staticFile("logo.png"). A picture from another address needs CORS headers.`;
        return null;
      }),
    ).then((found) => {
      if (!live) return;
      if (missing && isRendering) return cancelRender(new Error(missing));
      setLogos({ key, found });
    });
    return () => {
      live = false;
    };
  }, [key, isRendering, cancelRender]);
  return logos?.key === key ? logos : null;
};

const Toaster = ({
  messages,
  accent,
  theme,
  background,
  fontFamily,
  fontWeight,
  scale,
  speed,
  delay,
  samples,
}: Required<
  Omit<ToastNotificationProps, "notifications" | "highlight" | "background">
> &
  Pick<ToastNotificationProps, "background"> & {
    messages: readonly ToastMessage[];
  }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Setup | null>(null);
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
  // A laptop that wakes up may lose its picture now and then. Five times without a good stretch in between means it cannot hold it.
  const held = useRef({ canvas: -1, falls: 0, good: 0 });
  const [step, setStep] = useState(0);
  const mode = theme === "dark" ? "dark" : "light";
  const n = messages.length;
  const papers = useMemo(() => papersFor(accent), [accent]);
  const list = JSON.stringify(messages);
  const logos = useLogos(
    JSON.stringify(
      messages.map((m, k) => inked(m.logo, papers[k]?.ink ?? "#000")),
    ),
  );
  useSceneFont(fontFamily);
  const timed = messages.some((m) => m.time);
  // Without a time nothing is set in it, and nothing has to be fetched.
  useSceneMono(timed ? SCENE_MONO : "monospace");
  const family = familyOf(fontFamily);
  const signs = (texts: (string | undefined)[], or: string) =>
    [...new Set(texts.flatMap((text) => graphemes(text ?? "")))]
      .join("")
      .trim() || or;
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
        text: signs(
          messages.map((m) => m.title),
          "a",
        ),
      },
      {
        family,
        weight: 600,
        text: signs([...messages.map((m) => m.app), "12345"], "a"),
      },
      {
        family,
        weight: 500,
        text: signs(
          messages.flatMap((m) => [m.title, m.line]),
          "a",
        ),
      },
      ...(timed
        ? [
            {
              family: monoStack(),
              weight: 500,
              text: signs(
                messages.map((m) => m.time),
                "0",
              ),
            },
          ]
        : []),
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
  const fine = Math.max(w, h) > 1000 ? 2048 : 1024;
  const size = useMemo(() => planFor(aspect, n), [aspect, n]);
  // Without the accent, which may change from frame to frame.
  const { print, refused } = useMemo((): {
    print?: Print;
    refused?: string;
  } => {
    if (!ready || !logos) return {};
    const all = (JSON.parse(list) as ToastMessage[]).map(
      (m, k): Message => ({
        app: String(m.app ?? "").trim(),
        title: String(m.title ?? "").trim(),
        line: String(m.line ?? "").trim(),
        time: String(m.time ?? "").trim(),
        logo: logos.found[k] ?? null,
      }),
    );
    const fonts = {
      title: (s: number) => `${fontWeight} ${s}px ${family}`,
      strong: (s: number) => `600 ${s}px ${family}`,
      plain: (s: number) => `500 ${s}px ${family}`,
      mono: (s: number) => `500 ${s}px ${monoStack()}`,
    };
    const [front, ...others] = all;
    if (!front) return {};
    try {
      return {
        print: {
          size,
          fine,
          front: frontPage(front, size, fonts),
          others: [
            ...backPages(others, size, fonts, BACK_PAPERS),
            dialPage(size, fonts.strong, DIAL_PAPER[mode], "#EDECE8"),
          ],
        },
      };
    } catch (error) {
      return { refused: reasonOf(error) };
    }
  }, [ready, logos, list, family, fontWeight, size, fine, mode]);
  const look = useMemo(
    () => lookOf(mode, accent, size, background),
    [mode, accent, size, background],
  );
  const views = useMemo(
    () => viewsFor(size, aspect, scale),
    [size, aspect, scale],
  );
  const note = unset === undefined ? (refused ?? problem) : reasonOf(unset);

  useEffect(
    () => () => {
      stage.current?.film.dispose();
      stage.current = null;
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
    stage.current = null;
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

  // biome-ignore lint/correctness/useExhaustiveDependencies: `step` calls for the next step of the preparation
  useLayoutEffect(() => {
    if (note) {
      if (!isRendering) release();
      return;
    }
    if (!canvas.current) return;
    // A logo in another ink is on its way. The frame before must not stand in for this one.
    if (!print) return hold();
    let again = 0;
    let blank = false;
    try {
      stage.current ??= new Setup(new Film(canvas.current));
      const own = stage.current;
      const { film } = own;
      if (film.lost) return renew();
      own.want(print, papers[0]);
      // In a render everything at once. In the preview a little in every frame, so that the page never stops.
      if (!own.work(isRendering ? undefined : 6)) {
        again = requestAnimationFrame(() => setStep((k) => k + 1));
        return () => cancelAnimationFrame(again);
      }

      const end = timesFor(n).end;
      // The shutter is open for less than half a frame of the video, whatever its frame rate.
      const { now, at, moving } = exposure(t, speed, fps, 0.42, end);
      const still = isRendering || paused;
      const count = clamp(
        Math.round(isRendering ? samples : paused ? 96 : 4),
        1,
        1024,
      );
      film.begin(
        {
          ...look,
          lens: lensAt(print.size, views, now),
          parts: (within) =>
            toasterParts(print.size, at(within), look.paint, {
              front: SECOND_SHEET,
              back: (k) => k - 1,
              dial: n - 1,
            }),
          moving: still && moving,
        },
        w,
        h,
        { samples: count, map: still ? 2048 : 1024, domes: still ? 2 : 3 },
      );
      if (still && !isRendering) {
        // The finished picture grows in small portions, and what is there is shown once it is better than the quick one.
        const more = () => {
          if (film.lost) return renew();
          try {
            if (film.add(6)) {
              film.show();
              film.finish(false);
              held.current.good = 60;
            } else again = requestAnimationFrame(more);
          } catch (error) {
            if (film.lost) return renew();
            setProblem(reasonOf(error));
          }
        };
        again = requestAnimationFrame(more);
      } else {
        film.add(count);
        film.show();
      }
      if (isRendering) {
        film.finish(true);
        blank = film.lost;
        // Without this the frame would go out empty: the browser shows nothing of what a new canvas draws in it.
        if (blank) throw new Error(EMPTY);
      }
      if (film.lost) return renew();
      held.current.good++;
      if (isRendering)
        return film.settle(release, (error) =>
          cancelRender(new Error(`${NAME}: ${reasonOf(error)}`)),
        );
      release();
    } catch (error) {
      // A canvas the graphics card has let go of never draws again. A new one does.
      const gone = stage.current
        ? stage.current.film.lost
        : canvas.current.getContext("webgl2")?.isContextLost();
      if (gone && !blank) return renew();
      const why = reasonOf(error);
      const text = stage.current
        ? why
        : `this picture needs WebGL 2 and a graphics card. Render with --gl=angle (on Linux --gl=angle-egl), or put Config.setChromiumOpenGlRenderer("angle") in remotion.config.ts. ${why}`;
      // Before anything else: an error boundary around the scene would keep a thrown error to itself.
      if (isRendering) return cancelRender(new Error(`${NAME}: ${text}`));
      setProblem(text);
      release();
    }
    return () => cancelAnimationFrame(again);
  }, [
    print,
    papers,
    look,
    views,
    t,
    n,
    speed,
    w,
    h,
    fps,
    samples,
    paused,
    isRendering,
    note,
    step,
    renew,
    hold,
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

/** Messages pop out of a toaster one after the other. The one that matters jumps highest and stays. */
export const ToastNotification = ({
  notifications,
  highlight,
  accent = SCENE_ACCENT,
  theme = "light",
  background,
  fontFamily = SCENE_FONT,
  fontWeight = 600,
  scale = 1,
  speed = 1,
  delay = 0,
  samples = 160,
}: ToastNotificationProps) => {
  // Exporting only the sound skips the picture, and nothing would end the wait for it.
  if (!Internals.useVideoEnabled()) return null;
  const list: readonly ToastMessage[] =
    notifications ?? toastNotificationSample.notifications;
  const front = highlight ?? Math.max(0, list.length - 1);
  const trouble = troubleWith({
    notifications: list,
    highlight: front,
    scale,
    speed,
  });
  if (trouble) return <Notice theme={theme}>{trouble}</Notice>;
  return (
    <Toaster
      // Another number of messages is another toaster.
      key={list.length}
      messages={inOrder(list, front)}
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
