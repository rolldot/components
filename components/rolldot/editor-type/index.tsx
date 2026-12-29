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
const HEIGHT_LEAST = 560;
const BAR = 62;
const STATUS = 46;
const PAD = { x: 36, top: 26, right: 44, bottom: 26 };
const FONT = 30;
const ROW = 50;
/** How wide JetBrains Mono sets a letter, in parts of the font size. */
const ADVANCE = 0.6;
/** Space between the line numbers and the code. */
const GUTTER_GAP = 34;
/** How far the plate of a highlighted line reaches beyond its letters. */
const PLATE = 16;
/** Pixels the highlight floats above the window once it has landed. */
const LIFT = 44;
/** Frames the camera takes from over the finished file to its last place, and how long after the highlight has landed it gets there. */
const INWARD = 42;
const ARRIVES = 6;
/** How much wider than its text the last picture of a square or tall video is. */
const AIR = 1.07;
/** Frames the cursor blinks before the first key when nothing holds the typing back. */
const OPENS = 14;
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
const blend = (a: Rgb, b: Rgb, k: number): Rgb => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];
const css = (colour: Rgb) =>
  `rgb(${colour.map((v) => Math.round(v)).join(", ")})`;
/**
 * The plate of the lines that matter: the surface with a fifth of the accent in it, and the accent as the colour
 * of its text. Where the accent itself would not read on it (a deep blue in the dark, a pale yellow in the light),
 * the text goes towards white or black just far enough to read.
 */
const plateOf = (accent: string, surface: string) => {
  const [own, base] = [rgbOf(accent), rgbOf(surface)];
  if (!own || !base)
    return {
      ground: `color-mix(in srgb, ${accent} 20%, ${surface})`,
      ink: accent,
    };
  const ground = blend(base, own, 0.2);
  const towards: Rgb = luminance(ground) < 0.2 ? [255, 255, 255] : [0, 0, 0];
  let ink = own;
  for (let k = 0; k <= 1 && contrast(ink, ground) < READS; k += 0.04)
    ink = blend(own, towards, k);
  if (contrast(ink, ground) < READS) ink = towards;
  return { ground: css(ground), ink: css(ink) };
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
 * The camera of a shot, set up the way Camera Move sets it up, to tell where the edges of its picture lie on the
 * window. `across(k, y)` is the x at which the picture is k of its half width from the middle at the height y:
 * -1 is its left edge, 1 its right one. `down(k, x)` is the same for the upper and the lower edge in the column x.
 * `raised` is how high above the window the point floats that the camera looks at.
 */
const sightOf = (shot: Omit<Shot, "at">, aspect: number, raised = 0) => {
  const on = Array.isArray(shot.on) ? (shot.on as [number, number]) : [0, 0];
  const shift = shot.shift ?? [0, 0];
  const [ax, ay] = [on[0] - shift[0], on[1] - shift[1]];
  const [turn, tilt, roll] = [
    shot.turn ?? 0,
    shot.tilt ?? 0,
    shot.roll ?? 0,
  ].map((degrees) => (degrees * Math.PI) / 180);
  const distance = (shot.wide ?? 0) / (2 * Math.sqrt(LENS * aspect));
  // From the point the camera looks at to the camera. Up is up here, while the y of the window runs down.
  const e = [
    distance * Math.sin(turn) * Math.cos(tilt),
    -distance * Math.sin(tilt),
    distance * Math.cos(turn) * Math.cos(tilt),
  ];
  const f = e.map((v) => -v / distance);
  const flat = Math.hypot(f[0], f[2]);
  const r0 = [-f[2] / flat, 0, f[0] / flat];
  const u0 = [
    r0[1] * f[2] - r0[2] * f[1],
    r0[2] * f[0] - r0[0] * f[2],
    r0[0] * f[1] - r0[1] * f[0],
  ];
  const [c, s] = [Math.cos(roll), Math.sin(roll)];
  const r = r0.map((v, i) => v * c + u0[i] * s);
  const u = u0.map((v, i) => v * c - r0[i] * s);
  const [halfWidth, halfHeight] = [
    Math.sqrt(LENS * aspect),
    Math.sqrt(LENS / aspect),
  ];
  const z = -raised - e[2];
  return {
    across: (k: number, y: number) => {
      const w = ay - y - e[1];
      const g = k * halfWidth;
      return (
        ax +
        e[0] +
        (g * (w * f[1] + z * f[2]) - (w * r[1] + z * r[2])) / (r[0] - g * f[0])
      );
    },
    down: (k: number, x: number) => {
      const b = x - ax - e[0];
      const g = k * halfHeight;
      const w =
        (-g * (b * f[0] + z * f[2]) - (b * u[0] + z * u[2])) /
        (u[1] + g * f[1]);
      return ay - e[1] - w;
    },
  };
};
/** Pixels of the window between a word and the edge of the last picture, and how near to that edge a word may stand, in parts of the half picture. */
const EDGE = 10;
const SIDE = 0.95;
/** How near to the left or right edge of the last picture a number of a line or a plate may stand, in parts of the half picture. */
const CLOSE = 0.975;
/** How far the camera has gone on at the cut towards the place it would reach after it. */
const LATE = 0.35;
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
/** The plate of a group of lines as it lies on the window, before anything carries it. */
const plateBox = (
  left: number,
  lines: readonly string[],
  group: { from: number; to: number },
) => {
  const own = lines.slice(group.from, group.to + 1);
  const inset = Math.min(...own.map(indentOf));
  const longest = Math.max(...own.map((line) => [...line].length));
  const column = left + inset * FONT * ADVANCE;
  const top = BAR + PAD.top + group.from * ROW;
  return {
    column,
    x: [
      column - PLATE,
      column + Math.max(longest - inset, 1) * FONT * ADVANCE + PLATE + 4,
    ],
    y: [top, top + own.length * ROW],
  };
};
/** How far the plate of a group is moved while it floats `lift` high, to be seen in its column and its rows. */
const carried = (
  eye: Eye,
  lift: number,
  left: number,
  lines: readonly string[],
  group: { from: number; to: number },
) => {
  const box = plateBox(left, lines, group);
  return straighten(eye, lift, box.column, (box.y[0] + box.y[1]) / 2);
};
/** Pixels the point a shot rests on keeps from the edge of the plate it lies on. */
const NEAR = 8;

const digitsOf = (count: number) => Math.max(2, String(count).length);

/** What the status bar calls the language, from the ending of the file name. */
const LANGUAGES: Record<string, string> = {
  ts: "TypeScript",
  tsx: "TypeScript JSX",
  js: "JavaScript",
  jsx: "JavaScript JSX",
  mjs: "JavaScript",
  json: "JSON",
  py: "Python",
  rb: "Ruby",
  go: "Go",
  rs: "Rust",
  java: "Java",
  kt: "Kotlin",
  swift: "Swift",
  php: "PHP",
  css: "CSS",
  html: "HTML",
  md: "Markdown",
  sql: "SQL",
  sh: "Shell",
  yml: "YAML",
  yaml: "YAML",
  toml: "TOML",
  vue: "Vue",
  svelte: "Svelte",
};
const languageOf = (fileName: string) =>
  LANGUAGES[/\.([a-z0-9]+)$/i.exec(fileName)?.[1].toLowerCase() ?? ""];

/** The surface of the window. A touch lighter than the helper's, so the lamp has something to light. */
const paper = (style: SceneStyle, theme: SceneTheme) =>
  theme === "light"
    ? {
        page: style.surface.base,
        bar: style.surface.raised,
        band: "rgba(20,19,18,.045)",
      }
    : { page: "#171615", bar: "#1E1D1B", band: "rgba(250,248,243,.045)" };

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
  shots,
  aspect,
  status,
}: {
  props: EditorTypeProps;
  style: SceneStyle;
  accent: string;
  width: number;
  height: number;
  /** Where the code begins, in pixels from the left edge of the window. */
  left: number;
  /** The way of the camera, to keep the lifted lines in their rows while it moves. */
  shots: readonly Shot[];
  aspect: number;
  /** Where the status bar begins and ends what it says, and the frames in which it goes blank, if it does. */
  status: { left: number; right: number; leaves?: number[] };
}) => {
  const {
    code = DEFAULT_CODE,
    fileName = "publish.ts",
    highlight = DEFAULT_HIGHLIGHT,
    theme = "dark",
    fontFamily,
    delay = 0,
    speed = 1,
    timing,
  } = props;
  const { durationInFrames } = useSceneConfig();
  const frame = useSceneFrame();
  const t = Math.max(0, frame - delay) * speed;
  const eye = eyeAt(shots, aspect, frame / SCENE_FPS);
  const tl = useTimeline(
    editorTypeTimeline,
    props,
    durationInFrames * speed,
    timing,
  );
  const tone = paper(style, theme);
  const plate = plateOf(accent, style.surface.raised);

  const lines = linesOf(code);
  const pieces = piecesOf(code);
  const marked = highlightOf(highlight, lines.length);
  const landing = marked.length > 0 ? tl.get("highlight") : undefined;
  const landed = landing ? landing.progress(t, "show") : 0;
  const lift = landing ? LIFT * smooth(landing.progress(t)) : 0;
  const blink = Math.floor(t / BLINK) % 2 === 0;
  const said = status.leaves
    ? 1 -
      smooth(
        Math.min(
          1,
          Math.max(
            0,
            (t - status.leaves[0]) / (status.leaves[1] - status.leaves[0]),
          ),
        ),
      )
    : 1;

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
  const lastLine = lines.length > 0 ? tl.get(`line:${lines.length - 1}`) : null;
  /** The file is written to the end: the dot on the tab turns back into the cross. */
  const saved = lastLine
    ? t >= lastLine.start + lastLine.beat("typing") + 5
    : true;
  /** As the lines that matter lift, the others step back. */
  const aside = landing ? 0.36 * smooth(landing.progress(t)) : 0;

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
                ? `color-mix(in srgb, ${plate.ink} ${Math.round(on * 100)}%, ${color})`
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
  const indents = lines.map(indentOf).filter((n) => n > 0);
  const tab = indents.length > 0 ? Math.min(...indents) : 0;
  const language = languageOf(fileName);
  const quiet: CSSProperties = { color: style.text.quiet };

  return (
    <div
      style={{
        position: "relative",
        width,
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
            background: tone.page,
            color: style.text.soft,
            fontSize: 20,
            whiteSpace: "pre",
          }}
        >
          {fileName}
          {/* Not saved yet: a dot. Written to the end: the cross is back. */}
          <span
            style={{
              position: "relative",
              display: "flex",
              color: style.text.quiet,
            }}
          >
            <span style={{ display: "flex", opacity: saved ? 1 : 0 }}>
              <Close />
            </span>
            <span
              style={{
                position: "absolute",
                left: 3,
                top: 3,
                width: 9,
                height: 9,
                borderRadius: SCENE_RADIUS.pill,
                background: style.text.soft,
                opacity: saved ? 0 : 1,
              }}
            />
          </span>
        </div>
      </div>
      <div
        style={{
          position: "relative",
          display: "flex",
          padding: `${PAD.top}px 0 0 ${PAD.x}px`,
        }}
      >
        {/* The line the cursor is in, from edge to edge. */}
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: PAD.top + current * ROW,
            height: ROW,
            background: tone.band,
            opacity: 1 - landed,
          }}
        />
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
                      ? style.text.main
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
                <div key={i} style={{ ...row, opacity: 1 - aside }}>
                  {text(i)}
                </div>
              ));
            // The plate is as wide as its longest line from the start, so nothing is laid out again when it lifts.
            const inset = Math.min(...rows.map((i) => indentOf(lines[i])));
            const longest = Math.max(...rows.map((i) => [...lines[i]].length));
            // A plate nearer to the camera is seen further from the point the camera stands above than the
            // lines that stay on the window. This offset puts the lifted lines back into their column and
            // their row.
            const straight = carried(eye, lift, left, lines, group);
            return (
              <div
                key={group.from}
                data-lift={lift}
                data-glow={0.8 * landed}
                style={{
                  position: "relative",
                  boxSizing: "content-box",
                  width: `${Math.max(longest - inset, 1)}ch`,
                  marginLeft: `calc(${inset}ch - ${PLATE}px)`,
                  padding: `0 ${PLATE + 4}px 0 ${PLATE}px`,
                  borderRadius: SCENE_RADIUS.small,
                  background:
                    landed > 0
                      ? `color-mix(in srgb, ${plate.ground} ${Math.round(landed * 100)}%, transparent)`
                      : "transparent",
                  transform: `translate(${straight[0].toFixed(3)}px, ${straight[1].toFixed(3)}px)`,
                }}
              >
                {rows.map((i) => (
                  <div
                    key={i}
                    style={{ ...row, marginLeft: `${-inset}ch`, rotate: LEAN }}
                  >
                    {text(i)}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
      {/* Where the cursor stands, and what kind of file this is. */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: STATUS,
          boxSizing: "border-box",
          display: "flex",
          alignItems: "center",
          gap: 34,
          padding: `0 ${status.right}px 0 ${status.left}px`,
          background: tone.bar,
          borderTop: `1px solid ${style.line.fine}`,
          color: style.text.soft,
          fontSize: 19,
          whiteSpace: "pre",
        }}
      >
        <span style={{ opacity: said }}>
          <span style={quiet}>Ln </span>
          {current + 1}
          <span style={quiet}>, Col </span>
          {typed[current] ? typed[current].shown + 1 : 1}
        </span>
        {/* Only what the file itself says: no indent, no "Spaces"; an ending nobody knows, no language. */}
        <span style={{ ...quiet, marginLeft: "auto", opacity: said }}>
          {tab > 0 ? `Spaces: ${tab}` : ""}
        </span>
        {language ? <span style={{ opacity: said }}>{language}</span> : null}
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
    BAR + PAD.top + lines.length * ROW + PAD.bottom + STATUS,
  );
  const lineAt = (i: number) => BAR + PAD.top + i * ROW + ROW / 2;
  const widthOf = (i: number) =>
    Math.min(
      [...(lines[i] ?? "")].length * letter,
      windowWidth - PAD.right - left,
    );

  const aspect = width / videoHeight;
  const when = (frame: number) => (delay + frame / speed) / SCENE_FPS;
  const first = lines.length > 0 ? tl.get("line:0") : undefined;
  const count = lines.length;

  // Close enough to read single letters, never closer than a tall video can show.
  const near = Math.max(300, 190 * aspect);
  const start: Omit<Shot, "at"> = {
    on: [left + letter, lineAt(0)],
    wide: near,
    // Leaves room on the right, where the line is about to appear. The line stands below the middle, so the bar and the tab fill what is above it.
    shift: [near * -0.2, near * 0.05],
    turn: -18,
    tilt: -40,
    roll: 3.4,
    light: 1.5,
  };
  // Where the camera ends: on the lines that matter, with all of their text in the picture. In a wide video the
  // other lines are in it to their ends too, unless one of them is far longer than the rest. A square or tall
  // video shows much more of the window's height, so every line is in sight there: the distance is set by the
  // longest of them, with some air to the edge. The frame of the window may be cut, the text is not.
  const rows = marked.length > 0 ? marked : [Math.max(0, count - 1)];
  const reach = (i: number) => left + [...(lines[i] ?? "")].length * letter;
  const plateRight = Math.max(...rows.map(reach)) + PLATE + 30;
  const textRight = left + longest * letter + 24;
  const narrow = aspect < 1.2;
  const endWide = Math.min(
    Math.max(
      narrow ? Math.max(plateRight, textRight) * AIR : plateRight,
      narrow ? 0 : Math.min(textRight, 1250),
      520,
      300 * aspect,
    ),
    windowWidth * (narrow ? AIR : 1.03),
  );
  const seen = endWide / aspect;
  /** Where the camera looks when the lens is on this height: the middle of a short file, along with the line in a long one. */
  const level = (y: number) =>
    windowHeight <= seen * 1.04
      ? windowHeight * 0.5
      : Math.min(Math.max(y, seen * 0.46), windowHeight - seen * 0.46);
  /** The camera stays over the window, the lens goes to the line that is typed. */
  const over = (
    i: number,
    k: number,
  ): Pick<Shot, "on" | "shift" | "wide" | "turn" | "tilt" | "roll"> => {
    const on: [number, number] = [left + widthOf(i) * 0.5, lineAt(i)];
    // Wide enough for the line that is typed, as far as that does not take the nearness away.
    const even = near * (1 - k) + endWide * 0.94 * k;
    const needs = Math.min(left + widthOf(i) + 50, endWide);
    const wide = Math.max(even, Math.min(needs, even * 1.6));
    const fits = wide >= needs;
    const view = wide / aspect;
    // The line that is typed stands below the middle of the picture: above it what is written already, below
    // it little of the page that is still empty.
    const low = Math.min(
      Math.max(lineAt(i) - view * 0.2, view * 0.36),
      Math.max(windowHeight - view * 0.46, windowHeight * 0.5),
    );
    // From the first line towards the place of the last shot, as the file fills.
    const aim = [fits ? wide / 2 - 8 : left + widthOf(i) / 2 - 4, low];
    return {
      on,
      shift: [on[0] - aim[0], on[1] - aim[1]],
      wide,
      // From above the first line down to just below the last: the camera sinks as the file grows.
      turn: -18 * (1 - k) + -13 * k,
      tilt: -40 * (1 - k) + 10 * k,
      roll: 3.4 * (1 - k) + 1.6 * k,
    };
  };
  const firstTyped = first ? first.start + first.beat("typing") : 0;
  const lastTyped =
    count > 0
      ? tl.get(`line:${count - 1}`).start +
        tl.get(`line:${count - 1}`).beat("typing")
      : 0;
  const middle = Math.floor(count / 2);
  // A short file is typed in less time than the scene has before its highlight, and what is left over lies
  // before the first key. The camera uses it: it begins further off and comes in on the cursor.
  const early = Math.max(0, (first?.start ?? 0) - OPENS);
  const off = Math.min(1, early / 37);
  const farWide = near * (1 + 0.8 * off);
  // From further off the camera looks deeper into the window, so the window and not the room fills the picture.
  const deeper = (at: number, middle: number, half: number) =>
    at + (Math.max(at, Math.min(middle, half)) - at) * off;
  const far: Omit<Shot, "at"> = {
    ...start,
    wide: farWide,
    shift: [
      left +
        letter -
        deeper(left + letter + near * 0.2, windowWidth / 2, farWide / 2),
      lineAt(0) -
        deeper(lineAt(0) - near * 0.05, windowHeight / 2, farWide / aspect / 2),
    ],
    turn: -18 - 6 * off,
    tilt: -40 - 4 * off,
    roll: 3.4 + 1.6 * off,
  };
  const shots: Shot[] = [
    // The same view twice: the camera waits as long as the keys do.
    ...(delay > 0 ? [{ ...far, at: 0, hold: 0 }] : []),
    ...(off > 0
      ? [
          { ...far, at: when(0), hold: 0 },
          { ...start, at: when((first?.start ?? 0) - 2), hold: 0 },
        ]
      : [
          {
            ...start,
            at: when(0),
            hold: ((first?.start ?? 0) * 0.6) / speed / SCENE_FPS,
          },
        ]),
    {
      at: when(firstTyped),
      hold: 0,
      ...over(0, 0.3),
      sharp: 0.4,
      blur: 1.3,
      light: 1.5,
    },
  ];
  if (count > 2)
    shots.push({
      at: when(tl.get(`line:${middle}`).start + 2),
      hold: 0,
      ...over(middle, 0.78),
      sharp: 0.4,
      blur: 1.3,
      light: 1.45,
    });
  // The camera reaches its last place just after the highlight has landed, not before, and little is left after that.
  const landing = marked.length > 0 ? tl.get("highlight") : undefined;
  const end = landing ? landing.end + ARRIVES : lastTyped + 14;
  // The camera stays near, the lens on the lines that matter.
  const focus: [number, number] =
    marked.length > 0
      ? [
          left +
            ((indentOf(lines[marked[0]]) + [...lines[marked[0]]].length) / 2) *
              letter,
          (lineAt(marked[0]) + lineAt(marked[marked.length - 1])) / 2,
        ]
      : [windowWidth / 2, lineAt(Math.max(0, count - 1))];
  // In a square or tall video the picture reaches further down, where the window comes nearer and its left
  // edge leaves the picture first: the camera looks a little further left there. `leftward` is how much further
  // left it looks for the numbers of the lines.
  let leftward = 0;
  const lastX = (wide: number) =>
    wide / 2 - 8 - (narrow ? wide * 0.025 : 0) - leftward;
  /**
   * The point the last shot rests on, and how high it floats. The camera stands as high above that point as
   * what lies under it, and the lens is sharp there. A floating plate is drawn beside its rows, by as much as
   * `carried` says, and a plate of one line by nearly half its own height: the point goes with the plate, and
   * the camera looks where it looked.
   */
  const restOn = (wide: number, y: number) => {
    const eye = eyeOf(
      { at: 0, on: [lastX(wide), y], wide, turn: -5, tilt: 24 },
      aspect,
    );
    for (const group of groupsOf(count, marked)) {
      if (!group.marked) continue;
      const box = plateBox(left, lines, group);
      const by = carried(eye, LIFT, left, lines, group);
      const near = [Math.abs(by[0]) + NEAR, Math.abs(by[1]) + NEAR];
      if (
        focus[0] < box.x[0] - near[0] ||
        focus[0] > box.x[1] + near[0] ||
        focus[1] < box.y[0] - near[1] ||
        focus[1] > box.y[1] + near[1]
      )
        continue;
      return {
        on: [
          Math.min(Math.max(focus[0], box.x[0] + NEAR), box.x[1] - NEAR) +
            by[0],
          Math.min(Math.max(focus[1], box.y[0] + NEAR), box.y[1] - NEAR) +
            by[1],
        ] as [number, number],
        raised: LIFT,
      };
    }
    return { on: focus, raised: 0 };
  };
  /** The last shot. `late` is how far the camera has gone on towards the place it would reach after the cut. */
  const lastOf = (wide: number, y: number, late = 0): Omit<Shot, "at"> => {
    const x = lastX(wide);
    const { on } = restOn(wide, y);
    return {
      on,
      shift: [on[0] - x, on[1] - y],
      wide: wide * (1 - 0.05 * late),
      turn: -5 + 2 * late,
      tilt: 24 + late,
      roll: 0.6,
      sharp: 0.5,
      blur: 1.3,
      light: 1.4,
    };
  };
  // The edge of the last picture cuts no word in half: the name on the tab and the status bar are in it whole,
  // or not at all.
  const tab = [BAR / 2 - 13, BAR / 2 + 13];
  const bar = [windowHeight - STATUS / 2 - 11, windowHeight - STATUS / 2 + 11];
  const edgesOf = (wide: number, y: number) => {
    const { raised } = restOn(wide, y);
    const sights = [0, LATE].map((late) =>
      sightOf(lastOf(wide, y, late), aspect, raised),
    );
    const x = lastX(wide);
    const columns = [x - wide * 0.42, x, x + wide * 0.42];
    const tops = sights.flatMap((s) => columns.map((c) => s.down(-1, c)));
    const bottoms = sights.flatMap((s) => columns.map((c) => s.down(1, c)));
    return {
      sights,
      top: [Math.min(...tops), Math.max(...tops)],
      bottom: [Math.min(...bottoms), Math.max(...bottoms)],
    };
  };
  type Edges = ReturnType<typeof edgesOf>;
  const tabWhole = (e: Edges) =>
    e.top[1] <= tab[0] - EDGE || e.top[0] >= tab[1] + EDGE;
  const barIn = (e: Edges) => e.bottom[0] >= bar[1] + EDGE;
  const barOut = (e: Edges) => e.bottom[1] <= bar[0] - EDGE;
  const settle = (base: number) => {
    let wide = base;
    let y = level(focus[1]) * 0.7 + focus[1] * 0.3;
    let view = edgesOf(wide, y);
    if (!tabWhole(view) || !(barIn(view) || barOut(view))) {
      // A window that is only a little higher than the picture: the camera stays back until all of it is in.
      let fitted = false;
      for (let more = 1; more < 1.105 && !fitted; more += 0.01) {
        let at = windowHeight / 2;
        for (let i = 0; i < 4; i++)
          at += tab[0] - EDGE - edgesOf(base * more, at).top[1];
        const spare = edgesOf(base * more, at).bottom[0] - bar[1] - EDGE;
        if (spare >= 0) {
          fitted = true;
          wide = base * more;
          y = at - spare / 2;
        }
      }
      // A higher one: the upper edge of the picture goes above the tab or below it, whichever is nearer.
      if (!fitted && !tabWhole(view)) {
        let [above, below] = [y, y];
        for (let i = 0; i < 4; i++) {
          above += tab[0] - EDGE - edgesOf(wide, above).top[1];
          below += tab[1] + EDGE - edgesOf(wide, below).top[0];
        }
        y = y - above <= below - y ? above : below;
      }
      view = edgesOf(wide, y);
    }
    return { wide, y, view };
  };
  let last = settle(endWide);
  // The window is nearest at the lowest row the picture shows, and the picture is narrowest there. The numbers
  // of the lines are in it whole on the left and the plates on the right: the camera looks further left or
  // stays further back until they are.
  for (let i = 0, base = endWide; i < 6; i++) {
    const { sights, top, bottom } = last.view;
    const within = (y: number) => Math.min(Math.max(y, top[1]), bottom[0]);
    let [cutLeft, cutRight] = [0, 0];
    for (let r = 0; r < count; r++) {
      if (lineAt(r) < top[1] || lineAt(r) > bottom[0]) continue;
      const number =
        PAD.x + (digitsOf(count) - String(r + 1).length) * letter - 4;
      const low = within(lineAt(r) + ROW / 2);
      cutLeft = Math.max(
        cutLeft,
        ...sights.map((s) => s.across(-CLOSE, low) - number),
      );
    }
    // A plate floats nearer to the camera than the window, so it is seen larger than it is drawn: its right
    // end is taken where the camera sees it.
    const { raised } = restOn(last.wide, last.y);
    for (const group of groupsOf(count, marked)) {
      const box = plateBox(left, lines, group);
      if (!group.marked || box.y[0] < top[1] || box.y[1] > bottom[0]) continue;
      [0, LATE].forEach((late, k) => {
        const eye = eyeOf(
          { ...lastOf(last.wide, last.y, late), at: 0 },
          aspect,
        );
        const by = carried(eye, LIFT, left, lines, group);
        const high = eye.height + raised;
        const larger = high / Math.max(high - LIFT, 1);
        const end = [
          eye.x + (box.x[1] + by[0] - eye.x) * larger,
          eye.y + (box.y[1] + by[1] - eye.y) * larger,
        ];
        cutRight = Math.max(
          cutRight,
          end[0] + 4 - sights[k].across(CLOSE, end[1]),
        );
      });
    }
    if (cutLeft < 0.5 && cutRight < 0.5) break;
    base = Math.min(base + (cutLeft + cutRight) * 1.1, endWide * 1.15);
    leftward += ((cutLeft - cutRight) / 2) * 1.1;
    last = settle(base);
  }
  const { wide: lastWide, y: lastY, view } = last;
  // The status bar is as wide as the window, the last picture is not. What the bar says stands where that
  // picture has it in sight, with some room to the edge. A bar that the lower edge would cut through its
  // letters goes blank on the way in.
  const told = barIn(view);
  const sides = told
    ? view.sights.flatMap((s) =>
        bar.map((y) => [s.across(-SIDE, y), s.across(SIDE, y)]),
      )
    : [];
  const status = {
    left: Math.ceil(Math.max(30, ...sides.map((side) => side[0]))),
    right: Math.ceil(
      Math.max(26, ...sides.map((side) => windowWidth - side[1])),
    ),
    leaves: told || barOut(view) ? undefined : [end - INWARD, end - INWARD / 2],
  };
  if (count > 1)
    shots.push({
      // Early enough for the way in to be a move and not a jump.
      at: when(Math.min(lastTyped, end - INWARD)),
      hold: 0,
      ...over(count - 1, 1),
      // A step back, before the last shot goes in on the lines that matter.
      wide: lastWide * 1.12,
      sharp: 0.4,
      blur: 1.3,
      light: 1.4,
    });
  const rest = lastOf(lastWide, lastY);
  shots.push(
    { ...rest, at: when(end), hold: 0 },
    // Lies behind the end of the scene, so the camera is still under way at the cut.
    { ...lastOf(lastWide, lastY, 1), at: when(end + 80) },
  );
  // Every shot needs a time of its own, also when a timing override squeezes the run.
  for (let i = 1; i < shots.length; i++)
    shots[i].at = Math.max(shots[i].at, shots[i - 1].at + 0.2);

  return (
    <CameraMove
      size={[windowWidth, windowHeight]}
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
        width={windowWidth}
        height={windowHeight}
        left={left}
        shots={shots}
        aspect={aspect}
        status={status}
      />
    </CameraMove>
  );
}
