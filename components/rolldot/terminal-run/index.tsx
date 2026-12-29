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

/** The window in pixels. Its height follows the number of lines. */
const WIDTH = 1120;
const HEIGHT_LEAST = 620;
const BAR = 62;
const PAD = { x: 48, top: 36, bottom: 44 };
const FONT = 30;
const ROW = 52;
/** How wide JetBrains Mono sets a letter, in parts of the font size. */
const ADVANCE = 0.6;
/** Space between the output and the result. */
const RESULT_GAP = 14;
/** Pixels the result floats above the window once it has landed. */
const LIFT = 26;
/** Frames the cursor is on, then off, while nothing is typed. */
const BLINK = 12;

const toneOf = (line: TerminalLine): TerminalTone | undefined =>
  typeof line === "string" ? undefined : line.tone;

/* ------------------------------------------------------------------- window */

const row: CSSProperties = {
  height: ROW,
  lineHeight: `${ROW}px`,
  whiteSpace: "pre",
  overflow: "hidden",
  textOverflow: "ellipsis",
};

const Mark = ({ failed }: { failed: boolean }) => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    width={FONT * 0.82}
    height={FONT * 0.82}
    fill="none"
    stroke="currentColor"
    strokeWidth={3}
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
  height,
}: {
  props: TerminalRunProps;
  style: SceneStyle;
  accent: string;
  height: number;
}) => {
  const {
    command = DEFAULT_COMMAND,
    lines = DEFAULT_LINES,
    result = DEFAULT_RESULT,
    title = "deploy",
    prompt = "$",
    fontFamily,
    delay = 0,
    speed = 1,
    timing,
  } = props;
  const { durationInFrames } = useSceneConfig();
  const t = Math.max(0, useSceneFrame() - delay) * speed;
  const tl = useTimeline(
    terminalRunTimeline,
    props,
    durationInFrames * speed,
    timing,
  );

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
  const done = t >= last.end;
  const blink = Math.floor(t / BLINK) % 2 === 0;
  const outcome = textOf(result);
  const landed = outcome ? tl.get("result").progress(t, "show") : 0;

  return (
    <div
      style={{
        position: "relative",
        width: WIDTH,
        height,
        overflow: "hidden",
        background: style.surface.base,
        color: style.text.soft,
        fontFamily: monoStack(fontFamily),
        fontSize: FONT,
        fontWeight: 400,
        fontVariantLigatures: "none",
        letterSpacing: 0,
      }}
    >
      <div
        style={{
          position: "relative",
          height: BAR,
          boxSizing: "border-box",
          background: style.surface.raised,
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
      </div>
      <div
        style={{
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
          const tone = toneOf(line);
          const loud = tone === "success" || tone === "error";
          return (
            <div
              key={i}
              style={{
                position: "relative",
                color: loud
                  ? accent
                  : tone === "muted"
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
                  <Mark failed={tone === "error"} />
                </div>
              ) : null}
              <div style={row}>{textOf(line)}</div>
            </div>
          );
        })}
        {outcome ? (
          <div
            data-lift={LIFT * smooth(tl.get("result").progress(t))}
            data-glow={0.42 * landed}
            style={{
              ...row,
              display: "flex",
              alignItems: "center",
              gap: 14,
              width: "fit-content",
              maxWidth: "100%",
              boxSizing: "border-box",
              height: ROW + 6,
              marginTop: RESULT_GAP,
              marginLeft: -18,
              padding: "0 22px 0 18px",
              borderRadius: SCENE_RADIUS.small,
              background: `color-mix(in srgb, ${accent} 15%, ${style.surface.raised})`,
              color: accent,
              fontWeight: 500,
              opacity: landed,
            }}
          >
            <Mark failed={toneOf(result) === "error"} />
            {outcome}
          </div>
        ) : null}
        <div style={{ ...row, marginTop: outcome ? 10 : 0 }}>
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
    command = DEFAULT_COMMAND,
    lines = DEFAULT_LINES,
    result = DEFAULT_RESULT,
    prompt = "$",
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

  const rows = 1 + lines.length + 1;
  const outcome = textOf(result);
  const height = Math.max(
    HEIGHT_LEAST,
    BAR +
      PAD.top +
      rows * ROW +
      (outcome ? ROW + 6 + RESULT_GAP + 10 : 0) +
      PAD.bottom,
  );

  const aspect = width / videoHeight;
  const letter = FONT * ADVANCE;
  const line = BAR + PAD.top + ROW / 2;
  const left = PAD.x + ([...prompt].length + 1) * letter;
  const typedWidth = Math.min(
    [...command].length * letter,
    WIDTH - PAD.x - left,
  );

  const typed = tl.get("command");
  const last = tl.elements[tl.elements.length - 1];
  const when = (frame: number) => (delay + frame / speed) / SCENE_FPS;

  // Close enough to read single letters, never closer than a tall video can show.
  const near = Math.max(430, 300 * aspect);
  const start: Omit<Shot, "at"> = {
    on: [left, line],
    wide: near,
    // Leaves room on the right, where the command is about to appear.
    shift: [near * -0.2, near * -0.03],
    turn: 22,
    tilt: 42,
    roll: -4.5,
    light: 1.25,
  };
  const reading = Math.max(typedWidth * 1.9, 640, 420 * aspect);
  const whole = Math.max(WIDTH * 1.16, height * 1.22 * aspect);
  const typingEnd = typed.start + typed.beat("typing");
  // Every shot needs a time of its own, also when a timing override squeezes the run.
  const second = Math.max(when(typingEnd), when(0) + 0.3);
  const third = Math.max(when(last.end), second + 0.6);

  return (
    <CameraMove
      size={[WIDTH, height]}
      radius={SCENE_RADIUS.window}
      room={style.room}
      lightsOn={0.3}
      samples={isRendering ? samples : undefined}
      shots={[
        // The same view twice: the camera waits as long as the keys do.
        ...(delay > 0 ? [{ ...start, at: 0, hold: 0 }] : []),
        {
          ...start,
          at: when(0),
          hold: (typed.start * 0.6) / speed / SCENE_FPS,
        },
        {
          at: second,
          hold: 0.1 / speed,
          on: [left + typedWidth / 2, line + ROW * 0.6],
          wide: reading,
          turn: 17,
          tilt: 35,
          roll: -3.2,
        },
        {
          at: third,
          on: [WIDTH / 2, height / 2],
          wide: whole,
          turn: 5,
          tilt: 14,
          roll: -0.6,
          sharp: 1,
          blur: 0.55,
          light: 1.12,
        },
      ]}
    >
      <Window props={props} style={style} accent={accent} height={height} />
    </CameraMove>
  );
}
