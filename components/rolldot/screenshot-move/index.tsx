"use client";

import {
  type CSSProperties,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  AbsoluteFill,
  Img,
  useDelayRender,
  useRemotionEnvironment,
} from "remotion";
import {
  SCENE_FPS,
  useSceneConfig,
  useSceneFrame,
} from "@/lib/rolldot/frame-rate";
import { SCENE_FONT, useSceneFont } from "@/lib/rolldot/scene-font";
import {
  SCENE_ACCENT,
  SCENE_RADIUS,
  type SceneStyle,
  type SceneTheme,
  sceneStyle,
} from "@/lib/rolldot/scene-style";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { CameraMove, type Shot } from "../camera-move";
import {
  CALM_START,
  type ScreenshotMoveElementId,
  type Spot,
  screenshotMoveFrames,
  screenshotMoveTimeline,
  spotsOf,
} from "./timeline";

export type { Spot } from "./timeline";

/**
 * One picture of your product in a dark room, filmed by Camera Move. The picture stands there as a window,
 * the camera goes from spot to spot in one move, close enough to read, and comes to rest on the whole screen.
 */
export interface ScreenshotMoveProps {
  /** The picture: a PNG, JPG or WebP in your public folder, `staticFile("screenshot.png")`. Without it the window shows where the picture goes. */
  src?: string;
  /** Where the camera goes, in order: `{ x, y }` in parts of the picture, 0 to 1 from the top left. Left out, it visits three sample spots. An empty list is one calm move from a detail to the whole picture. */
  spots?: readonly Spot[];
  /** A slim bar with three grey dots above the picture. Turn it off if the picture shows its own window. */
  bar?: boolean;
  /** A short text in the middle of the bar. */
  title?: string;
  /** A quiet ring in the accent colour around a spot while the camera rests on it. */
  ring?: boolean;
  /** The one colour the scene adds: the ring. */
  accent?: string;
  /** The room and the frame: a dark window in a dark room, or a white one in a grey room. Take the one your picture is. */
  theme?: SceneTheme;
  /** Frames (at 30 fps) before the camera leaves the first spot. The picture is there from the beginning. */
  delay?: number;
  /** 2 is twice as fast. */
  speed?: number;
  /** Pictures averaged into every rendered frame. More is smoother and slower. */
  samples?: number;
  /** Moves, trims or stretches single parts: "spot:0", "spot:1" and so on, "whole". */
  timing?: Timing<ScreenshotMoveElementId>;
}

/** Seconds the scene takes, for the length of your composition. */
export const screenshotMoveSeconds = ({
  delay = 0,
  speed = 1,
  ...content
}: Pick<ScreenshotMoveProps, "spots" | "delay" | "speed"> = {}) =>
  (delay + screenshotMoveFrames(content) / speed) / SCENE_FPS;

/* ------------------------------------------------------------------ numbers */

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** The picture always covers this many pixels of the window, whatever its shape. */
const AREA = 1600 * 1000;
/** The shape of a picture whose size is not known, and of the placeholder. */
const UNKNOWN = [1600, 1000] as const;
/** Width by height the window follows. Beyond that the picture is fitted inside. */
const SHAPE = { narrow: 0.42, wide: 2.6 };
const BAR = 50;
/** The closest a spot is filmed by default: half the width of the picture across the video. */
const ZOOM = 2;
/** How far a pixel of the picture may be enlarged before it reads as soft. */
const SOFT = 1.35;
/** Frames the ring takes to come and to go. */
const RING = 8;
/** The first and the last spot: how far the camera stands to the side and below, and how it is rolled, in degrees. */
const FIRST = { turn: 20, tilt: 38, roll: -4 };
const LAST = { turn: 9, tilt: 25, roll: -1.6 };

/* ------------------------------------------------------------------ picture */

type Found = { src: string; size: readonly [number, number] | null };

/** The size of the picture. No frame leaves before it is known. */
const usePicture = (src: string | undefined) => {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const { isRendering } = useRemotionEnvironment();
  const [found, setFound] = useState<Found | null>(null);
  const waiting = useRef<number | null>(null);
  const release = useCallback(() => {
    if (waiting.current !== null) continueRender(waiting.current);
    waiting.current = null;
  }, [continueRender]);
  useLayoutEffect(() => {
    if (!src) return;
    let live = true;
    waiting.current ??= delayRender(`Screenshot Move is reading ${src}`);
    const probe = new Image();
    probe.onload = () => {
      if (live)
        setFound({
          src,
          size:
            probe.naturalWidth > 0 && probe.naturalHeight > 0
              ? [probe.naturalWidth, probe.naturalHeight]
              : UNKNOWN,
        });
    };
    probe.onerror = () => {
      if (!live) return;
      if (isRendering)
        return cancelRender(
          new Error(
            `Screenshot Move: the picture ${src} could not be loaded. Put the file in your public folder and pass src={staticFile("screenshot.png")}.`,
          ),
        );
      setFound({ src, size: null });
    };
    probe.src = src;
    return () => {
      live = false;
      release();
    };
  }, [src, isRendering, delayRender, release, cancelRender]);
  // The render goes on once the scene with the picture is in place. Any earlier, and it takes an empty frame.
  useLayoutEffect(() => {
    if (found?.src === src) release();
  }, [found, src, release]);
  return src && found?.src === src ? found : null;
};

/** Shown without a picture: a quiet window that says where the picture goes and where the camera will look. */
const Placeholder = ({
  style,
  accent,
  spots,
  missing,
}: {
  style: SceneStyle;
  accent: string;
  spots: readonly Spot[];
  missing: boolean;
}) => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      background: style.surface.base,
      backgroundImage: `linear-gradient(${style.line.fine} 1px, transparent 1px), linear-gradient(90deg, ${style.line.fine} 1px, transparent 1px)`,
      backgroundSize: "100px 100px",
    }}
  >
    <div
      style={{
        position: "absolute",
        left: "50%",
        top: "29%",
        transform: "translate(-50%, -50%)",
        padding: "34px 54px 38px",
        borderRadius: SCENE_RADIUS.window,
        background: style.surface.raised,
        boxShadow: `inset 0 0 0 1px ${style.line.strong}`,
        textAlign: "center",
        whiteSpace: "nowrap",
      }}
    >
      <div
        style={{
          fontSize: 46,
          fontWeight: 600,
          letterSpacing: "-0.02em",
          color: style.text.main,
        }}
      >
        {missing ? "The picture was not found" : "Your screenshot goes here"}
      </div>
      <div style={{ marginTop: 12, fontSize: 25, color: style.text.quiet }}>
        Pass a PNG, JPG or WebP from your public folder as src
      </div>
    </div>
    {spots.map((spot, i) => (
      <div
        key={i}
        style={{
          position: "absolute",
          left: `${clamp(spot.x) * 100}%`,
          top: `${clamp(spot.y) * 100}%`,
          width: 64,
          height: 64,
          margin: -32,
          boxSizing: "border-box",
          borderRadius: SCENE_RADIUS.pill,
          border: `3px solid ${accent}`,
          background: style.surface.base,
          color: style.text.main,
          fontSize: 28,
          fontWeight: 600,
          lineHeight: "58px",
          textAlign: "center",
        }}
      >
        {i + 1}
      </div>
    ))}
  </div>
);

/* ---------------------------------------------------------------- component */

type Mark = { x: number; y: number; size: number; from: number; to: number };

const Window = ({
  src,
  fit,
  style,
  accent,
  width,
  height,
  top,
  title,
  marks,
  delay,
  speed,
  placeholder,
}: {
  src: string | null;
  fit: CSSProperties["objectFit"];
  style: SceneStyle;
  accent: string;
  width: number;
  height: number;
  /** Height of the bar above the picture, 0 without one. */
  top: number;
  title: string;
  marks: readonly Mark[];
  delay: number;
  speed: number;
  placeholder: { spots: readonly Spot[]; missing: boolean };
}) => {
  const t = Math.max(0, useSceneFrame() - delay) * speed;
  return (
    <div
      style={{
        position: "relative",
        width,
        height,
        overflow: "hidden",
        background: style.surface.base,
        fontFamily: `"${SCENE_FONT}", system-ui, sans-serif`,
        // Stated here, or the base styles of a project with Tailwind would change it.
        lineHeight: "normal",
      }}
    >
      {top > 0 ? (
        <div
          style={{
            position: "relative",
            height: top,
            boxSizing: "border-box",
            display: "flex",
            alignItems: "center",
            padding: "0 24px",
            background: style.surface.raised,
            borderBottom: `1px solid ${style.line.fine}`,
          }}
        >
          <div style={{ display: "flex", gap: 9 }}>
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: SCENE_RADIUS.pill,
                  background: style.line.strong,
                }}
              />
            ))}
          </div>
          {title ? (
            <div
              style={{
                position: "absolute",
                left: 120,
                right: 120,
                textAlign: "center",
                fontSize: 19,
                fontWeight: 500,
                color: style.text.quiet,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {title}
            </div>
          ) : null}
        </div>
      ) : null}
      <div style={{ position: "relative", width, height: height - top }}>
        {src ? (
          <Img
            src={src}
            alt=""
            style={{
              display: "block",
              width: "100%",
              height: "100%",
              objectFit: fit,
            }}
          />
        ) : (
          <Placeholder style={style} accent={accent} {...placeholder} />
        )}
      </div>
      {marks.map((mark, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: mark.x - mark.size / 2,
            top: mark.y - mark.size / 2,
            width: mark.size,
            height: mark.size,
            boxSizing: "border-box",
            borderRadius: SCENE_RADIUS.pill,
            border: `${Math.max(2, mark.size * 0.035).toFixed(2)}px solid ${accent}`,
            opacity:
              clamp((t - mark.from) / RING) * clamp((mark.to - t) / RING),
          }}
        />
      ))}
      {/* The fine line around the window. */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: SCENE_RADIUS.window,
          boxShadow: `inset 0 0 0 1px ${style.line.strong}`,
        }}
      />
    </div>
  );
};

export function ScreenshotMove(props: ScreenshotMoveProps) {
  const {
    src,
    bar = true,
    title = "",
    ring = false,
    accent = SCENE_ACCENT,
    theme = "dark",
    delay = 0,
    speed = 1,
    samples,
    timing,
  } = props;
  const {
    width: videoWidth,
    height: videoHeight,
    durationInFrames,
  } = useSceneConfig();
  const { isRendering } = useRemotionEnvironment();
  const style = sceneStyle(theme);
  const picture = usePicture(src || undefined);
  const shown = Boolean(src) && picture?.size != null;
  // The typeface is only fetched when the window shows letters.
  useSceneFont(title || !shown ? SCENE_FONT : "none");
  const tl = useTimeline(
    screenshotMoveTimeline,
    props,
    durationInFrames * speed,
    timing,
  );

  // The room alone until the size of the picture is known. A render waits for it.
  if (src && !picture)
    return <AbsoluteFill style={{ background: style.room }} />;

  const [naturalWidth, naturalHeight] = picture?.size ?? UNKNOWN;
  const shape = naturalWidth / naturalHeight;
  const ratio = clamp(shape, SHAPE.narrow, SHAPE.wide);
  const width = Math.round(Math.sqrt(AREA * ratio));
  const pictureHeight = Math.round(width / ratio);
  const top = bar ? BAR : 0;
  const height = pictureHeight + top;
  // A very long or very wide picture is fitted into the window. Any other fills it.
  const fitted = ratio !== shape;
  const fitWidth = fitted ? Math.min(width, pictureHeight * shape) : width;
  const fitHeight = fitted ? fitWidth / shape : pictureHeight;
  const place = (spot: Spot): [number, number] => [
    (width - fitWidth) / 2 + clamp(spot.x) * fitWidth,
    top + (pictureHeight - fitHeight) / 2 + clamp(spot.y) * fitHeight,
  ];

  const aspect = videoWidth / videoHeight;
  const whole = Math.max(width * 1.16, height * 1.22 * aspect);
  // Pixels of the window across the video at which one pixel of the picture is enlarged by SOFT.
  const sharpest = shown ? ((fitWidth / naturalWidth) * videoWidth) / SOFT : 0;
  const wideOf = (spot: Spot) =>
    typeof spot.zoom === "number" && spot.zoom > 0
      ? fitWidth / clamp(spot.zoom, 0.25, 12)
      : Math.min(whole / 1.3, Math.max(fitWidth / ZOOM, sharpest));

  const spots = spotsOf(props);
  const when = (frame: number) => (delay + frame / speed) / SCENE_FPS;
  const settle = tl.get("whole");
  const shots: Shot[] = [];
  const marks: Mark[] = [];
  spots.forEach((spot, i) => {
    const e = tl.get(`spot:${i}`);
    const k = spots.length > 1 ? i / (spots.length - 1) : 0;
    const arrive = e.start + e.beat("travel");
    const last = shots[shots.length - 1];
    // Every shot needs a time of its own, also when a timing override squeezes the run.
    const at = last ? Math.max(when(arrive), last.at + 0.2) : 0;
    const on = place(spot);
    const wide = wideOf(spot);
    shots.push({
      at,
      hold: Math.max(0, when(e.end) - at),
      on,
      wide,
      turn: mix(FIRST.turn, LAST.turn, k),
      tilt: mix(FIRST.tilt, LAST.tilt, k),
      roll: mix(FIRST.roll, LAST.roll, k),
    });
    if (ring)
      marks.push({
        x: on[0],
        y: on[1],
        size: wide * 0.09,
        from: i === 0 ? -RING : arrive - RING,
        to: e.end,
      });
  });
  if (spots.length === 0)
    shots.push({
      at: 0,
      hold: when(settle.start),
      on: place(CALM_START),
      wide: wideOf(CALM_START),
      ...FIRST,
    });
  const before = shots[shots.length - 1];
  shots.push({
    at: Math.max(when(settle.end), before.at + 0.6),
    on: [width / 2, height / 2],
    wide: whole,
    turn: 5,
    tilt: 14,
    roll: -0.6,
    sharp: 0.9,
    blur: 0.6,
    light: 1.12,
  });

  return (
    <CameraMove
      size={[width, height]}
      radius={SCENE_RADIUS.window}
      room={style.room}
      lightsOn={0.3}
      samples={isRendering ? samples : undefined}
      shots={shots}
    >
      <Window
        src={shown && src ? src : null}
        fit={fitted ? "contain" : "fill"}
        style={style}
        accent={accent}
        width={width}
        height={height}
        top={top}
        title={title}
        marks={marks}
        delay={delay}
        speed={speed}
        placeholder={{
          spots,
          missing: Boolean(src) && picture?.size === null,
        }}
      />
    </CameraMove>
  );
}
