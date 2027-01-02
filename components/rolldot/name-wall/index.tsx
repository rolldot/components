"use client";

import {
  type CSSProperties,
  memo,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AbsoluteFill, useDelayRender, useRemotionEnvironment } from "remotion";
import {
  SCENE_FPS,
  useSceneConfig,
  useSceneFrame,
} from "@/lib/rolldot/frame-rate";
import { SCENE_FONT, useSceneFont } from "@/lib/rolldot/scene-font";
import { CameraMove, type Shot } from "../camera-move";
import {
  arrange,
  type Card,
  CURVE,
  type Cue,
  type Entry,
  hasCurve,
  NOTE,
  noteTop,
  ROW,
  type Ruler,
  random,
  sampleCaught,
  sampleLines,
  sampleWall,
  schedule,
  TRACKING,
  TYPE,
  type Wall,
  type WallName,
  wordsOf,
} from "./wall";

export { nameWallSeconds, type WallName } from "./wall";

/**
 * Your sentence, hung in a wall of names and filmed by Camera Move.
 * The first line says the problem and lights up word by word, while up to three names go out.
 * The second line is your answer: it catches them, and each one opens into a small card.
 */
export interface NameWallProps {
  /** One entry per line. Two short lines work best: the problem, then your answer. */
  lines?: readonly string[];
  /** What hangs on the wall, most important first. A plain string is only a name. With fewer than about 60, some hang twice in the picture. Default: invented companies, so set your own before you publish. */
  names?: readonly (string | WallName)[];
  /** Up to three that go out and are caught, best with figures. They are the problem cases, so never your showcase customers. Without it, your names stay a quiet wall. */
  caught?: readonly (string | WallName)[];
  /** The one color that marks the problem cases. */
  accent?: string;
  /** Text color. */
  ink?: string;
  /** The wall. Dark or light, the light follows. */
  background?: string;
  /** Typeface. Load it yourself; Instrument Sans by default, that one comes along. */
  fontFamily?: string;
  /** Has to be one of the weights you load. */
  fontWeight?: number;
  /** Frames (at 30 fps) before anything happens. */
  delay?: number;
  /** 2 is twice as fast. */
  speed?: number;
  /** Fade out at the end of the composition: to black, or to the background of a light wall. */
  fadeOut?: boolean;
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
const blend = (a: string, share: number, b = "transparent") =>
  `color-mix(in srgb, ${a} ${Math.round(share * 1e4) / 100}%, ${b})`;

const at = (left: number, top: number, more: CSSProperties = {}) =>
  ({ position: "absolute", left, top, whiteSpace: "nowrap", ...more }) as const;

/* --------------------------------------------------------------------- font */

const familyOf = (name: string) =>
  /[,"']|^(system-ui|(ui-)?(sans-serif|serif|monospace))$/.test(name)
    ? name
    : JSON.stringify(name);

/** Whether the browser draws this text in this typeface by now, loaded or installed: then it does not matter what stands behind it. */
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
    waiting.current ??= delayRender("Name Wall is waiting for its typeface");
    const measure = () => setReady({ font, ruler: rulerFor(family, weight) });
    const wait = async () => {
      const start = Date.now();
      let shown = false;
      while (live) {
        // Starts typefaces that are declared in CSS. Others announce themselves only once they are loaded.
        await Promise.race([
          document.fonts.load(font, text).catch(() => []),
          new Promise((next) => setTimeout(next, 1000)),
        ]);
        if (!live) return;
        const late = Date.now() - start;
        // Other alphabets can come as files of their own, a little later. An emoji never comes.
        if (
          comes(family, weight, text) &&
          (late > 3000 || has(family, weight, text))
        )
          return measure();
        if (isRendering && late > 20_000)
          return cancelRender(
            new Error(
              `Name Wall: the typeface ${family} did not arrive. Load it before you use it and check how its name is written.`,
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
  // The camera has asked for its own time by now, so nothing slips through in between.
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

/* ------------------------------------------------------------------- pieces */

type Paint = {
  ink: string;
  accent: string;
  background: string;
  /** Top and bottom colour of an open card. */
  card: [string, string];
  /** How strongly the other names show. Dark on light looks louder than light on dark. */
  wall: number;
};

/** `drawn` goes from 0 to 1 while the line is being drawn. The dot arrives with its end. */
const Curve = ({
  trend = [],
  dot = false,
  drawn = 1,
  style,
}: {
  trend?: readonly number[];
  dot?: boolean;
  drawn?: number;
  style?: CSSProperties;
}) => {
  const [low, high] = [Math.min(...trend), Math.max(...trend)];
  let d = "";
  let [px, py] = [0, 0];
  trend.forEach((v, i) => {
    const x = (i / (trend.length - 1)) * 100;
    const y = 36.5 - ((v - low) / (high - low || 1)) * 35;
    const m = (px + x) / 2;
    d += i ? `C${m} ${py} ${m} ${y} ${x} ${y}` : `M${x} ${y}`;
    [px, py] = [x, y];
  });
  return (
    <svg
      aria-hidden
      width={CURVE.w}
      height={CURVE.h}
      viewBox={`-2 -5 ${CURVE.w} ${CURVE.h}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      style={{ display: "block", overflow: "visible", ...style }}
    >
      <path
        d={d}
        pathLength={1}
        strokeDasharray={drawn < 1 ? `${drawn} 2` : undefined}
        opacity={drawn > 0 ? 1 : 0}
      />
      {dot ? (
        <circle
          cx={px}
          cy={py}
          r={4.2 * smooth(progress(drawn, 0.9, 1))}
          fill="currentColor"
          stroke="none"
        />
      ) : null}
    </svg>
  );
};

const small: CSSProperties = {
  fontSize: NOTE.size,
  lineHeight: `${NOTE.line}px`,
  letterSpacing: `${NOTE.tracking}em`,
};

/** How a name or the small lines beside it show on the wall. */
type Faint = (what: "name" | "note", under: boolean) => CSSProperties;
/**
 * Every opacity below 1 makes the browser put the whole wall aside, draw that one name and go on with the wall. With
 * hundreds of names the graphics card misses pictures. So the player gives them a paler ink instead, which looks the same,
 * and states the four inks once for the whole wall. A render has the time and keeps the opacity.
 */
const inked: Faint = (what, under) => ({
  color: `var(--${what}${under ? "-under" : ""})`,
});

/** Hundreds of them hang on the wall, and most of the time none of them changes. So they are only drawn again when they have to. */
const Name = memo(({ entry, faint }: { entry: Entry; faint: Faint }) => {
  const { item, under } = entry;
  return (
    <>
      <span style={at(entry.x + 32, 1, faint("name", under))}>{item.name}</span>
      <div
        style={at(entry.x + 32 + entry.nameW + 18, 1 + noteTop(item)[0], {
          ...small,
          ...faint("note", under),
        })}
      >
        {item.value ? <div>{item.value}</div> : null}
        {item.note ? <div>{item.note}</div> : null}
        {hasCurve(item) ? (
          <Curve trend={item.trend} style={{ marginTop: 3 }} />
        ) : null}
      </div>
    </>
  );
});
Name.displayName = "Name";

/** They go one after the other, each while the camera has it in the picture. How much is left of each, and how high it floats then. */
const FATE = [
  { wait: 0, left: 48, lift: 58 },
  { wait: 0.24, left: 52, lift: 44 },
  { wait: 0.58, left: 66, lift: 80 },
];

const Caught = ({
  card,
  index,
  t,
  cue,
  paint: { ink, accent, card: fill },
}: {
  card: Card;
  index: number;
  t: number;
  cue: Cue;
  paint: Paint;
}) => {
  const { item, nameW, noteX, shrink } = card;
  const fate = FATE[index] ?? { wait: 0, left: 50, lift: 60 };
  const from = cue.leave + fate.wait;
  const turn = smooth(progress(t, from, from + 0.35));
  // Takes on the accent while it is still dark. Later, it would pass through a muddy tone.
  const hot = smooth(progress(t, from, from + 0.1));
  const gone = smooth(progress(t, from + 0.4, cue.back - 0.05));
  const caught = cue.back + index * 0.14;
  const lit = smooth(progress(t, caught, caught + 0.26));
  // Back to ink within a few frames, for the same reason.
  const plain = smooth(progress(t, caught + 0.03, caught + 0.12));
  const open = spring((t - caught) * 1.05);
  // The small curve goes, the note takes its new place, then the curve is drawn again beside it.
  const drawn = smooth(progress(t, caught + 0.24, caught + 0.86));

  const w = mix(card.hole, card.w, open);
  const bare = !noteX;
  const curve = hasCurve(item);
  const color = (warm: number, share = 1) =>
    blend(blend(accent, warm, ink), share);
  const edge = mix(mix(150, fate.left, gone), 150, lit);
  const mask =
    edge < 149
      ? `linear-gradient(90deg, #000 ${edge - 42}%, rgba(0,0,0,.07) ${edge}%)`
      : undefined;
  const [closedTop, openTop] = noteTop(item);
  const noteOpacity = mix(mix(0.4, 1, turn), 1, lit);
  // The colour it throws: first from the name, then from the curve or the figures.
  const glow = curve
    ? [w - 170, 120]
    : bare
      ? [w - 84, 60]
      : [w - card.noteEnd, card.noteEnd - 34];
  return (
    <div
      data-lift={spring(t - caught) * fate.lift}
      style={at(card.x, 1, {
        width: w,
        height: ROW - 2,
        borderRadius: 38,
        color: color(hot),
        backgroundColor: blend(fill[1], lit),
        backgroundImage: `linear-gradient(176deg, ${blend(fill[0], lit)}, ${blend(fill[1], lit)} 62%)`,
      })}
    >
      <span
        style={at(32, 0, {
          opacity: mix(mix(0.15, 0.92, turn), 0.94, lit),
          color: color(hot * (1 - plain)),
          maskImage: mask,
          WebkitMaskImage: mask,
          padding: "0 6px 24px 0",
          transformOrigin: `0 ${(ROW - 16) / 2}px`,
          transform: `translateY(${open * 6}px) scale(${mix(1, shrink, open)})`,
        })}
      >
        {item.name}
      </span>
      {bare ? (
        <span
          style={at(w - 64, 63, {
            width: 20,
            height: 20,
            borderRadius: 10,
            background: accent,
            transform: `scale(${smooth(progress(t, caught + 0.24, caught + 0.5))})`,
          })}
        />
      ) : (
        <div
          style={at(
            mix(noteX, w - card.noteEnd, open),
            mix(closedTop, openTop, open),
            {
              ...small,
              opacity: noteOpacity,
              transformOrigin: "0 0",
              transform: `scale(${mix(1, 1.5, open)})`,
            },
          )}
        >
          {item.value ? (
            <div style={{ color: color(hot * (1 - plain), mix(1, 0.72, lit)) }}>
              {item.value}
            </div>
          ) : null}
          {item.note ? <div>{item.note}</div> : null}
        </div>
      )}
      {curve ? (
        <>
          <Curve
            trend={item.trend}
            dot
            style={at(
              noteX,
              closedTop +
                (item.value ? NOTE.line : 0) +
                (item.note ? NOTE.line : 0) +
                3,
              {
                opacity:
                  noteOpacity *
                  (1 - smooth(progress(t, caught, caught + 0.12))),
              },
            )}
          />
          <Curve
            trend={item.trend}
            dot
            drawn={drawn}
            style={at(w - 170, 41, {
              transformOrigin: "0 0",
              transform: "scale(1.26)",
            })}
          />
        </>
      ) : null}
      <span
        data-glow={0.3 * turn * (1 - gone * 0.6) * (1 - lit) + 0.5 * lit}
        style={at(mix(30, glow[0] ?? 0, lit), 50, {
          width: mix(Math.min(300, nameW), glow[1] ?? 0, lit),
          height: 44,
          background: accent,
          opacity: 0,
        })}
      />
    </div>
  );
};

/* --------------------------------------------------------------------- wall */

type PageProps = {
  wall: Wall;
  cue: Cue;
  paint: Paint;
  caught: readonly WallName[];
  delay: number;
  speed: number;
  fontFamily: string;
  fontWeight: number;
};

const Page = (props: PageProps) => {
  const { wall, cue, paint, caught, delay, speed } = props;
  const t = (Math.max(0, useSceneFrame() - delay) * speed) / SCENE_FPS;
  /** 0 while the sentence is being lit, 1 once the names have stepped back behind it. */
  const quiet = smooth(progress(t, cue.back - 0.2, cue.back + 0.7));
  const { isRendering } = useRemotionEnvironment();
  const [faint, inks] = useMemo((): [Faint, CSSProperties] => {
    const share = (what: "name" | "note", under: boolean) =>
      what === "name"
        ? mix(0.15, (under ? 0.055 : 0.1) * paint.wall, quiet)
        : mix(0.4, (under ? 0.14 : 0.28) * paint.wall, quiet);
    if (isRendering)
      return [(what, under) => ({ opacity: share(what, under) }), {}];
    return [
      inked,
      {
        "--name": blend(paint.ink, share("name", false)),
        "--name-under": blend(paint.ink, share("name", true)),
        "--note": blend(paint.ink, share("note", false)),
        "--note-under": blend(paint.ink, share("note", true)),
      } as CSSProperties,
    ];
  }, [quiet, isRendering, paint.ink, paint.wall]);
  return (
    <div
      style={{
        position: "relative",
        width: wall.size[0],
        height: wall.size[1],
        overflow: "hidden",
        background: paint.background,
        color: paint.ink,
        fontFamily: props.fontFamily,
        fontWeight: props.fontWeight,
        fontSize: TYPE,
        lineHeight: `${ROW - 16}px`,
        letterSpacing: `${TRACKING}em`,
        textAlign: "left",
        ...inks,
      }}
    >
      {wall.rows.map(({ row, own, words, entries, cards }) => {
        // The rows around the sentence crawl, each at its own pace, and are in place when the picture is complete.
        const crawl = own
          ? 0
          : (t - cue.back - 0.7) *
            (row % 2 ? 1 : -1) *
            (8 + 9 * random(row + 11));
        return (
          <div
            key={row}
            style={at(wall.left + crawl, (wall.above + row) * ROW)}
          >
            {entries.map((entry) => (
              <Name key={entry.x} entry={entry} faint={faint} />
            ))}
            {words.map((word, i) => {
              const cueAt = cue.words[row]?.[i] ?? 0;
              return (
                <span
                  key={word.x}
                  data-shot={`${row}-${i}`}
                  style={at(word.x, 0, {
                    opacity: mix(
                      0.15,
                      1,
                      out(progress(t, cueAt - 0.12, cueAt + 0.34)),
                    ),
                  })}
                >
                  {word.text}
                </span>
              );
            })}
            {cards.map((card) => (
              <Caught
                key={card.x}
                card={card}
                index={caught.indexOf(card.item)}
                t={t}
                cue={cue}
                paint={paint}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
};

/** Light walls get white cards, dark walls get cards a shade above the wall. */
const isLight = (css: string) => {
  const c = document.createElement("canvas").getContext("2d");
  if (!c) return false;
  c.fillStyle = css;
  c.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = c.getImageData(0, 0, 1, 1).data;
  return r * 0.3 + g * 0.59 + b * 0.11 > 140;
};

const asName = (one: string | WallName): WallName =>
  typeof one === "string" ? { name: one } : one;

export function NameWall({
  lines = sampleLines,
  names,
  caught,
  accent = "#FF5834",
  ink = "#FAF8F3",
  background = "#0C0B0B",
  fontFamily,
  fontWeight = 500,
  delay = 0,
  speed = 1,
  fadeOut = true,
  samples = 128,
}: NameWallProps) {
  const { width, height, durationInFrames } = useSceneConfig();
  const { isRendering } = useRemotionEnvironment();
  const frame = useSceneFrame();
  const own = fontFamily || SCENE_FONT;
  useSceneFont(own);
  const family = familyOf(own);

  // Lists written directly into the JSX are new on every frame. Their content is what counts.
  const key = JSON.stringify([lines, names, caught]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: key stands for the three lists
  const content = useMemo(() => {
    const words = wordsOf(lines);
    const wall = names?.length ? names.map(asName) : sampleWall();
    const three = (caught ?? (names?.length ? [] : sampleCaught))
      .slice(0, 3)
      .map(asName);
    return {
      words,
      names: wall,
      caught: three,
      letters: [
        ...new Set(
          [
            ...words.flat(),
            ...[...wall, ...three].flatMap((n) => [n.name, n.value, n.note]),
          ].join(""),
        ),
      ].join(""),
    };
  }, [key]);

  const ruler = useRuler(family, fontWeight, content.letters);
  const aspect = width / height;
  const scene = useMemo(() => {
    if (!ruler) return null;
    const light = isLight(background);
    const card: Paint["card"] = light
      ? ["#fff", blend("#fff", 0.72, background)]
      : [blend(ink, 0.15, background), blend(ink, 0.05, background)];
    return {
      light,
      card,
      cue: schedule(content.words),
      wall: arrange({
        lines: content.words,
        names: content.names,
        caught: content.caught,
        ruler,
        aspect,
      }),
    };
  }, [ruler, content, aspect, ink, background]);
  if (!scene) return <AbsoluteFill style={{ background }} />;

  const { wall, cue, light, card } = scene;
  const when = (t: number) => delay / SCENE_FPS + t / speed;
  const [x, y] = wall.middle;
  const last = (content.words[0]?.length ?? 1) - 1;
  const seconds = (durationInFrames - frame) / SCENE_FPS;
  const shown = fadeOut ? smooth(progress(seconds, 0.05, 0.4)) : 1;
  const start: Omit<Shot, "at"> = {
    hold: 0,
    on: "0-0",
    wide: wall.wide.first,
    shift: [60, 10],
    turn: 25,
    tilt: 49,
    roll: -7,
  };
  const deep = { sharp: 0.75, blur: 0.55 };
  return (
    <AbsoluteFill style={{ background: light ? background : "#000" }}>
      <AbsoluteFill style={{ opacity: shown }}>
        <CameraMove
          size={wall.size}
          radius={0}
          samples={isRendering ? samples : undefined}
          lightsOn={0.6}
          shots={[
            // The same view twice: the camera waits as long as the sentence does.
            ...(delay > 0 ? [{ ...start, at: 0 }] : []),
            { ...start, at: when(0) },
            {
              at: when(cue.shots.last),
              hold: 0.25 / speed,
              on: `0-${last}`,
              wide: wall.wide.last,
              shift: [-90, 0],
              turn: 15,
              tilt: 45,
              roll: -5,
            },
            {
              at: when(cue.shots.all),
              hold: 0,
              on: [x, y],
              wide: wall.wide.all,
              turn: 16,
              tilt: 41,
              roll: -5.6,
              ...deep,
            },
            // Lies behind the end of the scene, so the camera is still under way at the cut.
            {
              at: when(cue.shots.rest),
              on: [x + 5, y - 11],
              wide: wall.wide.all * 0.8654,
              turn: 1,
              tilt: 29,
              roll: -1.6,
              ...deep,
            },
          ]}
        >
          <Page
            wall={wall}
            cue={cue}
            paint={{ ink, accent, background, card, wall: light ? 0.7 : 1 }}
            caught={content.caught}
            delay={delay}
            speed={speed}
            fontFamily={family}
            fontWeight={fontWeight}
          />
        </CameraMove>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
