"use client";

import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AbsoluteFill,
  Internals,
  useBufferState,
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
import { graphemes, reasonOf } from "./check";
import { EMPTY, Film } from "./film";
import { clamp, exposure } from "./math";
import { emptyRoom, type Scene, staging } from "./motion";
import {
  type Balloon,
  type BalloonMessage,
  NAME,
  type Pen,
  troubleWith,
} from "./plan";
import { familyOf, pen, useFaces } from "./print";
import { balloonChatSample } from "./sample";
import { lookOf, shotOf } from "./scene";
import { atOnce, inPieces, type Work } from "./work";

export type { BalloonMessage } from "./plan";
export { balloonChatSample, balloonChatSeconds } from "./sample";

export type BalloonChatProps = {
  /** Two to eight messages of up to 160 signs, in the order they are said. The last one is filled in a single breath after a pause. */
  messages?: readonly BalloonMessage[];
  /** Color of the last balloon, or of the ones you mark with `accent`. Its print turns dark or white, whichever reads better. */
  accent?: string;
  /** A dark studio or a pale one. */
  theme?: SceneTheme;
  /** Color of the floor and the wall. The theme picks one by default. */
  background?: string;
  /** Typeface of the messages. Load any other than Instrument Sans yourself. */
  fontFamily?: string;
  /** Weight of the messages. Has to be one of the weights you load. */
  fontWeight?: number;
  /** Size of the balloons in the picture. */
  scale?: number;
  /** How fast the scene runs. 2 is twice as fast. */
  speed?: number;
  /** Frames to wait before the first breath, at 30 frames per second. */
  delay?: number;
  /** Pictures averaged into every rendered frame. More is smoother and slower. */
  samples?: number;
};

const WHO = "Balloon Chat";
const LET_GO =
  "the graphics card keeps letting go of the picture. Close other tabs that draw a lot, or render with --concurrency=1.";

const SPACING = -0.022;
/** Pixels of print per unit of foil. The largest page still has to fit on every graphics card. */
const INK = 210;

/** A conversation that can be filmed, and the typeface it was set in. */
type Made = Scene & { family: string; weight: number };

function* making(
  talk: readonly BalloonMessage[],
  aspect: number,
  family: string,
  weight: number,
): Work<Made> {
  const c = pen();
  const wide: Pen = (text, kind) => {
    c.font =
      kind === "name"
        ? `500 100px ${monoStack()}`
        : `${weight} 100px ${family}`;
    c.letterSpacing = kind === "name" ? "0px" : `${SPACING * 100}px`;
    return c.measureText(text).width / 100;
  };
  return { ...(yield* staging(talk, aspect, wide)), family, weight };
}

/** Prints and loads the balloons of a conversation. */
const load = (film: Film, { plan, family, weight }: Made) => {
  film.load(plan.balloons.map((b) => b.foil));
  const half = [0, 1].map((k) =>
    Math.max(
      ...plan.balloons.map((b) => (k ? b.outline.h / 2 : b.outline.w / 2)),
    ),
  ) as [number, number];
  film.print(
    plan.balloons.map((b) => (c) => {
      // Letters are set at 100 pixels and scaled: browsers round smaller sizes.
      const set = (line: Balloon["lines"][number], size: number) => {
        c.save();
        c.translate(line.x, -line.y);
        c.scale(size / 100, size / 100);
        c.fillText(line.text, 0, 0);
        c.restore();
      };
      c.fontKerning = "normal";
      c.font = `${weight} 100px ${family}`;
      c.letterSpacing = `${SPACING * 100}px`;
      for (const line of b.lines) set(line, b.size);
      c.font = `500 100px ${monoStack()}`;
      c.letterSpacing = "0px";
      if (b.name) set(b.name, NAME);
    }),
    half,
    Math.min(INK, 2048 / Math.max(...half) / 2),
  );
};

/** Lays the picture there is over the one that comes and lets it fade. Only the preview changes its scene. */
const fade = (veil: HTMLCanvasElement, picture: HTMLCanvasElement) => {
  [veil.width, veil.height] = [picture.width, picture.height];
  veil.getContext("2d")?.drawImage(picture, 0, 0);
  veil.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: 280,
    easing: "ease-in-out",
  });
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
  if (isRendering) cancelRender(new Error(`${WHO}: ${children}`));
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
        {WHO}: {children}
      </div>
    </AbsoluteFill>
  );
};

const Balloons = ({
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
}: Required<Omit<BalloonChatProps, "background">> &
  Pick<BalloonChatProps, "background">) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const veil = useRef<HTMLCanvasElement>(null);
  const film = useRef<{
    film: Film;
    made: Made | null;
    drawn: string | null;
  } | null>(null);
  const { width, height } = useSceneConfig();
  // The frame rate of the video, for the shutter. Everything else counts at 30.
  const fps = SCENE_FPS / useSceneFrameCount()(1);
  const t = (useSceneFrame() - delay) / 30;
  const { isRendering } = useRemotionEnvironment();
  const { cancelRender } = useDelayRender();
  const [problem, setProblem] = useState<string | null>(null);
  const [stood, setStood] = useState<unknown[]>([]);
  const [lost, setLost] = useState(0);
  // A laptop that wakes up may lose its picture now and then. Five times without a good stretch in between means it cannot hold it.
  const held = useRef({ canvas: -1, falls: 0, good: 0 });
  const list = JSON.stringify(messages);
  const talk = useMemo(() => JSON.parse(list) as BalloonMessage[], [list]);
  useSceneFont(fontFamily);
  useSceneMono(SCENE_MONO);
  const family = familyOf(fontFamily);
  const signs = (texts: (string | undefined)[]) =>
    [...new Set(texts.flatMap((text) => graphemes(text ?? "")))]
      .join("")
      .trim();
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
        text: signs(talk.map((m) => m.text)) || "a",
      },
      {
        family: monoStack(),
        weight: 500,
        text: signs(talk.map((m) => m.from)) || "a",
      },
    ],
    WHO,
  );

  const aspect = width / height;
  const dpr = isRendering
    ? window.devicePixelRatio
    : Math.min(1, 1280 / Math.max(width, height));
  const [w, h] = [Math.round(width * dpr), Math.round(height * dpr)];
  const { whole, refused } = useMemo((): {
    whole?: Made;
    refused?: string;
  } => {
    if (!isRendering || !ready) return {};
    try {
      return { whole: atOnce(making(talk, aspect, family, fontWeight)) };
    } catch (error) {
      return { refused: reasonOf(error) };
    }
  }, [isRendering, ready, talk, aspect, family, fontWeight]);
  // Filling eight balloons takes over a second. The page around the preview goes on meanwhile.
  const [pieced, setPieced] = useState<Made | null>(null);
  useEffect(() => {
    if (isRendering || !ready) return;
    return inPieces(
      making(talk, aspect, family, fontWeight),
      setPieced,
      (error) => setProblem(reasonOf(error)),
    );
  }, [isRendering, ready, talk, aspect, family, fontWeight]);
  const made = isRendering ? whole : pieced;
  const note = unset === undefined ? (refused ?? problem) : reasonOf(unset);

  // Until then the room is empty and the player waits, so that nobody misses the beginning.
  const { delayPlayback } = useBufferState();
  const early = useContext(Internals.SequenceContext)?.premounting ?? false;
  const holds = !isRendering && !made && !note && !early;
  useLayoutEffect(() => {
    if (holds) return delayPlayback().unblock;
  }, [holds, delayPlayback]);

  // Once the preview stands still there is time for the finished picture. Any other frame is a quick one again at once.
  const paused = !isRendering && made && stood[0] === t && stood[1] === made;
  useEffect(() => {
    if (isRendering || !made) return;
    // Else the film would stop for a finished picture whenever it comes past this moment again.
    setStood((was) => (was.length ? [] : was));
    let look = 0;
    // A film that only stumbled moves on within the next two refreshes.
    const timer = setTimeout(() => {
      look = requestAnimationFrame(() => {
        look = requestAnimationFrame(() => setStood([t, made]));
      });
    }, 250);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(look);
    };
  }, [t, made, isRendering]);
  const look = useMemo(
    () => lookOf(theme, accent, background),
    [theme, accent, background],
  );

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

  useLayoutEffect(() => {
    if (note) {
      if (!isRendering) release();
      return;
    }
    if ((isRendering && !made) || !canvas.current) return;
    let blank = false;
    try {
      film.current ??= {
        film: new Film(canvas.current),
        made: null,
        drawn: null,
      };
      const { film: camera, drawn } = film.current;
      if (camera.lost) return renew();
      const size = `${w} ${h}`;
      if (made && film.current.made !== made) {
        if (veil.current && drawn === size) fade(veil.current, canvas.current);
        load(camera, made);
        film.current.made = made;
      }
      const { plan, timing, keys } = made ?? emptyRoom(aspect);
      // The shutter is open for half a frame of the video, whatever its frame rate.
      const { now, at } = exposure(made ? t : 0, speed, fps, 0.5, timing.end);
      camera.shoot(shotOf(plan, timing, keys, look, now, at, scale), w, h, {
        samples: clamp(isRendering ? samples : paused ? 96 : 4, 1, 1024),
        map: isRendering || paused ? 2048 : 1024,
        domes: 2,
      });
      film.current.drawn = size;
      if (isRendering || paused) camera.finish(isRendering);
      blank = isRendering && camera.lost;
      // Without this the frame would go out empty: the browser shows nothing of what a new canvas draws in it.
      if (blank) throw new Error(EMPTY);
      if (camera.lost) return renew();
      held.current.good = paused ? 60 : held.current.good + 1;
      if (!made) return;
      if (isRendering)
        return camera.settle(release, (error) =>
          cancelRender(new Error(`${WHO}: ${reasonOf(error)}`)),
        );
      release();
    } catch (error) {
      // A canvas the graphics card has let go of never draws again. A new one does.
      const gone = film.current
        ? film.current.film.lost
        : canvas.current.getContext("webgl2")?.isContextLost();
      if (gone && !blank) return renew();
      const why = reasonOf(error);
      const text = film.current
        ? why
        : `this picture needs WebGL 2 and a graphics card. Render with --gl=angle (on Linux --gl=angle-egl), or put Config.setChromiumOpenGlRenderer("angle") in remotion.config.ts. ${why}`;
      // Before anything else: an error boundary around the scene would keep a thrown error to itself.
      if (isRendering) return cancelRender(new Error(`${WHO}: ${text}`));
      setProblem(text);
      release();
    }
  }, [
    made,
    aspect,
    look,
    t,
    speed,
    scale,
    w,
    h,
    fps,
    samples,
    paused,
    isRendering,
    note,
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
      {isRendering ? null : (
        <canvas
          ref={veil}
          style={{
            position: "absolute",
            width: "100%",
            height: "100%",
            opacity: 0,
          }}
        />
      )}
      {note ? <Notice theme={theme}>{note}</Notice> : null}
    </AbsoluteFill>
  );
};

/** A conversation in foil balloons: every message is blown up, rises on its cord and nudges the others. */
export const BalloonChat = ({
  messages = balloonChatSample,
  accent = SCENE_ACCENT,
  theme = "dark",
  background,
  fontFamily = SCENE_FONT,
  fontWeight = 600,
  scale = 1,
  speed = 1,
  delay = 0,
  samples = 192,
}: BalloonChatProps) => {
  // Exporting only the sound skips the picture, and nothing would end the wait for it.
  if (!Internals.useVideoEnabled()) return null;
  const trouble = troubleWith(messages);
  if (trouble) return <Notice theme={theme}>{trouble}</Notice>;
  return (
    <Balloons
      messages={messages}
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
