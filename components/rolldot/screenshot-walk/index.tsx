"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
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
  DEFAULT_SPOT,
  type ScreenshotWalkElementId,
  type Spot,
  screenshotWalkFrames,
  screenshotWalkTimeline,
  shotsOf,
  type WalkShot,
} from "./timeline";

export type { Spot, WalkShot } from "./timeline";

/**
 * Several pictures of your product on a dark wall, filmed by Camera Move. They float side by side as windows,
 * the camera starts close on the first, walks on to the next and the next, and comes to rest on the last one.
 */
export interface ScreenshotWalkProps {
  /** The pictures in the order the camera visits them, two to five: `{ src: staticFile("dashboard.png"), spot: { x, y } }`. Left out, three windows show where yours go. */
  shots?: readonly WalkShot[];
  /** A slim bar with three grey dots above every picture. Turn it off if the pictures show their own windows. */
  bar?: boolean;
  /** A quiet ring in the accent colour around a spot while the camera rests on it. */
  ring?: boolean;
  /** The one colour the scene adds: the ring. */
  accent?: string;
  /** The wall and the frames: dark windows on a dark wall, or white ones on a light wall. Take the one your pictures are. */
  theme?: SceneTheme;
  /** Frames (at 30 fps) before the camera leaves the first picture. The pictures are there from the beginning. */
  delay?: number;
  /** 2 is twice as fast. */
  speed?: number;
  /** Pictures averaged into every rendered frame. More is smoother and slower. */
  samples?: number;
  /** Moves, trims or stretches single parts: "shot:0", "shot:1" and so on, "whole". */
  timing?: Timing<ScreenshotWalkElementId>;
}

/** Seconds the scene takes, for the length of your composition. */
export const screenshotWalkSeconds = ({
  delay = 0,
  speed = 1,
  ...content
}: Pick<ScreenshotWalkProps, "shots" | "delay" | "speed"> = {}) =>
  (delay + screenshotWalkFrames(content) / speed) / SCENE_FPS;

/* ------------------------------------------------------------------ numbers */

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Every picture stands this high in the row. Its width follows its shape. */
const HEIGHT = 1000;
/** Room between two windows. */
const GAP = 580;
/** Width by height of a picture whose size is not known. */
const UNKNOWN = 1.6;
/** The shapes of the windows shown without pictures: the second one is tall. The last one never is, so the film ends on a wide window that fills a wide video. */
const SAMPLE_SHAPES = [1.6, 0.56];
/** Width by height a window follows. Beyond that the picture is fitted inside. */
const SHAPE = { narrow: 0.42, wide: 2.6 };
const BAR = 50;
/** The closest a picture is filmed by default: half its width across the video. */
const ZOOM = 2;
/**
 * No default close-up shows less of the wall than this share of the preview's width, in pixels of the wall.
 * Camera Move draws a floating window at the size of the closest shot on every frame, in a preview at most 1280 pixels large.
 * Closer than this it is more than a live preview draws 60 times a second: 1067 pixels in a 16:9 video, 600 in a 9:16 one.
 */
const DRAWN = { share: 5 / 6, preview: 1280 };
/** How far a pixel of a picture may be enlarged before it reads as soft. */
const SOFT = 1.35;
/** Pixels a window floats above the wall, so it throws a shadow and reads as a window. */
const LIFT = 36;
/** Frames a window takes to come off the wall and to go back. Only the window the camera is with floats: half way to the next one they change places, so the preview keeps its 60 pictures a second. */
const RISE = 10;
/** The wall around the row, for a view 2080 pixels wide: so large that no edge ever comes into the picture. */
const WALL = { view: 2080, left: 2200, right: 2090, top: 2330, bottom: 900 };
/** The last shot: room around the last picture, and how far the camera aims to the right of its middle. */
const END = { margin: 1.16, aim: 0.035 };
/** Frames the ring takes to come and to go. */
const RING = 8;
/** The first and the last picture: how far the camera stands to the side and below, and how it is rolled, in degrees. */
const FIRST = { turn: 20, tilt: 38, roll: -4 };
const LAST = { turn: 9, tilt: 25, roll: -1.6 };

/* ----------------------------------------------------------------- pictures */

/** Width and height of a picture, `null` if it could not be loaded, `undefined` without a `src`. */
type Size = readonly [number, number] | null | undefined;
type Found = { key: string; sizes: readonly Size[] };

/** The sizes of all pictures. No frame leaves before they are known. */
const usePictures = (sources: readonly (string | undefined)[]) => {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const { isRendering } = useRemotionEnvironment();
  const key = JSON.stringify(sources.map((src) => src || null));
  const [found, setFound] = useState<Found | null>(null);
  const waiting = useRef<number | null>(null);
  const release = useCallback(() => {
    if (waiting.current !== null) continueRender(waiting.current);
    waiting.current = null;
  }, [continueRender]);
  useLayoutEffect(() => {
    const list = JSON.parse(key) as (string | null)[];
    if (!list.some(Boolean)) return;
    let live = true;
    waiting.current ??= delayRender("Screenshot Walk is reading its pictures");
    const read = (src: string | null) =>
      new Promise<Size>((done) => {
        if (!src) return done(undefined);
        const probe = new Image();
        probe.onload = () =>
          done(
            probe.naturalWidth > 0 && probe.naturalHeight > 0
              ? [probe.naturalWidth, probe.naturalHeight]
              : null,
          );
        probe.onerror = () => done(null);
        probe.src = src;
      });
    Promise.all(list.map(read)).then((sizes) => {
      if (!live) return;
      const lost = sizes.indexOf(null);
      if (lost >= 0 && isRendering)
        return cancelRender(
          new Error(
            `Screenshot Walk: the picture ${list[lost]} could not be loaded. Put the file in your public folder and pass src: staticFile("dashboard.png").`,
          ),
        );
      setFound({ key, sizes });
    });
    return () => {
      live = false;
      release();
    };
  }, [key, isRendering, delayRender, release, cancelRender]);
  // The render goes on once the scene with the pictures is in place. Any earlier, and it takes an empty frame.
  useLayoutEffect(() => {
    if (found?.key === key) release();
  }, [found, key, release]);
  if (!sources.some(Boolean)) return sources.map(() => undefined) as Size[];
  return found?.key === key ? found.sizes : null;
};

/** Shown without a picture: a quiet window that says which picture goes here and where the camera will look. */
const Placeholder = ({
  style,
  accent,
  index,
  spot,
  missing,
}: {
  style: SceneStyle;
  accent: string;
  index: number;
  spot: Spot;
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
        top: "50%",
        transform: "translate(-50%, -50%)",
        padding: "30px 44px 34px",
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
        {missing ? "Picture not found" : `Screenshot ${index + 1}`}
      </div>
      <div style={{ marginTop: 12, fontSize: 25, color: style.text.quiet }}>
        {`shots[${index}].src`}
      </div>
    </div>
    <div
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
      {index + 1}
    </div>
  </div>
);

/* ---------------------------------------------------------------- component */

/** One window of the row, in pixels of the row. */
type Frame = {
  src: string | null;
  missing: boolean;
  title: string;
  spot: Spot;
  left: number;
  width: number;
  /** The picture inside the window: fitted with a margin if its shape is extreme. */
  fitted: boolean;
  /** Left, top, width and height of the picture in its window. */
  fit: readonly [left: number, top: number, width: number, height: number];
  /** Pixels of the file across the picture, 0 for a placeholder. */
  natural: number;
  /** Where the camera pauses, in pixels of the window. */
  on: readonly [x: number, y: number];
};
type Mark = { size: number; from: number; to: number };
/** The frames between which a window floats. */
type Float = { from: number; to: number };

const Wall = ({
  frames,
  marks,
  floats,
  style,
  wall,
  accent,
  size,
  origin,
  height,
  top,
  delay,
  speed,
}: {
  frames: readonly Frame[];
  marks: readonly (Mark | null)[];
  floats: readonly Float[];
  style: SceneStyle;
  wall: string;
  accent: string;
  /** Width and height of the wall. */
  size: readonly [number, number];
  /** Where the row begins on the wall. */
  origin: readonly [number, number];
  /** Height of every window. */
  height: number;
  /** Height of the bar above every picture, 0 without one. */
  top: number;
  delay: number;
  speed: number;
}) => {
  const t = Math.max(0, useSceneFrame() - delay) * speed;
  return (
    <div
      style={{
        position: "relative",
        width: size[0],
        height: size[1],
        overflow: "hidden",
        background: wall,
        fontFamily: `"${SCENE_FONT}", system-ui, sans-serif`,
        // Stated here, or the base styles of a project with Tailwind would change it.
        lineHeight: "normal",
      }}
    >
      {frames.map((frame, i) => {
        const mark = marks[i];
        const float = floats[i];
        const lift =
          LIFT * clamp((t - float.from) / RISE) * clamp((float.to - t) / RISE);
        return (
          <div
            key={i}
            // A window on the wall is part of it. One that floats is a plate of its own, sharp and with a shadow.
            data-lift={lift >= 0.01 ? lift.toFixed(2) : undefined}
            style={{
              position: "absolute",
              left: origin[0] + frame.left,
              top: origin[1],
              width: frame.width,
              height,
              overflow: "hidden",
              borderRadius: SCENE_RADIUS.window,
              background: style.surface.base,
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
                  {[0, 1, 2].map((dot) => (
                    <span
                      key={dot}
                      style={{
                        width: 12,
                        height: 12,
                        borderRadius: SCENE_RADIUS.pill,
                        background: style.line.strong,
                      }}
                    />
                  ))}
                </div>
                {frame.title ? (
                  <div
                    style={{
                      position: "absolute",
                      left: 100,
                      right: 100,
                      textAlign: "center",
                      fontSize: 19,
                      fontWeight: 500,
                      color: style.text.quiet,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {frame.title}
                  </div>
                ) : null}
              </div>
            ) : null}
            <div
              style={{
                position: "relative",
                width: frame.width,
                height: height - top,
              }}
            >
              {frame.src ? (
                <Img
                  src={frame.src}
                  alt=""
                  style={{
                    display: "block",
                    width: "100%",
                    height: "100%",
                    objectFit: frame.fitted ? "contain" : "fill",
                  }}
                />
              ) : (
                <Placeholder
                  style={style}
                  accent={accent}
                  index={i}
                  spot={frame.spot}
                  missing={frame.missing}
                />
              )}
            </div>
            {mark ? (
              <div
                style={{
                  position: "absolute",
                  left: frame.on[0] - mark.size / 2,
                  top: frame.on[1] - mark.size / 2,
                  width: mark.size,
                  height: mark.size,
                  boxSizing: "border-box",
                  borderRadius: SCENE_RADIUS.pill,
                  border: `${Math.max(2, mark.size * 0.035).toFixed(2)}px solid ${accent}`,
                  opacity:
                    clamp((t - mark.from) / RING) * clamp((mark.to - t) / RING),
                }}
              />
            ) : null}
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
      })}
    </div>
  );
};

export function ScreenshotWalk(props: ScreenshotWalkProps) {
  const {
    bar = true,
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
  // The windows stand on an endless wall: the room has its colour, so the wall has no edge to show.
  const wall = theme === "light" ? style.surface.sunken : style.surface.base;
  const shots = shotsOf(props);
  const sizes = usePictures(shots.map((shot) => shot.src));
  // The typeface is only fetched when a window shows letters.
  const letters =
    !sizes ||
    sizes.some((size) => !size) ||
    (bar && shots.some((shot) => shot.title));
  useSceneFont(letters ? SCENE_FONT : "none");
  const tl = useTimeline(
    screenshotWalkTimeline,
    props,
    durationInFrames * speed,
    timing,
  );

  // The wall alone until the sizes of the pictures are known. A render waits for them.
  if (!sizes) return <AbsoluteFill style={{ background: wall }} />;

  const top = bar ? BAR : 0;
  const height = HEIGHT + top;
  const sample = !props.shots || shots.every((shot) => !shot.src);
  const frames: Frame[] = [];
  let width = 0;
  shots.forEach((shot, i) => {
    const size = sizes[i];
    const shape = size
      ? size[0] / size[1]
      : sample && i < shots.length - 1
        ? (SAMPLE_SHAPES[i] ?? UNKNOWN)
        : UNKNOWN;
    const ratio = clamp(shape, SHAPE.narrow, SHAPE.wide);
    const w = Math.round(HEIGHT * ratio);
    // A very long or very wide picture is fitted into the window. Any other fills it.
    const fitted = ratio !== shape;
    const fitWidth = fitted ? Math.min(w, HEIGHT * shape) : w;
    const fitHeight = fitted ? fitWidth / shape : HEIGHT;
    const spot =
      Number.isFinite(shot.spot?.x) && Number.isFinite(shot.spot?.y)
        ? (shot.spot as Spot)
        : DEFAULT_SPOT;
    const left = width + (i > 0 ? GAP : 0);
    const fit = [
      (w - fitWidth) / 2,
      top + (HEIGHT - fitHeight) / 2,
      fitWidth,
      fitHeight,
    ] as const;
    frames.push({
      src: size && shot.src ? shot.src : null,
      missing: size === null,
      title: shot.title ?? "",
      spot,
      left,
      width: w,
      fitted,
      fit,
      natural: size ? size[0] : 0,
      on: [fit[0] + clamp(spot.x) * fit[2], fit[1] + clamp(spot.y) * fit[3]],
    });
    width = left + w;
  });

  const aspect = videoWidth / videoHeight;
  // The last shot frames the last picture like a single one: it fills the video, or its height does.
  const end = frames[frames.length - 1];
  const whole = Math.max(end.width * END.margin, height * 1.22 * aspect);
  const near =
    DRAWN.share *
    videoWidth *
    Math.min(1, DRAWN.preview / Math.max(videoWidth, videoHeight));
  const wideOf = (shot: WalkShot, frame: Frame) => {
    const fitWidth = frame.fit[2];
    if (typeof shot.zoom === "number" && shot.zoom > 0)
      return fitWidth / clamp(shot.zoom, 0.25, 12);
    // Pixels of the window across the video at which one pixel of the picture is enlarged by SOFT.
    const sharpest = frame.natural
      ? ((fitWidth / frame.natural) * videoWidth) / SOFT
      : 0;
    const alone = Math.max(frame.width * END.margin, height * 1.22 * aspect);
    return Math.min(alone / 1.3, Math.max(near, fitWidth / ZOOM, sharpest));
  };

  const wides = shots.map((shot, i) => wideOf(shot, frames[i]));
  // The wall is large enough that no edge ever comes into the picture.
  const big = Math.max(
    1,
    Math.max(whole, ...wides) / WALL.view,
    Math.min(whole, ...wides) / 780,
  );
  const tall = big * Math.max(1, 16 / 9 / aspect);
  const origin = [
    Math.round(WALL.left * big),
    Math.round(WALL.top * tall),
  ] as const;
  const size = [
    Math.round(origin[0] + width + WALL.right * big),
    Math.round(origin[1] + height + WALL.bottom * tall),
  ] as const;

  const when = (frame: number) => (delay + frame / speed) / SCENE_FPS;
  const settle = tl.get("whole");
  const camera: Shot[] = [];
  const marks: (Mark | null)[] = [];
  const floats: Float[] = [];
  // In a wide video a narrow last picture leaves the one before it in view: that one keeps floating to the end.
  const neighbour =
    whole * (0.5 + END.aim) * 1.3 > end.width / 2 + whole * END.aim + GAP;
  shots.forEach((_, i) => {
    const frame = frames[i];
    const e = tl.get(`shot:${i}`);
    const k = shots.length > 1 ? i / (shots.length - 1) : 0;
    const arrive = e.start + e.beat("travel");
    const last = camera[camera.length - 1];
    // Every shot needs a time of its own, also when a timing override squeezes the run.
    const at = last ? Math.max(when(arrive), last.at + 0.2) : 0;
    const wide = wides[i];
    camera.push({
      at,
      hold: Math.max(0, when(e.end) - at),
      on: [origin[0] + frame.left + frame.on[0], origin[1] + frame.on[1]],
      wide,
      turn: mix(FIRST.turn, LAST.turn, k),
      tilt: mix(FIRST.tilt, LAST.tilt, k),
      roll: mix(FIRST.roll, LAST.roll, k),
    });
    marks.push(
      ring
        ? {
            size: wide * 0.09,
            from: i === 0 ? -RING : arrive - RING,
            to: e.end,
          }
        : null,
    );
    // It floats from half way on the walk towards it until half way on the walk to the next one.
    const next = i < shots.length - 1 ? tl.get(`shot:${i + 1}`) : null;
    const stays = !next || (neighbour && i === shots.length - 2);
    floats.push({
      from:
        i === 0
          ? Number.NEGATIVE_INFINITY
          : e.start + e.beat("travel") / 2 - RISE / 2,
      to:
        stays || !next
          ? Number.POSITIVE_INFINITY
          : next.start + next.beat("travel") / 2 + RISE / 2,
    });
  });
  const before = camera[camera.length - 1];
  camera.push({
    at: Math.max(when(settle.end), before.at + 0.6),
    // The camera stands to the right, so it sees more of the left. Aimed a little to the right, the picture sits in the middle and the one before it stays out of view or is cut by the edge.
    on: [
      origin[0] +
        end.left +
        Math.min(end.width, end.width / 2 + whole * END.aim),
      origin[1] + height / 2,
    ],
    wide: whole,
    turn: 5,
    tilt: 14,
    roll: -0.6,
    sharp: 0.9,
    blur: 0.6,
    light: 1.12,
  });

  return (
    <AbsoluteFill style={{ background: wall }}>
      <CameraMove
        size={size}
        radius={0}
        room={wall}
        lightsOn={0.3}
        samples={isRendering ? samples : undefined}
        shots={camera}
      >
        <Wall
          frames={frames}
          marks={marks}
          floats={floats}
          style={style}
          wall={wall}
          accent={accent}
          size={size}
          origin={origin}
          height={height}
          top={top}
          delay={delay}
          speed={speed}
        />
      </CameraMove>
    </AbsoluteFill>
  );
}
