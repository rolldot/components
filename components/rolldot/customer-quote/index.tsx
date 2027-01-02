"use client";

import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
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
  useCompositionFrames,
  useSceneConfig,
  useSceneFrame,
} from "@/lib/rolldot/frame-rate";
import { letterJoins } from "@/lib/rolldot/letter-joins";
import { SCENE_FONT, useSceneFont } from "@/lib/rolldot/scene-font";
import {
  SCENE_ACCENT,
  type SceneTheme,
  sceneStyle,
} from "@/lib/rolldot/scene-style";
import { CameraMove, type Shot } from "../camera-move";
import {
  type Arranged,
  arrange,
  beatsOf,
  type Cue,
  initialsOf,
  PLATE,
  type PlateBox,
  READ,
  type Ruler,
  sampleQuote,
  TRACKING,
  WHO,
  wordsOf,
} from "./quote";

export { customerQuoteSeconds } from "./quote";

/**
 * One sentence a customer said, with who said it, as a shot of its own.
 * The sentence stands on a wall under a lamp. The camera reads it from close by, line by line, and what it has
 * not reached yet lies soft in front of it. Then it steps back, the key phrase comes loose from the wall as a thin
 * plate in your accent colour, and the name plate rises last.
 */
export interface CustomerQuoteProps {
  /** What the customer said. Up to 160 characters, best below 120. It breaks into lines by itself. */
  quote?: string;
  /** The part of the quote that stands up, exactly as it is written there. Without it, nothing stands up. */
  highlight?: string;
  /** Who said it. Leave it empty and the role leads the plate. */
  name?: string;
  /** Job title on the name plate. Without a name it leads the plate. An empty string leaves it out. */
  role?: string;
  /** Company on the name plate. It leads the plate if name and role are empty. */
  company?: string;
  /** Where the sentence comes from, as the smallest line of the plate: "Customer story, 2026". */
  source?: string;
  /** A picture of the person or the mark of the company, from your public folder: `staticFile("ruth.jpg")`. Without it the plate shows the initials of the name, without a name those of the company. */
  avatar?: string;
  /** The one colour of the plate. The text on it turns dark or light by itself. */
  accent?: string;
  /** A dark or a light wall and plate behind the quote. */
  theme?: SceneTheme;
  /** Typeface. Load it yourself; Instrument Sans by default, that one comes along. */
  fontFamily?: string;
  /** Has to be one of the weights you load. */
  fontWeight?: number;
  /** Frames (at 30 fps) before anything happens. */
  delay?: number;
  /** 2 is twice as fast. */
  speed?: number;
  /** Pictures averaged into every rendered frame. More is smoother and slower. */
  samples?: number;
}

/* ------------------------------------------------------------------ numbers */

const progress = (t: number, a: number, b: number) =>
  Math.min(1, Math.max(0, (t - a) / (b - a)));
const smooth = (k: number) => k * k * (3 - 2 * k);
const out = (k: number) => 1 - (1 - k) ** 3;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Rises a little too far and settles. */
const spring = (x: number) =>
  x <= 0
    ? 0
    : 1 - Math.exp(-7 * x) * (Math.cos(8.2 * x) + 0.85 * Math.sin(8.2 * x));

/** `a` shows `share` of itself, the rest is `b`. */
const blend = (a: string, share: number, b: string) =>
  `color-mix(in srgb, ${a} ${Math.round(share * 1e4) / 100}%, ${b})`;

const at = (left: number, top: number, more: CSSProperties = {}) =>
  ({ position: "absolute", left, top, whiteSpace: "nowrap", ...more }) as const;

/* ------------------------------------------------------------------- colour */

/** How much of its colour a sheet throws on the wall around it. */
const GLOW = 0.1;
/** The lens while the camera reads: how little the sharp plane leans with the wall, and how open it is. */
const NEAR_SHARP = 0.15;
const NEAR_BLUR = 2.2;
/** Pictures averaged into every rendered frame. An open lens needs more of them than Camera Move takes by itself. */
const SAMPLES = 104;
/** How much of that blur is left while the preview plays. Camera Move averages few pictures then, and a lens this open would fall apart into copies of every line. */
const PLAYING = 0.55;
/** How long the shutter is open, as a part of a frame at 60 frames a second. A video with another rate keeps the time, not the part: at 30 frames a second a line is as sharp as at 60. Shorter than Camera Move takes by itself: a line stays readable while the camera goes back to the start of the next one. */
const SHUTTER = 0.3;
/** How much of a word is there before it is read. The rest comes from the lens and the lamp. */
const UNREAD = 0.62;
/** The wall and what lies on it. Lighter than the surfaces of the scene style: a wall has to be seen in the light. */
const WALL = {
  dark: { wall: "#343230", plate: "#454340", mark: "#2B2927" },
  light: { wall: "#EDEDEB", plate: "#FFFFFF", mark: "#EDEDEB" },
};
/** A sheet comes loose this long before it takes its colour, in seconds. */
const LOOSE = 0.14;
/** Line height of the phrase, as a share of its plate. */
const LINE = 0.985;
/** What stays free above an accent on a capital and below a g, in ems. */
const FREE = [0.08, 0.006] as const;
const DARK_INK = "#141312";
const LIGHT_INK = "#FAF8F3";

/** Relative luminance of any CSS colour, as WCAG counts it. */
const luminance = (css: string) => {
  if (typeof document === "undefined") return 0.3;
  const c = document.createElement("canvas").getContext("2d");
  if (!c) return 0.3;
  c.fillStyle = css;
  c.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = c.getImageData(0, 0, 1, 1).data;
  const lin = (v: number) => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
const contrast = (a: number, b: number) =>
  (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/**
 * The colour of the text on the plate: nearly black on a light accent, off-white on a dark one, whichever
 * reads better. Where neither of the two reaches 4.5 to 1, plain black or white does.
 */
export const inkOn = (accent: string) => {
  const on = luminance(accent);
  const [dark, light] = [
    contrast(on, luminance(DARK_INK)),
    contrast(on, luminance(LIGHT_INK)),
  ];
  if (Math.max(dark, light) >= 4.5) return dark >= light ? DARK_INK : LIGHT_INK;
  return contrast(on, 0) >= contrast(on, 1) ? "#000000" : "#FFFFFF";
};

/* --------------------------------------------------------------------- font */

const familyOf = (name: string) =>
  /[,"']|^(system-ui|(ui-)?(sans-serif|serif|monospace))$/.test(name)
    ? name
    : JSON.stringify(name);

/** Whether the browser draws this text in this typeface by now, loaded or installed. */
const has = (family: string, weight: number, text: string) => {
  const c = document.createElement("canvas").getContext("2d");
  if (!c) return true;
  const first = family.split(",")[0];
  const [a, b] = ["monospace", "serif"].map((rest) => {
    c.font = `${weight} 100px ${first}, ${rest}`;
    return c.measureText(text).width;
  });
  return a === b;
};

/**
 * Whether any letter of this text is drawn in this typeface by now. It may hold nothing but figures, or another alphabet
 * than ours. A sign that is as wide in one stand-in as in the other tells nothing.
 */
const comes = (family: string, weight: number, text: string) => {
  const telling = [...new Set(text)].filter(
    (letter) => !has('"nobody has this"', weight, letter),
  );
  return (
    !telling.length || telling.some((letter) => has(family, weight, letter))
  );
};

const rulerFor =
  (family: string, weight: number): Ruler =>
  (s, px, tracking) => {
    const c = document.createElement("canvas").getContext("2d");
    if (!c) return s.length * px * 0.5;
    c.font = `${weight} ${px}px ${family}`;
    const own = "letterSpacing" in c;
    if (own) c.letterSpacing = `${tracking * px}px`;
    return c.measureText(s).width + (own ? 0 : [...s].length * tracking * px);
  };

/** How far this text reaches out of a plain plate at the top and at the bottom, in ems. Mostly nowhere. */
const overOf = (
  family: string,
  weight: number,
  text: string,
): [number, number] => {
  const c = document.createElement("canvas").getContext("2d");
  if (!c || !text) return [0, 0];
  c.font = `${weight} 1000px ${family}`;
  const m = c.measureText(text);
  // The line sits in the plate by the height of the typeface, so that is where its baseline is.
  const base =
    (PLATE.height * LINE +
      (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 1000) /
    2;
  const more = (reach: number, room: number, free: number) => {
    const over = reach / 1000 + free - room;
    return Number.isFinite(over) ? Math.min(0.5, Math.max(0, over)) : 0;
  };
  return [
    more(m.actualBoundingBoxAscent, base, FREE[0]),
    more(m.actualBoundingBoxDescent, PLATE.height - base, FREE[1]),
  ];
};

/** Measures text once the typeface is there. No frame leaves before that. */
const useRuler = (family: string, weight: number, text: string) => {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const { isRendering } = useRemotionEnvironment();
  const waiting = useRef<number | null>(null);
  const [ready, setReady] = useState<{ font: string; ruler: Ruler } | null>(
    null,
  );
  const font = `${weight} 100px ${family}`;
  useLayoutEffect(() => {
    let live = true;
    waiting.current ??= delayRender(
      "Customer Quote is waiting for its typeface",
    );
    const measure = () => setReady({ font, ruler: rulerFor(family, weight) });
    const wait = async () => {
      const start = Date.now();
      let shown = false;
      while (live) {
        await Promise.race([
          document.fonts.load(font, text).catch(() => []),
          new Promise((next) => setTimeout(next, 1000)),
        ]);
        if (!live) return;
        const late = Date.now() - start;
        if (
          comes(family, weight, text) &&
          (late > 3000 || has(family, weight, text))
        )
          return measure();
        if (isRendering && late > 20_000)
          return cancelRender(
            new Error(
              `Customer Quote: the typeface ${family} did not arrive. Load it before you use it and check how its name is written.`,
            ),
          );
        // The preview starts with whatever stands in for it and looks again.
        if (!isRendering && late > 1500 && !shown) {
          shown = true;
          measure();
        }
        await new Promise((next) => setTimeout(next, shown ? 500 : 40));
      }
    };
    void wait();
    return () => {
      live = false;
    };
  }, [font, text, family, weight, isRendering, delayRender, cancelRender]);
  useLayoutEffect(() => {
    if (ready?.font !== font || waiting.current === null) return;
    continueRender(waiting.current);
    waiting.current = null;
  }, [ready, font, continueRender]);
  useLayoutEffect(
    () => () => {
      if (waiting.current !== null) continueRender(waiting.current);
      waiting.current = null;
    },
    [continueRender],
  );
  return ready?.ruler ?? null;
};

/* ------------------------------------------------------------------ preview */

/** Whether the preview stands still. Camera Move looks at it the same way, and then draws the frame the way a render does. */
const useStill = (frame: number) => {
  const { isRendering } = useRemotionEnvironment();
  const [still, setStill] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: every new frame starts the clock again
  useEffect(() => {
    setStill(false);
    if (isRendering) return;
    const timer = setTimeout(() => setStill(true), 250);
    return () => clearTimeout(timer);
  }, [frame, isRendering]);
  return isRendering || still;
};

/* ------------------------------------------------------------------ picture */

/** Whether the picture is there. A render waits for it and stops if it never comes; the preview shows the initials meanwhile. */
const usePicture = (src: string | undefined) => {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const { isRendering } = useRemotionEnvironment();
  const [found, setFound] = useState<{ src: string; ok: boolean } | null>(null);
  const waiting = useRef<number | null>(null);
  const done = useCallback(() => {
    if (waiting.current !== null) continueRender(waiting.current);
    waiting.current = null;
  }, [continueRender]);
  useLayoutEffect(() => {
    if (!src) return;
    let live = true;
    waiting.current ??= delayRender(`Customer Quote is reading ${src}`);
    const probe = new Image();
    probe.onload = () => {
      if (live) setFound({ src, ok: probe.naturalWidth > 0 });
    };
    probe.onerror = () => {
      if (isRendering)
        return cancelRender(
          new Error(
            `Customer Quote: the picture ${src} could not be loaded. Put the file in your public folder and pass avatar={staticFile("ruth.jpg")}.`,
          ),
        );
      if (live) setFound({ src, ok: false });
    };
    probe.src = src;
    return () => {
      live = false;
      done();
    };
  }, [src, isRendering, delayRender, done, cancelRender]);
  // The render goes on once the scene with the picture is in place. Any earlier, and it takes an empty frame.
  useLayoutEffect(() => {
    if (found?.src === src) done();
  }, [found, src, done]);
  return src && found?.src === src ? found : null;
};

/* -------------------------------------------------------------------- page */

type Paint = {
  wall: string;
  ink: string;
  soft: string;
  accent: string;
  onAccent: string;
  plate: string;
  edge: string;
  mark: string;
  /** How much of the sentence is left once the phrase stands. */
  rest: number;
};

/**
 * The piece of the wall that carries the phrase. It comes loose as one sheet, with its words on it, and takes
 * the colour from the left, one word with every beat.
 */
const Sheet = ({
  box,
  set,
  room,
  glow,
  scene,
  cue,
  t,
  paint,
}: {
  box: PlateBox;
  set: PageProps["set"];
  /** How much of the room its line has made for it by now. */
  room: number;
  glow: boolean;
  scene: Arranged;
  cue: Cue;
  t: number;
  paint: Paint;
}) => {
  const first = box.rests[0];
  if (!first) return null;
  const when = (beat: number) => cue.rise + beat * cue.step;
  const start = when(first.beat);
  if (t < start - LOOSE) return null;
  const up = spring((t - start + LOOSE) * 1.15);
  let dyed = 0;
  box.rests.forEach((rest, k) => {
    dyed +=
      out(progress(t, when(rest.beat), when(rest.beat) + 0.18)) *
      (rest.w - (box.rests[k - 1]?.w ?? 0));
  });
  const words = (
    <>
      {box.words.map((w) => (
        <span key={w.x} style={at(box.inset + w.x, box.more[0])}>
          {set(w.text)}
        </span>
      ))}
    </>
  );
  return (
    <span
      data-lift={up * scene.lift}
      style={at(box.x - box.slack * (1 - room), box.y, {
        width: box.w,
        height: box.h,
        overflow: "hidden",
        borderRadius: scene.type * PLATE.radius,
        background: paint.wall,
        lineHeight: `${(box.h - box.more[0] - box.more[1]) * LINE}px`,
      })}
    >
      {words}
      {/* The dyed part lies on top with its own copy of the words, so every letter changes exactly at the edge.
          It throws a little of its colour on the wall around it. */}
      <span
        data-glow={glow ? GLOW * (dyed / box.w) : undefined}
        style={at(0, 0, {
          width: dyed,
          height: box.h,
          overflow: "hidden",
          background: paint.accent,
          color: paint.onAccent,
        })}
      >
        {words}
      </span>
    </span>
  );
};

type PageProps = {
  scene: Arranged;
  /** Sets text: its letters with the hairlines between them closed. The name plate is set less tight, line by line. */
  set: (text: string) => ReactNode;
  setWho: Record<Arranged["who"]["lines"][number]["kind"], PageProps["set"]>;
  cue: Cue;
  paint: Paint;
  /** Which beat of the phrase each key word comes up with. */
  beats: number[];
  /** The letters on the mark. */
  initials: string;
  picture: string | null;
  delay: number;
  speed: number;
  fontFamily: string;
  fontWeight: number;
};

const Page = (props: PageProps) => {
  const { scene, set, cue, paint, beats } = props;
  const t =
    (Math.max(0, useSceneFrame() - props.delay) * props.speed) / SCENE_FPS;
  const { who } = scene;
  // Every word comes up fully as the camera reads it. Most of the reading is the lens and the lamp.
  const read = (n: number) => {
    const when = scene.reading.when[n] ?? cue.read;
    return mix(UNREAD, 1, out(progress(t, when - 0.06, when + 0.2)));
  };
  // Once the phrase stands, the sentence around it steps back.
  const back = scene.plates.length
    ? mix(1, paint.rest, smooth(progress(t, cue.rise + 0.15, cue.risen + 0.25)))
    : 1;
  const here = spring((t - cue.who) * 1.1);
  const shown = smooth(progress(t, cue.who - 0.12, cue.who + 0.08));
  const beatOf = (k: number) => cue.rise + (beats[k] ?? 0) * cue.step;
  return (
    <div
      style={{
        position: "relative",
        width: scene.size[0],
        height: scene.size[1],
        overflow: "hidden",
        background: paint.wall,
        color: paint.ink,
        fontFamily: props.fontFamily,
        fontWeight: props.fontWeight,
        textAlign: "left",
      }}
    >
      <div
        style={at(scene.origin[0], scene.origin[1], {
          fontSize: scene.type,
          lineHeight: `${scene.line}px`,
          letterSpacing: `${TRACKING}em`,
        })}
      >
        {scene.lines.map((line, row) => {
          // A sheet that floats is seen a little aside from where it lies. Its line makes that much room as it comes
          // loose, so the sentence has no hole before and the sheet touches nothing after.
          const first = scene.plates.find((p) => p.line === row);
          const room = first
            ? smooth(
                progress(
                  t,
                  beatOf(first.from) - LOOSE,
                  beatOf(first.from) + 0.1,
                ),
              )
            : 1;
          return line.pieces.map((piece) => {
            const box = piece.key
              ? scene.plates.find(
                  (p) =>
                    p.line === row && Math.abs(p.x + p.inset - piece.x) < 1,
                )
              : undefined;
            // What has come loose is on its sheet and is not drawn twice.
            const lifted = box ? t >= beatOf(box.from) - LOOSE : false;
            return (
              <span key={`${row}-${piece.x}`}>
                <span style={at(piece.x - piece.slack * (1 - room), line.y)}>
                  {piece.words.map((w, k) => {
                    return (
                      <span
                        key={w.n}
                        style={{
                          opacity: lifted ? 0 : read(w.n) * (box ? 1 : back),
                        }}
                      >
                        {set(w.text)}
                        {k < piece.words.length - 1 ? " " : ""}
                      </span>
                    );
                  })}
                </span>
                {box ? (
                  <Sheet
                    box={box}
                    set={set}
                    room={room}
                    // Camera Move lets four things throw their colour. The first sheets do.
                    glow={scene.plates.indexOf(box) < 4}
                    scene={scene}
                    cue={cue}
                    t={t}
                    paint={paint}
                  />
                ) : null}
              </span>
            );
          });
        })}
        {who.lines.length && t > cue.who - 0.12 ? (
          <div
            data-lift={here * who.lift}
            style={at(who.x, who.y, {
              width: who.w,
              height: who.h,
              boxSizing: "border-box",
              borderRadius: who.radius,
              background: blend(paint.plate, shown, paint.wall),
              border: `${Math.max(1.5, who.h / 110)}px solid ${paint.edge}`,
              letterSpacing: 0,
            })}
          >
            {who.mark.size ? (
              <div
                style={at(who.mark.x, who.mark.y, {
                  width: who.mark.size,
                  height: who.mark.size,
                  boxSizing: "border-box",
                  borderRadius: who.mark.size,
                  overflow: "hidden",
                  background: paint.mark,
                  border: props.picture
                    ? undefined
                    : `${Math.max(1.5, who.h / 110)}px solid ${paint.edge}`,
                  display: "grid",
                  placeItems: "center",
                  fontSize: who.mark.size * 0.39,
                  lineHeight: 1,
                  letterSpacing: "0.01em",
                  color: paint.ink,
                  opacity: shown,
                })}
              >
                {props.picture ? (
                  <Img
                    src={props.picture}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      display: "block",
                    }}
                  />
                ) : (
                  props.initials
                )}
              </div>
            ) : null}
            {who.lines.map((row) => (
              <div
                key={row.text}
                style={at(row.x, row.y, {
                  fontSize: row.size,
                  lineHeight: `${row.line}px`,
                  letterSpacing: `${row.tracking}em`,
                  color:
                    row.kind === "main"
                      ? paint.ink
                      : row.kind === "second"
                        ? paint.soft
                        : blend(paint.soft, 0.72, paint.plate),
                  opacity: shown,
                })}
              >
                {props.setWho[row.kind](row.text)}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------- component */

export function CustomerQuote({
  quote = sampleQuote.quote,
  highlight = sampleQuote.highlight,
  name = sampleQuote.name,
  role = sampleQuote.role,
  company = sampleQuote.company,
  source,
  avatar,
  accent = SCENE_ACCENT,
  theme = "dark",
  fontFamily,
  fontWeight = 500,
  delay = 0,
  speed = 1,
  samples,
}: CustomerQuoteProps) {
  const { width, height } = useSceneConfig();
  // The video's own rate, as Camera Move counts the shutter in its frames.
  const fps = useCompositionFrames()(SCENE_FPS);
  const { isRendering } = useRemotionEnvironment();
  const still = useStill(useSceneFrame());
  const own = fontFamily || SCENE_FONT;
  useSceneFont(own);
  const family = familyOf(own);
  const s = sceneStyle(theme);
  const light = theme === "light";

  const words = useMemo(() => wordsOf(quote, highlight), [quote, highlight]);
  const letters = useMemo(
    () =>
      [...new Set(`${quote}${name}${role}${company}${source ?? ""} ·`)].join(
        "",
      ),
    [quote, name, role, company, source],
  );
  const ruler = useRuler(family, fontWeight, letters);
  const picture = usePicture(avatar || undefined);
  const aspect = width / height;
  const scene = useMemo(
    () =>
      ruler
        ? arrange({
            words,
            name,
            role,
            company,
            source,
            picture: Boolean(avatar),
            aspect,
            ruler,
            over: overOf(
              family,
              fontWeight,
              words.map((w) => (w.key ? w.text : "")).join(""),
            ),
          })
        : null,
    [
      ruler,
      words,
      name,
      role,
      company,
      source,
      avatar,
      aspect,
      family,
      fontWeight,
    ],
  );
  // Measured again with every new ruler: that is when the typeface has arrived.
  const set = useMemo(() => {
    if (!ruler) return null;
    const by = (tracking: number) =>
      letterJoins({ family, weight: fontWeight, tracking });
    return {
      set: by(TRACKING),
      setWho: {
        main: by(WHO.main.tracking),
        second: by(WHO.second.tracking),
        quiet: by(WHO.quiet.tracking),
      },
    };
  }, [ruler, family, fontWeight]);
  const onAccent = useMemo(() => inkOn(accent), [accent]);
  const tone = light ? WALL.light : WALL.dark;
  const wall = tone.wall;
  if (!scene || !set || (avatar && !picture))
    return <AbsoluteFill style={{ background: wall }} />;

  const beats = beatsOf(words.filter((w) => w.key).length).flatMap((beat, b) =>
    Array.from({ length: beat.to - beat.from }, () => b),
  );
  const { views, reading, cue } = scene;
  const when = (t: number) => delay / SCENE_FPS + t / Math.max(0.05, speed);
  type Point = readonly [number, number];
  const look = (
    time: number,
    view: {
      aim: Point;
      wide: number;
      turn: number;
      tilt: number;
      roll: number;
    },
    // Focus and lamp have their own point. The camera looks at its own.
    on: Point,
    more: Partial<Shot>,
  ): Shot => ({
    at: when(time),
    hold: 0,
    on,
    shift: [on[0] - view.aim[0], on[1] - view.aim[1]],
    wide: view.wide,
    turn: view.turn,
    tilt: view.tilt,
    roll: view.roll,
    ...more,
  });
  // Close by, the lens is open: one line is sharp, the ones before and after it are not.
  const close = { sharp: NEAR_SHARP, blur: NEAR_BLUR * (still ? 1 : PLAYING) };
  const standing = { sharp: 0.9, blur: 0.6 };
  const first = reading.lines[0];
  const lines = reading.lines.flatMap((line) => [
    look(
      line.from,
      { ...READ, aim: line.aim[0], wide: reading.wide },
      line.lamp[0],
      close,
    ),
    // A line of one short word has no way to go.
    ...(line.to - line.from > 0.08
      ? [
          look(
            line.to,
            { ...READ, aim: line.aim[1], wide: reading.wide },
            line.lamp[1],
            close,
          ),
        ]
      : []),
  ]);
  // It comes in from a little further away, so it moves from the first frame on.
  const start = first
    ? look(
        0,
        {
          ...READ,
          tilt: READ.tilt + 3,
          aim: [first.aim[0][0], first.aim[0][1] - scene.line * 0.12],
          wide: reading.wide * 1.12,
        },
        first.lamp[0],
        close,
      )
    : null;
  return (
    <AbsoluteFill style={{ background: light ? s.room : "#000" }}>
      <CameraMove
        size={scene.size}
        radius={0}
        room={light ? s.room : wall}
        samples={isRendering ? (samples ?? SAMPLES) : undefined}
        lightsOn={0.4}
        shutter={Math.min(1, (SHUTTER * fps) / 60)}
        shots={[
          // The same view twice: the camera waits as long as the sentence does.
          ...(delay > 0 && start ? [{ ...start, at: 0 }] : []),
          ...(start ? [start] : []),
          ...lines,
          look(cue.back, views.wide, scene.lamp, standing),
          look(cue.close, views.close, scene.lamp, standing),
          // Lies behind the end of the scene, so the camera is still under way at the cut.
          look(cue.close + 2.2, views.rest, scene.lamp, standing),
        ]}
      >
        <Page
          scene={scene}
          {...set}
          cue={cue}
          paint={{
            wall,
            ink: s.text.main,
            soft: s.text.soft,
            accent,
            onAccent,
            plate: tone.plate,
            edge: s.line.fine,
            mark: tone.mark,
            rest: light ? 0.74 : 0.8,
          }}
          beats={beats}
          initials={initialsOf(name, company)}
          picture={picture?.ok ? picture.src : null}
          delay={delay}
          speed={speed}
          fontFamily={family}
          fontWeight={fontWeight}
        />
      </CameraMove>
    </AbsoluteFill>
  );
}
