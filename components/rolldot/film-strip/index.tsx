"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AbsoluteFill, useDelayRender, useRemotionEnvironment } from "remotion";
import {
  SCENE_FPS,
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
import { linear } from "./math";
import { planFor, sceneFor } from "./plan";
import { createRenderer, LOST, type Renderer, type Stage } from "./renderer";
import { stripOf } from "./sample";

export { filmStripSample, filmStripSeconds } from "./sample";

export interface FilmStop {
  /** When it was or will be, as you want to read it: "JAN", "Q3 2026", "Day 12". */
  date: string;
  /** What happened, in a few words. Up to three lines, a longer text gets smaller. */
  text: string;
  /** A picture shown as a slide above the text, for example a screenshot in your public folder. */
  image?: string;
}

/**
 * Your timeline as a strip of film on a light table. The strip is pulled on picture by picture and every milestone is
 * exposed with a flash. Today is a color picture that is spliced in, and what comes after it is still blank film.
 */
export interface FilmStripProps {
  /** Your milestones in order, 2 to 8 of them. */
  stops?: readonly FilmStop[];
  /** Which stop is today, counted from 0. Leave it out for a look back in which everything has happened. */
  now?: number;
  /** The small print along the edge of the film. */
  stock?: string;
  /** The color of today. */
  accent?: string;
  /** A dark room, or a light one. */
  theme?: SceneTheme;
  /** The color of the desk the light table stands on. */
  background?: string;
  /** How large the strip is in the closing picture. */
  scale?: number;
  /** 2 is twice as fast. */
  speed?: number;
  /** Frames (at 30 fps) before the table is switched on. */
  delay?: number;
  /** Typeface of the milestones. Load it yourself; Instrument Sans by default, that one comes along. */
  fontFamily?: string;
  /** One of the weights you load. */
  fontWeight?: number;
  /** Pictures averaged into every rendered frame. More is smoother and slower. */
  samples?: number;
}

/** Any CSS color as red, green and blue. */
const rgbOf = (color: string): readonly number[] => {
  const c = document.createElement("canvas");
  c.width = 1;
  c.height = 1;
  const x = c.getContext("2d", { willReadFrequently: true });
  if (!x) return [255, 88, 52];
  x.fillStyle = "#FF5834";
  x.fillStyle = color;
  x.fillRect(0, 0, 1, 1);
  return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3);
};

const GENERIC = /^(system-ui|(ui-)?(sans-serif|serif|monospace))$/;
const familyOf = (name: string) =>
  /[,"']/.test(name) || GENERIC.test(name) ? name : JSON.stringify(name);

/** Whether the browser can draw in this typeface by now, loaded or installed. */
const has = (font: string) => {
  const c = document.createElement("canvas").getContext("2d");
  const first = font.split(",")[0];
  const [a, b] = ["monospace", "serif"].map((rest) => {
    if (c) c.font = `${first}, ${rest}`;
    return c?.measureText("iiiiiiWWW").width;
  });
  return a === b;
};

/** Says when the typefaces can be drawn. No frame leaves a render before that. */
const useTypefaces = (fonts: string, text: string) => {
  const { isRendering } = useRemotionEnvironment();
  const { cancelRender } = useDelayRender();
  const [ready, setReady] = useState("");
  useLayoutEffect(() => {
    let live = true;
    const list = fonts.split("|");
    const wait = async () => {
      const from = Date.now();
      let shown = false;
      while (live) {
        await Promise.race([
          Promise.all(
            list.map((f) => document.fonts.load(f, text).catch(() => [])),
          ),
          new Promise((next) => setTimeout(next, 1000)),
        ]);
        if (!live) return;
        const late = Date.now() - from;
        if (list.every(has)) return setReady(fonts);
        if (isRendering && late > 20_000)
          return cancelRender(
            new Error(
              `Film Strip: the typeface ${fonts.split("|").join(", ")} did not arrive. Load it before you use it and check how its name is written.`,
            ),
          );
        if (!isRendering && late > 1500 && !shown) {
          shown = true;
          setReady(`${fonts} `);
        }
        await new Promise((next) => setTimeout(next, shown ? 500 : 30));
      }
    };
    void wait();
    return () => {
      live = false;
    };
  }, [fonts, text, isRendering, cancelRender]);
  return ready.trimEnd() === fonts ? ready : "";
};

type Pictures = {
  key: string;
  found: (HTMLImageElement | undefined)[];
  missing: string;
};

/** Loads the pictures of the stops. In a render a missing one is an error, in the preview its stop shows only its text. */
const usePictures = (key: string): Pictures | null => {
  const { isRendering } = useRemotionEnvironment();
  const { cancelRender } = useDelayRender();
  const [pictures, setPictures] = useState<Pictures | null>(null);
  useLayoutEffect(() => {
    let live = true;
    const list = JSON.parse(key) as string[];
    let missing = "";
    void Promise.all(
      list.map(async (src) => {
        if (!src) return undefined;
        const image = new Image();
        // Without this a picture from another address could not be put on the graphics card.
        image.crossOrigin = "anonymous";
        image.src = src;
        try {
          await image.decode();
          if (image.naturalWidth > 0) return image;
        } catch {
          // The message below says which picture is missing.
        }
        missing = `Film Strip: the picture ${src.slice(0, 200)} could not be loaded. Put the file in your public folder and pass image: staticFile("picture.png"). A picture from another address needs CORS headers.`;
        return undefined;
      }),
    ).then((found) => {
      if (!live) return;
      if (missing && isRendering) return cancelRender(new Error(missing));
      setPictures({ key, found, missing });
    });
    return () => {
      live = false;
    };
  }, [key, isRendering, cancelRender]);
  return pictures?.key === key ? pictures : null;
};

/** Pixels the preview draws at most. A larger player shows the same picture enlarged. */
const PREVIEW_PIXELS = 1280 * 720;

export const FilmStrip = ({
  stops,
  now,
  stock = "SAFETY FILM",
  accent = SCENE_ACCENT,
  theme = "dark",
  background,
  scale = 1,
  speed = 1,
  delay = 0,
  fontFamily = SCENE_FONT,
  fontWeight = 600,
  samples = 96,
}: FilmStripProps) => {
  const { width, height } = useSceneConfig();
  const frame = useSceneFrame();
  const { isRendering } = useRemotionEnvironment();
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const own = fontFamily || SCENE_FONT;
  useSceneFont(own);
  useSceneMono();
  const sans = `${familyOf(own)}, sans-serif`;
  const mono = monoStack();
  const style = sceneStyle(theme);
  // The preview draws every frame in one quick pass.
  const full = isRendering;

  // Without stops of your own it shows the sample.
  const strip = stripOf({ stops, now });
  const today = strip.now;
  const key = JSON.stringify(
    strip.stops.map((s) => [
      String(s.date ?? ""),
      String(s.text ?? ""),
      s.image ?? "",
    ]),
  );
  const words = useMemo(
    () => JSON.parse(key) as [string, string, string][],
    [key],
  );
  const count = words.length;
  const plan = useMemo(() => planFor(count, today), [count, today]);

  const ready = useTypefaces(
    `${fontWeight} 40px ${sans}|600 40px ${mono}`,
    `${words.map((w) => w[0] + w[1]).join("")}${stock}0123456789A`,
  );
  const pictures = usePictures(JSON.stringify(words.map((w) => w[2])));

  const aspect = width / height;
  const upright = aspect < 0.8;
  const scene = useMemo(
    () => sceneFor(plan, aspect, Math.min(2, Math.max(0.3, scale))),
    [plan, aspect, scale],
  );
  const stage = useMemo<Stage | null>(
    () =>
      ready && pictures
        ? {
            plan,
            look: {
              stops: words.map(([date, text], i) => ({
                date,
                text,
                picture: pictures.found[i],
              })),
              stock,
              sans,
              mono,
              weight: fontWeight,
              accent: rgbOf(accent),
              upright,
            },
            light: theme === "light",
            ground: linear(rgbOf(background ?? style.room)),
            upright,
            half: scene.half,
          }
        : null,
    [
      ready,
      pictures,
      plan,
      words,
      stock,
      sans,
      mono,
      fontWeight,
      accent,
      upright,
      theme,
      background,
      style.room,
      scene,
    ],
  );

  /* the canvas is made by hand: a new one for every mount, and given back to the graphics card afterwards */
  const room = useRef<HTMLDivElement>(null);
  const renderer = useRef<Renderer | null>(null);
  const shown = useRef<Stage | null>(null);
  const [failed, setFailed] = useState("");
  const [lost, setLost] = useState(0);
  const waiting = useRef<number | null>(null);
  const release = useCallback(() => {
    if (waiting.current !== null) continueRender(waiting.current);
    waiting.current = null;
  }, [continueRender]);
  const fail = useCallback(
    (error: unknown) => {
      if (isRendering) return cancelRender(error);
      setFailed(error instanceof Error ? error.message : String(error));
    },
    [isRendering, cancelRender],
  );
  const pixels = full
    ? typeof devicePixelRatio === "number"
      ? devicePixelRatio
      : 1
    : Math.min(1, Math.sqrt(PREVIEW_PIXELS / (width * height)));
  const [wide, high] = [
    Math.max(2, Math.round(width * pixels)),
    Math.max(2, Math.round(height * pixels)),
  ];

  useLayoutEffect(() => {
    void lost;
    const box = room.current;
    if (!box) return;
    waiting.current ??= delayRender("Film Strip is laying out its film");
    const canvas = document.createElement("canvas");
    canvas.width = wide;
    canvas.height = high;
    canvas.style.cssText = "display:block;width:100%;height:100%";
    const gone = (e: Event) => {
      e.preventDefault();
      // The preview starts over. A render stops: the picture it is taking may be empty already.
      if (isRendering) fail(new Error(LOST));
      else setLost((n) => n + 1);
    };
    canvas.addEventListener("webglcontextlost", gone);
    box.appendChild(canvas);
    try {
      renderer.current = createRenderer(canvas, full);
    } catch (error) {
      fail(error);
    }
    return () => {
      canvas.removeEventListener("webglcontextlost", gone);
      renderer.current?.dispose();
      renderer.current = null;
      shown.current = null;
      canvas.remove();
      release();
    };
  }, [wide, high, full, lost, isRendering, delayRender, release, fail]);

  const t = Math.max(0, ((frame - delay) / SCENE_FPS) * speed);
  // The shutter of a film camera at 60 frames a second, open for half of the frame.
  const open = (0.5 / 60) * speed;
  useLayoutEffect(() => {
    const draw = renderer.current;
    if (!draw || !stage) return;
    try {
      if (shown.current !== stage) {
        draw.load(stage);
        shown.current = stage;
      }
      draw.draw(
        (within) => scene.at(Math.max(0, t + within * open)),
        Math.round(samples),
      );
    } catch (error) {
      fail(error);
      return;
    }
    // Only now is there a picture to take.
    release();
  });

  const message = failed || pictures?.missing;
  return (
    <AbsoluteFill style={{ backgroundColor: background ?? style.room }}>
      <div ref={room} style={{ position: "absolute", inset: 0 }} />
      {message && !isRendering ? (
        <div
          style={{
            position: "absolute",
            left: "4%",
            top: "5%",
            maxWidth: "70%",
            padding: "0.7em 1em",
            borderRadius: 8,
            background: style.surface.base,
            color: style.text.main,
            boxShadow: `inset 0 0 0 1px ${style.line.strong}`,
            fontFamily: sans,
            fontSize: Math.min(width, height) * 0.026,
            lineHeight: 1.4,
          }}
        >
          {message}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
