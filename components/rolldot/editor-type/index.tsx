"use client";

import type { CSSProperties, ReactNode } from "react";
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
  DEFAULT_CODE,
  DEFAULT_HIGHLIGHT,
  type EditorCode,
  type EditorTokenKind,
  type EditorTypeElementId,
  editorTypeFrames,
  editorTypeTimeline,
  highlightOf,
  indentOf,
  linesOf,
} from "./timeline";

export type { EditorCode, EditorToken, EditorTokenKind } from "./timeline";

/**
 * A code editor in a dark room, filmed by Camera Move. The first line is typed in close-up, the file fills
 * while the camera pulls back, and the picture comes to rest on the line that matters, in your accent colour.
 */
export interface EditorTypeProps {
  /** The file. Source text, or one list of tokens per line: a token is a string or `{ text, kind }`. */
  code?: EditorCode;
  /** The name on the tab. */
  fileName?: string;
  /** The line that lifts off in the accent colour, counted from 1, or several. 0 leaves it out. */
  highlight?: number | readonly number[];
  /** The one colour of the scene: the highlighted line. */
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
  /** Moves, trims or stretches single parts: "line:0", "line:1" and so on, "highlight". */
  timing?: Timing<EditorTypeElementId>;
}

/** Seconds the scene takes, for the length of your composition. */
export const editorTypeSeconds = ({
  delay = 0,
  speed = 1,
  ...content
}: Pick<EditorTypeProps, "code" | "highlight" | "delay" | "speed"> = {}) =>
  (delay + editorTypeFrames(content) / speed) / SCENE_FPS;

/* ------------------------------------------------------------------- tokens */

type Piece = { text: string; kind: EditorTokenKind };

const KEYWORDS = new Set(
  "as async await break case catch class const continue default delete do else enum export extends false finally for from function if implements import in instanceof interface let new null of return static super switch this throw true try type typeof undefined var void while yield".split(
    " ",
  ),
);

/** Enough for a short piece of TypeScript or JavaScript: words, strings, comments, numbers, signs. */
const tokenize = (lines: readonly string[]): Piece[][] => {
  let inComment = false;
  return lines.map((line) => {
    const pieces: Piece[] = [];
    const push = (text: string, kind: EditorTokenKind) => {
      const last = pieces[pieces.length - 1];
      if (last && last.kind === kind) last.text += text;
      else if (text) pieces.push({ text, kind });
    };
    let i = 0;
    while (i < line.length) {
      const rest = line.slice(i);
      if (inComment) {
        const end = rest.indexOf("*/");
        const text = end < 0 ? rest : rest.slice(0, end + 2);
        inComment = end < 0;
        push(text, "comment");
        i += text.length;
        continue;
      }
      if (rest.startsWith("//")) {
        push(rest, "comment");
        break;
      }
      if (rest.startsWith("/*")) {
        inComment = true;
        continue;
      }
      const found =
        /^\s+/.exec(rest) ??
        /^(["'`])(?:\\.|(?!\1).)*(?:\1|$)/.exec(rest) ??
        /^\d[\w.]*/.exec(rest) ??
        /^[A-Za-z_$][\w$]*/.exec(rest);
      const text = found ? found[0] : rest[0];
      const first = text[0];
      const kind: EditorTokenKind = !found
        ? "punctuation"
        : /\s/.test(first)
          ? "plain"
          : /["'`]/.test(first)
            ? "string"
            : /\d/.test(first)
              ? "number"
              : KEYWORDS.has(text)
                ? "keyword"
                : /^\s*\(/.test(rest.slice(text.length))
                  ? "call"
                  : "plain";
      push(text, kind);
      i += text.length;
    }
    return pieces;
  });
};

const piecesOf = (code: EditorCode): Piece[][] =>
  typeof code === "string"
    ? tokenize(linesOf(code))
    : code.map((line) =>
        line.map((token) =>
          typeof token === "string"
            ? { text: token.replace(/\t/g, "  "), kind: "plain" as const }
            : {
                text: token.text.replace(/\t/g, "  "),
                kind: token.kind ?? "plain",
              },
        ),
      );

/** No colours: a token is told apart by its grey and its weight. */
const look = (kind: EditorTokenKind, style: SceneStyle) =>
  kind === "keyword"
    ? { color: style.text.main, weight: 500 }
    : kind === "call" || kind === "string" || kind === "number"
      ? { color: style.text.main, weight: 400 }
      : kind === "comment" || kind === "punctuation"
        ? { color: style.text.quiet, weight: 400 }
        : { color: style.text.soft, weight: 400 };

/* ------------------------------------------------------------------ numbers */

const smooth = (k: number) => k * k * (3 - 2 * k);

/** The window in pixels. Its height follows the number of lines, its width the longest one. */
const WIDTH_LEAST = 1120;
const HEIGHT_LEAST = 620;
const BAR = 62;
const PAD = { x: 40, top: 34, right: 56, bottom: 40 };
const FONT = 30;
const ROW = 50;
/** How wide JetBrains Mono sets a letter, in parts of the font size. */
const ADVANCE = 0.6;
/** Space between the line numbers and the code. */
const GUTTER_GAP = 34;
/** How far the plate of a highlighted line reaches beyond its letters. */
const PLATE = 16;
/** Pixels the highlight floats above the window once it has landed. */
const LIFT = 26;
/** Where the camera comes to rest, in degrees. */
const REST = { turn: 5, tilt: 14 };
/** Camera Move's lens: half the picture height over the distance, squared, at an aspect of 1. */
const LENS = 0.12764;
/** Frames the cursor is on, then off, while nothing is typed. */
const BLINK = 12;

const digitsOf = (count: number) => Math.max(2, String(count).length);

/** Lines that follow each other and share a highlight lift off as one block. */
const groupsOf = (count: number, marked: readonly number[]) => {
  const groups: { from: number; to: number; marked: boolean }[] = [];
  for (let i = 0; i < count; i++) {
    const on = marked.includes(i);
    const last = groups[groups.length - 1];
    if (last && last.marked === on) last.to = i;
    else groups.push({ from: i, to: i, marked: on });
  }
  return groups;
};

/* ------------------------------------------------------------------- window */

const row: CSSProperties = {
  position: "relative",
  height: ROW,
  lineHeight: `${ROW}px`,
  whiteSpace: "pre",
};

/** Takes no room in the line, so no letter moves when it blinks. */
const Caret = ({ on, color }: { on: boolean; color: string }) => (
  <span
    style={{
      display: "inline-block",
      position: "relative",
      width: 0,
      height: ROW,
      verticalAlign: "top",
    }}
  >
    <span
      style={{
        position: "absolute",
        left: 1,
        top: (ROW - FONT * 1.24) / 2,
        width: 3,
        height: FONT * 1.24,
        borderRadius: 1.5,
        background: color,
        opacity: on ? 1 : 0,
      }}
    />
  </span>
);

const Close = () => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    width={15}
    height={15}
    fill="none"
    stroke="currentColor"
    strokeWidth={2.4}
    strokeLinecap="round"
    style={{ flex: "none", opacity: 0.7 }}
  >
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

const Window = ({
  props,
  style,
  accent,
  width,
  height,
  left,
  eye,
}: {
  props: EditorTypeProps;
  style: SceneStyle;
  accent: string;
  width: number;
  height: number;
  /** Where the code begins, in pixels from the left edge of the window. */
  left: number;
  /** Where the camera rests: the point it stands above, and how high. */
  eye: { x: number; height: number };
}) => {
  const {
    code = DEFAULT_CODE,
    fileName = "publish.ts",
    highlight = DEFAULT_HIGHLIGHT,
    fontFamily,
    delay = 0,
    speed = 1,
    timing,
  } = props;
  const { durationInFrames } = useSceneConfig();
  const t = Math.max(0, useSceneFrame() - delay) * speed;
  const tl = useTimeline(
    editorTypeTimeline,
    props,
    durationInFrames * speed,
    timing,
  );

  const lines = linesOf(code);
  const pieces = piecesOf(code);
  const marked = highlightOf(highlight, lines.length);
  const landing = marked.length > 0 ? tl.get("highlight") : undefined;
  const landed = landing ? landing.progress(t, "show") : 0;
  const lift = landing ? LIFT * smooth(landing.progress(t)) : 0;
  const blink = Math.floor(t / BLINK) % 2 === 0;

  /** Which line the cursor is in, and how many of its letters stand. */
  const typed = lines.map((line, i) => {
    const e = tl.get(`line:${i}`);
    const indent = indentOf(line);
    const keys = [...line].length - indent;
    const typing = e.beat("typing");
    if (t < e.start) return { shown: 0, begun: false, busy: false };
    // A key lands on a whole step, the way it does on a keyboard.
    const shown =
      indent +
      Math.min(
        keys,
        Math.floor(((t - e.start) / Math.max(typing, 0.01)) * keys) + 1,
      );
    return { shown, begun: true, busy: t < e.start + typing + 2 };
  });
  const current = Math.max(
    0,
    typed.map((line) => line.begun).lastIndexOf(true),
  );

  const text = (i: number): ReactNode => {
    let left = typed[i].shown;
    const out: ReactNode[] = [];
    for (const [k, piece] of pieces[i].entries()) {
      if (left <= 0) break;
      const letters = [...piece.text];
      const { color, weight } = look(piece.kind, style);
      const on = marked.includes(i) ? landed : 0;
      out.push(
        <span
          key={k}
          style={{
            color:
              on > 0
                ? `color-mix(in srgb, ${accent} ${Math.round(on * 100)}%, ${color})`
                : color,
            fontWeight: weight,
          }}
        >
          {letters.slice(0, left).join("")}
        </span>,
      );
      left -= letters.length;
    }
    const here = i === current && !(marked.includes(i) && landed > 0);
    return (
      <>
        {out}
        {here ? (
          <Caret on={typed[i].busy || blink} color={style.text.main} />
        ) : null}
      </>
    );
  };

  const digits = digitsOf(lines.length);

  return (
    <div
      style={{
        position: "relative",
        width,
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
        {/* The tab of the open file: it has the colour of the page and stands on it. */}
        <div
          style={{
            position: "absolute",
            left: 118,
            bottom: -1,
            height: 46,
            boxSizing: "border-box",
            display: "flex",
            alignItems: "center",
            gap: 16,
            padding: "0 18px 0 22px",
            borderRadius: `${SCENE_RADIUS.small}px ${SCENE_RADIUS.small}px 0 0`,
            border: `1px solid ${style.line.fine}`,
            borderBottom: "none",
            background: style.surface.base,
            color: style.text.soft,
            fontSize: 20,
            whiteSpace: "pre",
          }}
        >
          {fileName}
          <span style={{ display: "flex", color: style.text.quiet }}>
            <Close />
          </span>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          padding: `${PAD.top}px 0 0 ${PAD.x}px`,
        }}
      >
        <div
          style={{
            flex: "none",
            width: `${digits}ch`,
            marginRight: GUTTER_GAP,
            textAlign: "right",
          }}
        >
          {lines.map((_, i) => (
            <div
              key={i}
              style={{
                ...row,
                color:
                  marked.includes(i) && landed > 0
                    ? `color-mix(in srgb, ${style.text.main} ${Math.round(landed * 100)}%, ${style.text.quiet})`
                    : i === current
                      ? style.text.soft
                      : style.text.quiet,
                opacity: typed[i].begun || i === 0 ? 1 : 0,
              }}
            >
              {i + 1}
            </div>
          ))}
        </div>
        <div style={{ flex: "none" }}>
          {groupsOf(lines.length, marked).map((group) => {
            const rows = [];
            for (let i = group.from; i <= group.to; i++) rows.push(i);
            if (!group.marked)
              return rows.map((i) => (
                <div key={i} style={row}>
                  {text(i)}
                </div>
              ));
            // The plate is as wide as its longest line from the start, so nothing is laid out again when it lifts.
            const inset = Math.min(...rows.map((i) => indentOf(lines[i])));
            const longest = Math.max(...rows.map((i) => [...lines[i]].length));
            // A plate nearer to the camera is seen further from the point the camera stands above than the
            // lines that stay on the window: its indent would look too small. This offset puts the first
            // letter of the lifted lines back into its column, as the last shot sees it.
            const column = left + inset * FONT * ADVANCE;
            const straight =
              (lift * (eye.x - column)) / Math.max(eye.height - lift, 1);
            return (
              <div
                key={group.from}
                data-lift={lift}
                data-glow={0.42 * landed}
                style={{
                  position: "relative",
                  boxSizing: "content-box",
                  width: `${Math.max(longest - inset, 1)}ch`,
                  marginLeft: `calc(${inset}ch - ${PLATE}px)`,
                  padding: `0 ${PLATE + 4}px 0 ${PLATE}px`,
                  borderRadius: SCENE_RADIUS.small,
                  background:
                    landed > 0
                      ? `color-mix(in srgb, color-mix(in srgb, ${accent} 15%, ${style.surface.raised}) ${Math.round(landed * 100)}%, transparent)`
                      : "transparent",
                  transform: `translateX(${straight.toFixed(3)}px)`,
                }}
              >
                {rows.map((i) => (
                  <div key={i} style={{ ...row, marginLeft: `${-inset}ch` }}>
                    {text(i)}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------- component */

export function EditorType(props: EditorTypeProps) {
  const {
    code = DEFAULT_CODE,
    highlight = DEFAULT_HIGHLIGHT,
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
    editorTypeTimeline,
    props,
    durationInFrames * speed,
    timing,
  );

  const lines = linesOf(code);
  const marked = highlightOf(highlight, lines.length);
  const letter = FONT * ADVANCE;
  const left = PAD.x + digitsOf(lines.length) * letter + GUTTER_GAP;
  const longest = Math.max(0, ...lines.map((line) => [...line].length));
  // A long line makes the window wider instead of being cut off.
  const windowWidth = Math.max(
    WIDTH_LEAST,
    Math.ceil(left + longest * letter + PAD.right),
  );
  const windowHeight = Math.max(
    HEIGHT_LEAST,
    BAR + PAD.top + lines.length * ROW + PAD.bottom,
  );
  const lineAt = (i: number) => BAR + PAD.top + i * ROW + ROW / 2;

  const aspect = width / videoHeight;
  const when = (frame: number) => (delay + frame / speed) / SCENE_FPS;
  const first = lines.length > 0 ? tl.get("line:0") : undefined;
  const last = tl.elements[tl.elements.length - 1];
  const firstWidth = Math.min(
    [...(lines[0] ?? "")].length * letter,
    windowWidth - PAD.right - left,
  );

  // Close enough to read single letters, never closer than a tall video can show.
  const near = Math.max(430, 300 * aspect);
  const start: Omit<Shot, "at"> = {
    on: [left, lineAt(0)],
    wide: near,
    // Leaves room on the right, where the line is about to appear.
    shift: [near * -0.2, near * -0.03],
    turn: 22,
    tilt: 42,
    roll: -4.5,
    light: 1.25,
  };
  const reading = Math.max(firstWidth * 1.5, 640, 420 * aspect);
  const whole = Math.max(windowWidth * 1.16, windowHeight * 1.22 * aspect);
  const firstTyped = first ? first.start + first.beat("typing") : 0;
  // Every shot needs a time of its own, also when a timing override squeezes the run.
  const second = Math.max(when(firstTyped), when(0) + 0.3);
  const third = Math.max(when(last ? last.end : 0), second + 0.6);
  // The camera rests on the whole window, the lens on the line that matters.
  const centre: [number, number] = [windowWidth / 2, windowHeight / 2];
  const focus: [number, number] =
    marked.length > 0
      ? [
          left +
            ((indentOf(lines[marked[0]]) + [...lines[marked[0]]].length) / 2) *
              letter,
          (lineAt(marked[0]) + lineAt(marked[marked.length - 1])) / 2,
        ]
      : centre;

  const distance = whole / (2 * Math.sqrt(LENS * aspect));
  const degrees = Math.PI / 180;
  const eye = {
    x:
      centre[0] +
      distance * Math.sin(REST.turn * degrees) * Math.cos(REST.tilt * degrees),
    height:
      distance * Math.cos(REST.turn * degrees) * Math.cos(REST.tilt * degrees),
  };

  return (
    <CameraMove
      size={[windowWidth, windowHeight]}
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
          hold: ((first?.start ?? 0) * 0.6) / speed / SCENE_FPS,
        },
        {
          at: second,
          hold: 0.1 / speed,
          on: [left + firstWidth / 2, lineAt(0) + ROW * 1.2],
          wide: reading,
          turn: 17,
          tilt: 35,
          roll: -3.2,
        },
        {
          at: third,
          on: focus,
          shift: [focus[0] - centre[0], focus[1] - centre[1]],
          wide: whole,
          turn: REST.turn,
          tilt: REST.tilt,
          roll: -0.6,
          sharp: 0.9,
          blur: 0.6,
          light: 1.12,
        },
      ]}
    >
      <Window
        props={props}
        style={style}
        accent={accent}
        width={windowWidth}
        height={windowHeight}
        left={left}
        eye={eye}
      />
    </CameraMove>
  );
}
