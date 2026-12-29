"use client";

import type { CSSProperties } from "react";
import { useRemotionEnvironment } from "remotion";
import {
  SCENE_FPS,
  useSceneConfig,
  useSceneFrame,
} from "@/lib/rolldot/frame-rate";
import {
  monoStack,
  SCENE_ACCENT,
  SCENE_MONO,
  SCENE_RADIUS,
  type SceneStyle,
  type SceneTheme,
  sceneStyle,
  useSceneMono,
} from "@/lib/rolldot/scene-style";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { CameraMove, type Shot } from "../camera-move";
import {
  DEFAULT_COMMAND,
  DEFAULT_LINES,
  DEFAULT_RESULT,
  type TerminalLine,
  type TerminalRunElementId,
  type TerminalTone,
  terminalRunFrames,
  terminalRunTimeline,
  textOf,
} from "./timeline";

export type { TerminalLine, TerminalTone } from "./timeline";

/**
 * A terminal window in a dark room, filmed by Camera Move. The command is typed in close-up, the output runs
 * while the camera pulls back, and the picture comes to rest on the result line in your accent colour.
 */
export interface TerminalRunProps {
  /** What is typed after the prompt. */
  command?: string;
  /** The output, one entry per line. A line is a string, or `{ text, tone }` with the tone "muted", "success" or "error". */
  lines?: readonly TerminalLine[];
  /** The last line, in the accent colour. A string is a success, `{ text, tone: "error" }` a failure. An empty string leaves it out. */
  result?: TerminalLine;
  /** Text in the bar of the window. */
  title?: string;
  /** The sign in front of the command. */
  prompt?: string;
  /** The one colour of the scene: the result and every line with the tone "success" or "error". */
  accent?: string;
  /** A dark window in a dark room, or a white one in a grey room. */
  theme?: SceneTheme;
  /** Typeface. Load it yourself; JetBrains Mono by default, that one comes along. */
  fontFamily?: string;
  /** Frames (at 30 fps) before the first key. The window is there from the beginning. */
  delay?: number;
  /** 2 is twice as fast. */
  speed?: number;
  /** Pictures averaged into every rendered frame. More is smoother and slower. */
  samples?: number;
  /** Moves, trims or stretches single parts: "command", "line:0", "line:1" and so on, "result". */
  timing?: Timing<TerminalRunElementId>;
}

/** Seconds the scene takes, for the length of your composition. */
export const terminalRunSeconds = ({
  delay = 0,
  speed = 1,
  ...content
}: Pick<
  TerminalRunProps,
  "command" | "lines" | "result" | "delay" | "speed"
> = {}) => (delay + terminalRunFrames(content) / speed) / SCENE_FPS;

/* ------------------------------------------------------------------ numbers */

const smooth = (k: number) => k * k * (3 - 2 * k);
const clamp = (k: number, a = 0, b = 1) => Math.min(b, Math.max(a, k));

/** The window in pixels. Its height follows the number of lines, its width a long command or line, up to a limit. */
const WIDTH = 1120;
const WIDTH_MOST = 1760;
const HEIGHT_LEAST = 560;
const BAR = 62;
const PAD = { x: 48, top: 36, bottom: 40 };
const FONT = 30;
const ROW = 52;
/** How wide JetBrains Mono sets a letter, in parts of the font size. */
const ADVANCE = 0.6;
/** Space between the output and the result. */
const RESULT_GAP = 22;
/** The plate of the result: taller than a line, and set a size larger. */
const PLATE = { height: 74, font: 36, left: 24, right: 30, gap: 16, after: 18 };
/** How far the plate reaches into the margin, so its text stands in the column of the output. */
const PLATE_OUT = 18;
/** Pixels the result floats above the window once it has landed. */
const LIFT = 56;
/** Frames the light takes to move from the lamp to the result, after it has landed. */
const HANDOVER = 34;
/** Frames after the landing until the shell is back, and until the camera has pulled back to the last picture. */
const BACK = 40;
const SETTLE = 44;
/** Frames the cursor is on, then off, while nothing is typed. */
const BLINK = 12;

/** A colour as three numbers, from "#rgb", "#rrggbb" or "rgb(r, g, b)". Any other spelling is left as it is. */
type Rgb = readonly [number, number, number];
const rgbOf = (colour: string): Rgb | undefined => {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(colour.trim());
  if (hex) {
    const six =
      hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join("") : hex[1];
    return [0, 2, 4].map((i) => Number.parseInt(six.slice(i, i + 2), 16)) as [
      number,
      number,
      number,
    ];
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(
    colour.trim(),
  );
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : undefined;
};
const luminance = (colour: Rgb) => {
  const [r, g, b] = colour.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** How well one colour reads on the other, the way WCAG counts it: 4.5 is the least for text. */
const contrast = (a: Rgb, b: Rgb) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};
const READS = 4.6;
/** Text on a plate in the accent: the first of these that reads on it, so a pale accent gets dark letters and a deep one white. */
const inkOn = (accent: string, own: string) => {
  const ground = rgbOf(accent);
  if (!ground) return own;
  const choice = [own, "#1A0B06", "#000000", "#FFFFFF"];
  return (
    choice.find((colour) => {
      const ink = rgbOf(colour);
      return ink && contrast(ink, ground) >= READS;
    }) ?? (luminance(ground) > 0.18 ? "#000000" : "#FFFFFF")
  );
};
/** Camera Move's lens: half the picture height over the distance, squared, at an aspect of 1. */
const LENS = 0.12764;
type Eye = { x: number; y: number; height: number };
/** Where the camera of a shot stands: the point of the window it is above, and how high. */
const eyeOf = (shot: Shot, aspect: number): Eye => {
  const on = Array.isArray(shot.on) ? (shot.on as [number, number]) : [0, 0];
  const shift = shot.shift ?? [0, 0];
  const distance = (shot.wide ?? 0) / (2 * Math.sqrt(LENS * aspect));
  const [turn, tilt] = [
    ((shot.turn ?? 0) * Math.PI) / 180,
    ((shot.tilt ?? 0) * Math.PI) / 180,
  ];
  return {
    x: on[0] - shift[0] + distance * Math.sin(turn) * Math.cos(tilt),
    y: on[1] - shift[1] + distance * Math.sin(tilt),
    height: distance * Math.cos(turn) * Math.cos(tilt),
  };
};
/** The same at any second: between two shots the camera is taken as moving evenly, which is near enough. */
const eyeAt = (
  shots: readonly Shot[],
  aspect: number,
  seconds: number,
): Eye => {
  let i = 0;
  while (i < shots.length - 2 && seconds > shots[i + 1].at) i++;
  const [from, to] = [shots[i], shots[Math.min(i + 1, shots.length - 1)]];
  const k = Math.min(
    1,
    Math.max(0, (seconds - from.at) / Math.max(to.at - from.at, 0.001)),
  );
  const [a, b] = [eyeOf(from, aspect), eyeOf(to, aspect)];
  return {
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
    height: a.height + (b.height - a.height) * k,
  };
};
/**
 * Text that a transform carries up or down stands on whole pixels and would step from one to the next.
 * Leant by this much, too little to see, it leaves the grid and moves evenly. Enough for a player half the size.
 */
const LEAN = "0.2deg";

/** How far a point that floats `lift` above the window has to move to be seen where it lies. */
const straighten = (eye: Eye, lift: number, x: number, y: number) =>
  [
    (lift * (eye.x - x)) / Math.max(eye.height - lift, 1),
    (lift * (eye.y - y)) / Math.max(eye.height - lift, 1),
  ] as const;

const toneOf = (line: TerminalLine): TerminalTone | undefined =>
  typeof line === "string" ? undefined : line.tone;

/** "Building     142 modules": what stands before the first wide gap is the label, the rest is what it says. */
const columnsOf = (text: string): [label: string, value: string] => {
  const gap = /\S {2,}\S/.exec(text);
  return gap
    ? [
        text.slice(0, gap.index + gap[0].length - 1),
        text.slice(gap.index + gap[0].length - 1),
      ]
    : [text, ""];
};

/** The surface of the window. A touch lighter than the helper's, so the lamp has something to light. */
const paper = (style: SceneStyle, theme: SceneTheme) =>
  theme === "light"
    ? { page: style.surface.base, bar: style.surface.raised }
    : { page: "#171615", bar: "#1E1D1B" };

/** Where things stand in the window, from the content alone. The camera and the window both read it. */
const layoutOf = (props: TerminalRunProps) => {
  const {
    command = DEFAULT_COMMAND,
    lines = DEFAULT_LINES,
    result = DEFAULT_RESULT,
    prompt = "$",
  } = props;
  const letter = FONT * ADVANCE;
  const outcome = textOf(result);
  const rowY = (r: number) => BAR + PAD.top + r * ROW + ROW / 2;
  const plateTop = BAR + PAD.top + (1 + lines.length) * ROW + RESULT_GAP;
  const left = PAD.x + ([...prompt].length + 1) * letter;
  const longest = Math.max(1, ...lines.map((line) => [...textOf(line)].length));
  const plateNeeds =
    PLATE.left +
    PLATE.font * 0.82 +
    PLATE.gap +
    [...outcome].length * PLATE.font * ADVANCE +
    PLATE.right;
  // A long command, line or result makes the window wider instead of being cut off.
  const width = Math.min(
    WIDTH_MOST,
    Math.max(
      WIDTH,
      Math.ceil(left + [...command].length * letter + PAD.x),
      Math.ceil(longest * letter + PAD.x * 2),
      Math.ceil(plateNeeds + PAD.x * 2 - PLATE_OUT),
    ),
  );
  const plateWidth = Math.min(width - PAD.x * 2 + PLATE_OUT, plateNeeds);
  const after = outcome ? RESULT_GAP + PLATE.height + PLATE.after : 0;
  const height = Math.max(
    HEIGHT_LEAST,
    BAR + PAD.top + (1 + lines.length) * ROW + after + ROW + PAD.bottom,
  );
  return {
    letter,
    width,
    outcome,
    rowY,
    height,
    left,
    typedWidth: Math.min([...command].length * letter, width - PAD.x - left),
    /** Width of the output, as far as the window shows it. */
    block: Math.min(longest * letter, width - PAD.x * 2),
    plate: {
      x: PAD.x - PLATE_OUT,
      y: plateTop,
      w: plateWidth,
      h: PLATE.height,
    },
    promptY: BAR + PAD.top + (1 + lines.length) * ROW + after + ROW / 2,
  };
};

/* ------------------------------------------------------------------- window */

const row: CSSProperties = {
  height: ROW,
  lineHeight: `${ROW}px`,
  whiteSpace: "pre",
  overflow: "hidden",
  textOverflow: "ellipsis",
};

const Mark = ({ failed, size = FONT }: { failed: boolean; size?: number }) => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    width={size * 0.82}
    height={size * 0.82}
    fill="none"
    stroke="currentColor"
    strokeWidth={3.3}
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ flex: "none" }}
  >
    <path d={failed ? "M6 6l12 12M18 6L6 18" : "M4.5 12.5l5 5L19.5 7"} />
  </svg>
);

const Cursor = ({ on, color }: { on: boolean; color: string }) => (
  <span
    style={{
      display: "inline-block",
      width: FONT * ADVANCE,
      height: FONT * 1.22,
      marginLeft: 2,
      verticalAlign: "middle",
      marginTop: -4,
      background: color,
      // Stays in the line while it is off, so no letter moves when it blinks.
      opacity: on ? 1 : 0,
    }}
  />
);

const Window = ({
  props,
  style,
  accent,
  shots,
  aspect,
}: {
  props: TerminalRunProps;
  style: SceneStyle;
  accent: string;
  /** The way of the camera, to keep the lifted result in its row while it moves. */
  shots: readonly Shot[];
  aspect: number;
}) => {
  const {
    command = DEFAULT_COMMAND,
    lines = DEFAULT_LINES,
    result = DEFAULT_RESULT,
    title = "deploy",
    prompt = "$",
    theme = "dark",
    fontFamily,
    delay = 0,
    speed = 1,
    timing,
  } = props;
  const { durationInFrames } = useSceneConfig();
  const frame = useSceneFrame();
  const t = Math.max(0, frame - delay) * speed;
  const tl = useTimeline(
    terminalRunTimeline,
    props,
    durationInFrames * speed,
    timing,
  );
  const at = layoutOf(props);
  const height = at.height;
  const tone = paper(style, theme);

  const typed = tl.get("command");
  const keys = [...command];
  const typing = typed.beat("typing");
  // A key lands on a whole step, the way it does on a keyboard.
  const shown =
    t < typed.start || keys.length === 0
      ? 0
      : Math.min(
          keys.length,
          Math.floor(((t - typed.start) / Math.max(typing, 1)) * keys.length) +
            1,
        );
  const isTyping = t >= typed.start - 2 && t < typed.start + typing + 3;
  const entered = t >= typed.end;
  const last = tl.elements[tl.elements.length - 1];
  const blink = Math.floor(t / BLINK) % 2 === 0;
  const outcome = at.outcome;
  const landing = outcome ? tl.get("result") : undefined;
  // The program has ended: the shell is back, while the result takes the light.
  const done = t >= (landing ? landing.end + BACK : last.end);
  const landed = landing ? landing.progress(t, "show") : 0;
  const risen = landing ? smooth(landing.progress(t)) : 0;
  /** After it has landed, the result takes over as the light of the scene. */
  const handed = landing ? smooth(clamp((t - landing.end) / HANDOVER)) : 0;
  // While the program runs, the cursor waits where the next line will be printed.
  const printed = lines.filter((_, i) => t >= tl.get(`line:${i}`).start).length;
  const waiting = entered && !done && (!landing || t < landing.start);
  const failed = toneOf(result) === "error";
  const straight = straighten(
    eyeAt(shots, aspect, frame / SCENE_FPS),
    LIFT * risen,
    at.plate.x + at.plate.w / 2,
    at.plate.y + at.plate.h / 2,
  );

  return (
    <div
      style={{
        position: "relative",
        width: at.width,
        height,
        overflow: "hidden",
        background: tone.page,
        color: style.text.soft,
        fontFamily: monoStack(fontFamily),
        fontSize: FONT,
        fontWeight: 400,
        fontVariantLigatures: "none",
        letterSpacing: 0,
        // Stated here, or the base styles of a project with Tailwind would change it.
        lineHeight: "normal",
      }}
    >
      <div
        style={{
          position: "relative",
          height: BAR,
          boxSizing: "border-box",
          background: tone.bar,
          borderBottom: `1px solid ${style.line.fine}`,
          color: style.text.quiet,
          fontSize: 20,
          lineHeight: `${BAR - 1}px`,
          textAlign: "center",
          whiteSpace: "pre",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 26,
            top: 0,
            height: BAR - 1,
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              style={{
                width: 13,
                height: 13,
                borderRadius: SCENE_RADIUS.pill,
                background: style.line.strong,
              }}
            />
          ))}
        </div>
        {title}
        {/* The state of the run, as a shell would know it. */}
        <div
          style={{
            position: "absolute",
            right: 26,
            top: 0,
            height: BAR - 1,
            display: "flex",
            alignItems: "center",
            gap: 10,
            color: done && outcome ? accent : style.text.quiet,
            opacity: entered && !(done && !outcome) ? 1 : 0,
          }}
        >
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: SCENE_RADIUS.pill,
              background: "currentColor",
              opacity: done || blink ? 1 : 0.35,
            }}
          />
          {done && !outcome
            ? ""
            : done
              ? failed
                ? "exit 1"
                : "exit 0"
              : "running"}
        </div>
      </div>
      <div
        style={{
          position: "relative",
          padding: `${PAD.top}px ${PAD.x}px 0`,
        }}
      >
        <div style={{ ...row, color: style.text.main, fontWeight: 500 }}>
          <span style={{ color: style.text.quiet, fontWeight: 400 }}>
            {prompt}{" "}
          </span>
          {keys.slice(0, shown).join("")}
          {entered ? null : (
            <Cursor on={isTyping || blink} color={style.text.main} />
          )}
        </div>
        {lines.map((line, i) => {
          const kind = toneOf(line);
          const loud = kind === "success" || kind === "error";
          const [label, value] = columnsOf(textOf(line));
          return (
            <div
              key={i}
              style={{
                position: "relative",
                color: loud
                  ? accent
                  : kind === "muted"
                    ? style.text.quiet
                    : style.text.soft,
                opacity: tl.get(`line:${i}`).progress(t, "show"),
              }}
            >
              {/* The mark stands in the margin, so the columns of the output stay in line. */}
              {loud ? (
                <div
                  style={{
                    position: "absolute",
                    right: "100%",
                    top: 0,
                    height: ROW,
                    marginRight: 9,
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  <Mark failed={kind === "error"} />
                </div>
              ) : null}
              <div style={row}>
                {label}
                {value ? (
                  <span style={kind ? undefined : { color: style.text.main }}>
                    {value}
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
        {waiting ? (
          <div
            style={{
              position: "absolute",
              left: PAD.x,
              top: PAD.top + (1 + printed) * ROW,
              height: ROW,
              lineHeight: `${ROW}px`,
            }}
          >
            <span style={{ marginLeft: -2 }}>
              <Cursor on color={style.text.soft} />
            </span>
          </div>
        ) : null}
        {outcome ? (
          <div
            data-lift={LIFT * risen}
            // No more than a bright plate gives off in a dark room.
            data-glow={(0.25 + 0.4 * handed) * landed}
            style={{
              display: "flex",
              alignItems: "center",
              gap: PLATE.gap,
              width: "fit-content",
              maxWidth: `calc(100% + ${PLATE_OUT}px)`,
              boxSizing: "border-box",
              height: PLATE.height,
              marginTop: RESULT_GAP,
              marginLeft: -PLATE_OUT,
              padding: `0 ${PLATE.right}px 0 ${PLATE.left}px`,
              borderRadius: 12,
              // Seen from below, what floats seems to climb. This keeps the plate in its row.
              transform: `translate(${straight[0].toFixed(2)}px, ${straight[1].toFixed(2)}px)`,
              background: accent,
              color: inkOn(accent, style.onAccent),
              fontSize: PLATE.font,
              fontWeight: 600,
              whiteSpace: "pre",
              overflow: "hidden",
              textOverflow: "ellipsis",
              opacity: landed,
            }}
          >
            <Mark failed={failed} size={PLATE.font} />
            <span style={{ rotate: LEAN }}>{outcome}</span>
          </div>
        ) : null}
        <div style={{ ...row, marginTop: outcome ? PLATE.after : 0 }}>
          <span
            style={{ color: style.text.quiet, opacity: done ? 1 : 0 }}
          >{`${prompt} `}</span>
          <Cursor on={done && blink} color={style.text.main} />
        </div>
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------- component */

export function TerminalRun(props: TerminalRunProps) {
  const {
    lines = DEFAULT_LINES,
    accent = SCENE_ACCENT,
    theme = "dark",
    fontFamily,
    delay = 0,
    speed = 1,
    samples,
    timing,
  } = props;
  const { width, height: videoHeight, durationInFrames } = useSceneConfig();
  const { isRendering } = useRemotionEnvironment();
  useSceneMono(fontFamily || SCENE_MONO);
  const style = sceneStyle(theme);
  const tl = useTimeline(
    terminalRunTimeline,
    props,
    durationInFrames * speed,
    timing,
  );
  const at = layoutOf(props);
  const aspect = width / videoHeight;
  const { left, typedWidth, rowY, plate } = at;
  const line = rowY(0);

  const typed = tl.get("command");
  const last = tl.elements[tl.elements.length - 1];
  const when = (frame: number) => (delay + frame / speed) / SCENE_FPS;

  // Close enough to read single letters, never closer than a tall video can show.
  const near = Math.max(300, 190 * aspect);
  const start: Omit<Shot, "at"> = {
    on: [left, line],
    wide: near,
    // Leaves room on the right, where the command is about to appear, and the bar of the window above it.
    shift: [near * -0.24, near * -0.05],
    turn: 18,
    tilt: 34,
    roll: -3.4,
    light: 1.5,
  };
  // The camera reads along: wide enough for one line of output, and no wider.
  const reading = Math.max(
    Math.min(at.block * 1.05 + PAD.x, 900),
    520,
    300 * aspect,
  );
  const typingWide = Math.min(
    Math.max(left + typedWidth * 1.5, near),
    Math.max(reading * 0.8, near),
  );
  const typingEnd = typed.start + typed.beat("typing");
  const middle = PAD.x + Math.min(at.block, reading * 0.82) / 2;
  // The newest line stands in the lower part of the picture, what was printed before it runs out above.
  // The left edge of the window stays just outside.
  const follow = (r: number): Pick<Shot, "on" | "shift"> => {
    const on: [number, number] = [middle, rowY(r) + ROW * 0.2];
    return {
      on,
      shift: [on[0] - reading * 0.52, (reading / aspect) * 0.2],
    };
  };
  const shots: Shot[] = [
    // The same view twice: the camera waits as long as the keys do.
    ...(delay > 0 ? [{ ...start, at: 0, hold: 0 }] : []),
    {
      ...start,
      at: when(0),
      hold: (typed.start * 0.6) / speed / SCENE_FPS,
    },
    {
      at: when(typingEnd),
      hold: 0,
      // A long command runs out of the picture on the left; its end stays in.
      on: [
        left + Math.max(typedWidth * 0.55, typedWidth - typingWide * 0.36),
        line + ROW * 0.25,
      ],
      wide: typingWide,
      turn: 16,
      tilt: 36,
      roll: -3,
      light: 1.5,
    },
  ];
  // Down the output with the cursor: one stop where the first line appears, one where the last does.
  if (lines.length > 0) {
    const first = tl.get("line:0");
    const final = tl.get(`line:${lines.length - 1}`);
    shots.push({
      at: when(first.start + 3),
      hold: 0,
      ...follow(1),
      wide: reading,
      turn: 13,
      tilt: 36,
      roll: -2.8,
      sharp: 0.42,
      blur: 1.25,
      light: 1.5,
    });
    if (lines.length > 1)
      shots.push({
        at: when(final.start + 3),
        hold: 0,
        ...follow(lines.length),
        wide: reading,
        turn: 10,
        tilt: 34,
        roll: -2.2,
        sharp: 0.42,
        blur: 1.25,
        light: 1.45,
      });
  }
  // The result: nearer and steeper, the plate in the left half, the last lines above it.
  if (at.outcome) {
    const landing = tl.get("result");
    // Everything that was typed and printed is in the last picture to its end: a long command widens it.
    // A tall video has no room for that and stays with the plate and the lines above it.
    const tall = Math.min(1, Math.max(0, (1.3 - aspect) / 0.3));
    // A square or tall video gets some air beside the longest line: the text is not to touch the edge.
    const reach =
      (Math.max(left + typedWidth, PAD.x + at.block, plate.x + plate.w) +
        PAD.x * 0.6) *
      (1 + 0.06 * tall);
    const wide = Math.min(
      Math.max(plate.w * (2.05 - 0.75 * tall), reach, 300 * aspect),
      at.width * 1.04,
    );
    const seen = wide / aspect;
    const centre: [number, number] = [
      plate.x + plate.w / 2,
      plate.y + plate.h / 2,
    ];
    // The left edge of the window stays just outside the picture. A window lower than the picture stands in its middle.
    const aim: [number, number] = [
      Math.max(centre[0], wide * 0.5),
      at.height <= seen * 1.04
        ? at.height * 0.5
        : Math.min(
            Math.max(centre[1] - seen * 0.15, seen * 0.46),
            at.height - seen * 0.46,
          ),
    ];
    const rest: Omit<Shot, "at"> = {
      on: centre,
      shift: [centre[0] - aim[0], centre[1] - aim[1]],
      wide,
      turn: 6,
      tilt: 24,
      roll: -1.4,
      sharp: 0.7,
      // Nearer to a short result, the lens would lose the lines above it.
      blur: 1.2 * Math.min(1, Math.max(0.6, wide / 800)),
      light: 1.15,
    };
    // Into the plate while it lands, close enough to read nothing else. Then back, to what led to it.
    const close = Math.min(Math.max(plate.w * 1.35, near), wide * 0.8);
    shots.push(
      {
        at: when(landing.end + 4),
        hold: 0,
        on: centre,
        shift: [
          centre[0] - Math.max(centre[0], close * 0.5),
          (close / aspect) * 0.1,
        ],
        wide: close,
        turn: 9,
        tilt: 30,
        roll: -1.8,
        sharp: 0.6,
        blur: 1.2 * Math.min(1, Math.max(0.6, close / 800)),
        light: 1.3,
      },
      { ...rest, at: when(landing.end + SETTLE), hold: 0 },
      // Lies behind the end of the scene, so the camera is still under way at the cut.
      {
        ...rest,
        at: when(landing.end + SETTLE + 75),
        wide: wide * 0.93,
        turn: 3,
        tilt: 21,
        roll: -0.8,
      },
    );
  } else {
    shots.push({
      at: when(last.end + 40),
      ...follow(lines.length),
      wide: reading * 0.92,
      turn: 7,
      tilt: 28,
      roll: -1,
      light: 1.3,
    });
  }
  // Every shot needs a time of its own, also when a timing override squeezes the run.
  for (let i = 1; i < shots.length; i++)
    shots[i].at = Math.max(shots[i].at, shots[i - 1].at + 0.2);

  return (
    <CameraMove
      size={[at.width, at.height]}
      radius={SCENE_RADIUS.window}
      room={style.room}
      lightsOn={0.3}
      samples={isRendering ? samples : undefined}
      shots={shots}
    >
      <Window
        props={props}
        style={style}
        accent={accent}
        shots={shots}
        aspect={aspect}
      />
    </CameraMove>
  );
}
