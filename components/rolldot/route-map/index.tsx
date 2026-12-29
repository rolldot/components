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
  useBufferState,
  useDelayRender,
  useRemotionEnvironment,
} from "remotion";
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
  useSceneMono,
} from "@/lib/rolldot/scene-style";
import { type Plan, planOf, poseAt, stringsAt, viewAt } from "./film";
import { type Lettering, letter } from "./ink";
import { checkStops, depthsOf, layOut, notesOf, platesOf } from "./layout";
import { type P2, type Steps, sheet } from "./map";
import { createRelief, LOST, type Look, type Shot } from "./relief";
import { routeMapSample } from "./sample";
import { clamp, mix, type P3 } from "./view";

export { routeMapSample, routeMapSeconds } from "./sample";

export type RouteStop = {
  /** The name on the plate. */
  name: string;
  /** Longitude in degrees, east positive. */
  lon: number;
  /** Latitude in degrees, north positive. */
  lat: number;
  /** The small line on the plate, for example "Day 2" or "14 ms". Without it the plate shows the distance so far, "" leaves it out. */
  note?: string;
};

/**
 * A map as a milled block: the land is its pale top, the sea steps down along the coast. Steel pins stand at
 * your stops, and a cord runs from pin to pin while the camera follows its end and rises to the whole route.
 */
export interface RouteMapProps {
  /** Two to eight places in the order of the route, each with `name`, `lon`, `lat` and, if you like, a `note`. The crop of the map follows from them. Best from about 250 km on. */
  stops?: readonly RouteStop[];
  /** Color of the cord. */
  accent?: string;
  /** A dark sea in a dark room, or a light block in a gray room. */
  theme?: SceneTheme;
  /** Unit of the distances on the plates, or "none" to leave them out. They count the shortest way over the earth, while the cord is a straight line on the map. */
  unit?: "km" | "mi" | "none";
  /** 2 is twice as fast. */
  speed?: number;
  /** Frames at 30 fps before the cord starts. */
  delay?: number;
  /** Typeface of the names. Load any other than Instrument Sans yourself. */
  fontFamily?: string;
  /** Weight of the names. Has to be one of the weights you load. */
  fontWeight?: number;
  /** Pictures averaged into every rendered frame, 48 by default. More is smoother and slower. */
  samples?: number;
}

/* --------------------------------------------------------------------- look */

/** A CSS color as light, from 0 to 1 per channel. */
const lightOf = (color: string): P3 => {
  const c = sheet(1, 1);
  c.fillStyle = SCENE_ACCENT;
  c.fillStyle = color;
  c.fillRect(0, 0, 1, 1);
  const [r, g, b] = [...c.getImageData(0, 0, 1, 1).data].map((v) => {
    const k = v / 255;
    return k <= 0.04045 ? k / 12.92 : ((k + 0.055) / 1.055) ** 2.4;
  });
  return [r, g, b];
};

const lookOf = (theme: SceneTheme, accent: string, sea: number): Look => {
  const a = lightOf(accent);
  // A route over the ocean shows little land. Its water is milled brighter, so that the block stays an object.
  const open = clamp((sea - 0.6) / 0.35);
  return theme === "light"
    ? {
        land: 0.8,
        sea: mix(0.31, 0.38, open),
        plate: 0.9,
        ink: 0.012,
        steel: 0.62,
        room: 0.17,
        back: 0.44,
        lamp: 375,
        cone: [Math.cos(0.95), Math.cos(0.1)],
        accent: a,
      }
    : {
        land: 0.7,
        sea: mix(0.024, 0.062, open),
        plate: 0.84,
        ink: 0.012,
        steel: 0.8,
        room: 0.013,
        back: 0.0035,
        lamp: mix(520, 590, open),
        cone: [Math.cos(0.45), Math.cos(0.12)],
        accent: a,
      };
};

/* --------------------------------------------------------------------- scene */

type Scene = { key: string; plan: Plan; lettering: Lettering; depths: P2 };

/** The last maps stay in memory: a scene that comes back after a cut does not measure its coast again. */
const recent = new Map<string, Scene>();
const remember = (scene: Scene) => {
  recent.delete(scene.key);
  recent.set(scene.key, scene);
  for (const old of recent.keys()) {
    if (recent.size <= 3) break;
    recent.delete(old);
  }
};

const pause = (ms = 0) => new Promise((next) => setTimeout(next, ms));
/** Works for this many milliseconds, then lets the page breathe. */
const BREATH = 8;
const inBreaths = async <T,>(steps: Steps<T>, live: () => boolean) => {
  let since = performance.now();
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
    if (performance.now() - since < BREATH) continue;
    await pause();
    if (!live()) return null;
    since = performance.now();
  }
};
const atOnce = <T,>(steps: Steps<T>) => {
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
};

const GENERIC = /^(system-ui|(ui-)?(sans-serif|serif|monospace))$/;
const familyOf = (name: string) =>
  /[,"']/.test(name) || GENERIC.test(name) ? name : JSON.stringify(name);

/** Whether the browser sets text in this typeface by now, loaded or installed. */
const has = (family: string, weight: number) => {
  const c = document.createElement("canvas").getContext("2d");
  if (!c) return true;
  const first = family.split(",")[0];
  const [a, b] = ["monospace", "serif"].map((rest) => {
    c.font = `${weight} 100px ${first}, ${rest}`;
    return c.measureText("iiiiiWWW0").width;
  });
  return a === b;
};

const DETAIL = { render: 3072, play: 2048 } as const;

export const RouteMap = ({
  stops = routeMapSample,
  accent = SCENE_ACCENT,
  theme = "dark",
  unit = "km",
  speed = 1,
  delay = 0,
  fontFamily = SCENE_FONT,
  fontWeight = 600,
  samples,
}: RouteMapProps) => {
  checkStops(stops);
  const { width, height } = useSceneConfig();
  const fps = useCompositionFrames()(SCENE_FPS);
  const { isRendering } = useRemotionEnvironment();
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  useSceneFont(fontFamily === SCENE_FONT ? SCENE_FONT : "none");
  useSceneMono();
  const t = ((useSceneFrame() - delay) / SCENE_FPS) * speed;

  const canvas = useRef<HTMLCanvasElement>(null);
  const relief = useRef<ReturnType<typeof createRelief> | null>(null);
  const baked = useRef("");
  const drawn = useRef(false);
  /** The moment that is on the canvas. */
  const shown = useRef("");
  const waiting = useRef<number | null>(null);
  const { delayPlayback } = useBufferState();
  const held = useRef<{ unblock: () => void } | null>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const [broken, setBroken] = useState<Error | null>(null);
  if (broken) throw broken;

  const family = familyOf(fontFamily);
  const mono = monoStack(SCENE_MONO);
  const raster = isRendering ? DETAIL.render : DETAIL.play;
  const key = JSON.stringify([
    stops,
    unit,
    family,
    fontWeight,
    width / height,
    raster,
  ]);

  const release = useCallback(() => {
    if (waiting.current !== null) continueRender(waiting.current);
    waiting.current = null;
    held.current?.unblock();
    held.current = null;
  }, [continueRender]);

  // The typefaces first, then the map. No frame of a render leaves before both are there. A player shows the
  // empty room and starts the film with the first picture; later it plays on while a changed map is made.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for everything the map is made of
  useLayoutEffect(() => {
    let live = true;
    waiting.current ??= delayRender("Route Map is milling its map", {
      timeoutInMilliseconds: 120_000,
    });
    if (!isRendering && !drawn.current) held.current ??= delayPlayback();
    const work = async () => {
      const start = Date.now();
      const faces = [
        [family, fontWeight],
        [mono, 500],
      ] as const;
      for (;;) {
        await Promise.all(
          faces.map(([f, w]) =>
            Promise.race([
              document.fonts
                .load(`${w} 40px ${f}`, stops.map((s) => s.name).join(""))
                .catch(() => []),
              pause(1000),
            ]),
          ),
        );
        if (!live) return;
        if (faces.every(([f, w]) => has(f, w))) break;
        const late = Date.now() - start;
        if (isRendering && late > 20_000)
          throw new Error(
            `Route Map: the typeface ${family} did not arrive. Load it before you use it and check how its name is written.`,
          );
        if (!isRendering && late > 2500) break;
        await pause(40);
      }
      const make = function* (): Steps<Scene> {
        const notes = notesOf(stops, unit);
        const lettering = yield* letter(
          platesOf(stops).map((s, i) => ({ name: s.name, note: notes[i] })),
          family,
          fontWeight,
          mono,
        );
        const layout = yield* layOut(
          stops,
          width / height,
          lettering.sizes,
          raster,
        );
        yield;
        return {
          key,
          plan: planOf(layout),
          lettering,
          depths: depthsOf(layout),
        };
      };
      const made =
        recent.get(key) ??
        (isRendering ? atOnce(make()) : await inBreaths(make(), () => live));
      if (!made) return;
      remember(made);
      while (!isRendering && live && relief.current?.ready() === false)
        await pause(10);
      if (live) setScene(made);
    };
    work().catch((error: Error) => {
      if (!live) return;
      if (isRendering) cancelRender(error);
      else setBroken(error);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line -- `key` stands for everything the map is made of
  }, [key, isRendering, delayRender, cancelRender, delayPlayback]);
  useLayoutEffect(
    () => () => {
      release();
      relief.current?.dispose();
      relief.current = null;
      baked.current = "";
      shown.current = "";
    },
    [release],
  );

  const ready = scene?.key === key || !isRendering ? scene : null;
  const look = useMemo(
    () => (ready ? lookOf(theme, accent, ready.plan.layout.sea) : null),
    [ready, theme, accent],
  );
  /** The picture of this moment: `many` shots averaged, in a size that is `finer` than the one that plays. */
  const pictureOf = (many: number, finer: number) => {
    if (!relief.current || !ready || !look) return null;
    const { plan, lettering, depths } = ready;
    const shotAt = (time: number): Shot => ({
      view: viewAt(plan, time, depths),
      strings: stringsAt(plan, time),
      poses: plan.layout.plates.map((_, i) => poseAt(plan, i, time)),
    });
    // The picture follows --scale. A player gets a smaller one and plays faster.
    const sharp = isRendering
      ? window.devicePixelRatio
      : Math.min(1, Math.sqrt((1280 * 720) / (width * height)) * finer);
    const size: P2 = [Math.round(width * sharp), Math.round(height * sharp)];
    if (many <= 8)
      return relief.current.paint(
        [shotAt(t)],
        look,
        lettering.ink,
        many || 4,
        size,
      );
    // The shutter is open for half a frame.
    const open = isRendering ? (0.5 / fps) * speed : 0;
    const shots = Array.from({ length: many }, (_, i) =>
      shotAt(t + ((i + 0.5) / many) * open),
    );
    return relief.current.paint(shots, look, lettering.ink, 1, size);
  };
  const count = (usual: number) => Math.round(clamp(samples ?? usual, 0, 512));
  const moment = JSON.stringify([
    t,
    ready?.key,
    theme,
    accent,
    samples,
    width,
    height,
  ]);

  /* A player that loses the graphics card, after a night asleep for example, waits and draws again when it is back. */
  const [, setBack] = useState(0);
  useEffect(() => {
    const el = canvas.current;
    if (!el || isRendering) return;
    const wait = (event: Event) => event.preventDefault();
    const again = () => {
      relief.current = null;
      shown.current = "";
      setBack((n) => n + 1);
    };
    el.addEventListener("webglcontextlost", wait);
    el.addEventListener("webglcontextrestored", again);
    return () => {
      el.removeEventListener("webglcontextlost", wait);
      el.removeEventListener("webglcontextrestored", again);
    };
  }, [isRendering]);

  // Draws the frame after it has been laid out and before the browser paints it. Only then the render goes on.
  // eslint-disable-next-line -- it runs after every frame and stops where nothing changed
  useLayoutEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const lost = () => relief.current?.lost() ?? false;
    if (!isRendering && lost()) return;
    try {
      if (!relief.current) {
        relief.current = createRelief(el);
        baked.current = "";
        shown.current = "";
      }
      if (!ready || !look) return;
      if (!isRendering && shown.current === moment) return;
      const light = `${ready.key} ${theme}`;
      if (baked.current !== light) {
        relief.current.bake(ready.plan.layout, look, isRendering);
        baked.current = light;
      }
      const picture = pictureOf(count(isRendering ? 48 : 0), 1);
      if (picture) atOnce(picture);
      if (isRendering) relief.current.finish();
      drawn.current = true;
      shown.current = moment;
      release();
    } catch (error) {
      if (isRendering)
        cancelRender(lost() ? new Error(LOST) : (error as Error));
      else if (!lost()) setBroken(error as Error);
    }
  });

  // A paused player has time: it draws the picture again the way the render will, a few shots per screen refresh.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `moment` stands for everything in the picture
  useEffect(() => {
    if (isRendering || !scene) return;
    let next = 0;
    const timer = setTimeout(() => {
      const by = relief.current;
      const picture = pictureOf(count(48), 1.5);
      const more = () => {
        // The film may have moved on, and its own picture must not get mixed up with this one.
        if (!by || !picture || by !== relief.current || by.lost()) return;
        if (shown.current !== moment) return;
        for (let i = 0; i < 3; i++) if (picture.next().done) return;
        next = requestAnimationFrame(more);
      };
      more();
    }, 280);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(next);
    };
    // eslint-disable-next-line -- `moment` stands for everything in the picture
  }, [moment, isRendering, scene]);

  return (
    <AbsoluteFill
      style={{ background: theme === "light" ? "#B3B2B0" : "#030303" }}
    >
      <canvas
        ref={canvas}
        style={{ width: "100%", height: "100%", display: "block" }}
      />
    </AbsoluteFill>
  );
};
