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
  type DiffLine,
  type DiffReviewElementId,
  type DiffRow,
  diffReviewFrames,
  diffReviewTimeline,
  indentOf,
  rowsOf,
} from "./timeline";

export type { DiffLine, DiffLineKind, DiffRow } from "./timeline";
export { diffLines } from "./timeline";

/**
 * A code change in a dark room, filmed by Camera Move. The camera starts close on the line that is about to
 * go, the old line is struck, the new ones are typed below it, and the picture comes to rest on the whole
 * change with the new lines lifted off in your accent colour.
 */
export interface DiffReviewProps {
  /** The change, line by line. A string stays as it is, `{ text, kind }` is "removed" or "added". */
  lines?: readonly DiffLine[];
  /** Instead of `lines`: the old text. Together with `after`, the change is worked out line by line. */
  before?: string;
  /** Instead of `lines`: the new text. */
  after?: string;
  /** The path in the header. */
  fileName?: string;
  /** The one colour of the scene: the plus signs and the new lines. */
  accent?: string;
  /** A dark window in a dark room, or a white one in a grey room. */
  theme?: SceneTheme;
  /** Typeface. Load it yourself; JetBrains Mono by default, that one comes along. */
  fontFamily?: string;
  /** Frames (at 30 fps) before the change begins. The window is there from the beginning. */
  delay?: number;
  /** 2 is twice as fast. */
  speed?: number;
  /** Pictures averaged into every rendered frame. More is smoother and slower. */
  samples?: number;
  /** Moves, trims or stretches single parts: "remove:0", "add:0", "add:1" and so on, "lift". */
  timing?: Timing<DiffReviewElementId>;
}

/** Seconds the scene takes, for the length of your composition. */
export const diffReviewSeconds = ({
  delay = 0,
  speed = 1,
  ...content
}: Pick<
  DiffReviewProps,
  "lines" | "before" | "after" | "delay" | "speed"
> = {}) => (delay + diffReviewFrames(content) / speed) / SCENE_FPS;

/* ------------------------------------------------------------------ numbers */

const smooth = (k: number) => k * k * (3 - 2 * k);
const clamp = (k: number) => Math.min(1, Math.max(0, k));

/** The window in pixels. Its height follows the number of lines, its width the longest one. */
const WIDTH_LEAST = 1120;
const HEIGHT_LEAST = 520;
const BAR = 62;
/** The row that says which lines of the file are shown. */
const HUNK = 46;
/** The line at the bottom that sums the change up. */
const FOOT = 46;
const PAD = { x: 34, top: 22, right: 56, bottom: 26 };
const FONT = 30;
const ROW = 50;
/** How wide JetBrains Mono sets a letter, in parts of the font size. */
const ADVANCE = 0.6;
/** The margin: the number in the old file, the number in the new one, the plus or minus sign, the code. */
const NUMBER_GAP = 16;
const SIGN = 18;
const SIGN_GAP = 30;
/** How far a plate reaches beyond its letters. */
const PLATE = 16;
/** Pixels the new lines float above the window: while they are typed, and once they have lifted off. */
const RAISED = 9;
const LIFT = 58;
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
const SIDE = 0.975;
/** How far the camera has gone on at the cut towards the place it would reach after it. */
const LATE = 0.35;
/** Pixels the point a shot rests on keeps from the edge of the plate it lies on. */
const NEAR = 8;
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
  rows: readonly DiffRow[],
  group: { from: number; to: number },
) => {
  const lines = rows.slice(group.from, group.to + 1);
  const inset = Math.min(...lines.map((line) => indentOf(line.text)));
  const longest = Math.max(...lines.map((line) => [...line.text].length));
  const column = left + inset * FONT * ADVANCE;
  const top = BAR + HUNK + PAD.top + group.from * ROW;
  return {
    column,
    x: [
      column - PLATE,
      column + Math.max(longest - inset, 1) * FONT * ADVANCE + PLATE + 4,
    ],
    y: [top, top + lines.length * ROW],
  };
};
/** How far the plate of a group is moved while it floats `lift` high, to be seen in its column and its rows. */
const carried = (
  eye: Eye,
  lift: number,
  left: number,
  rows: readonly DiffRow[],
  group: { from: number; to: number },
) => {
  const box = plateBox(left, rows, group);
  return straighten(
    eye,
    lift,
    box.column,
    eye.y > box.y[0] ? box.y[0] : box.y[1],
  );
};
/** Frames the camera takes for the last part of its arc, and how long after the new lines have landed it is round. */
const AROUND = 44;
const ARRIVES = 6;
/** How much wider than its text the last picture of a square or tall video is. */
const AIR = 1.07;
/** Frames the old code stands before the first stroke when nothing holds the change back. */
const OPENS = 26;
/** Frames the cursor is on, then off, while nothing is typed. */
const BLINK = 12;
/** Frames a sign or a number in the margin takes to appear. */
const APPEAR = 4;

const digitsOf = (count: number) => Math.max(2, String(count).length);

/** The surface of the window. A touch lighter than the helper's, so the lamp has something to light. */
const paper = (style: SceneStyle, theme: SceneTheme) =>
  theme === "light"
    ? {
        page: style.surface.base,
        bar: style.surface.raised,
        plate: "#FFFFFF",
        pit: "#E4E3E0",
        shade: "rgba(20,19,18,.22)",
        lip: "rgba(255,255,255,.9)",
      }
    : {
        page: "#171615",
        bar: "#1E1D1B",
        plate: "#22211F",
        pit: "#0B0B0A",
        shade: "rgba(0,0,0,.85)",
        lip: "rgba(250,248,243,.10)",
      };

/** Lines of one kind that follow each other share a plate. */
const groupsOf = (rows: readonly DiffRow[]) => {
  const groups: { from: number; to: number; kind: DiffRow["kind"] }[] = [];
  rows.forEach((line, i) => {
    const last = groups[groups.length - 1];
    if (last && last.kind === line.kind) last.to = i;
    else groups.push({ from: i, to: i, kind: line.kind });
  });
  return groups;
};

/** What stands in the margin of every row: its number in the old and in the new file, and its place in its kind. */
const marginOf = (rows: readonly DiffRow[]) => {
  let before = 0;
  let after = 0;
  let removed = 0;
  let added = 0;
  return rows.map((line) => {
    if (line.kind === "removed")
      return { old: ++before, now: 0, number: before, nth: removed++ };
    if (line.kind === "added")
      return { old: 0, now: ++after, number: after, nth: added++ };
    return { old: ++before, now: ++after, number: after, nth: 0 };
  });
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

/** Drawn, not typed: the typeface has no true minus, and a drawn sign sits the same in every face. */
const Sign = ({ plus, size = SIGN }: { plus: boolean; size?: number }) => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    width={size}
    height={size}
    fill="none"
    stroke="currentColor"
    strokeWidth={3}
    strokeLinecap="round"
    style={{ display: "block", flex: "none" }}
  >
    <path d={plus ? "M4 12h16M12 4v16" : "M4 12h16"} />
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
  summedUp,
  counted,
}: {
  props: DiffReviewProps;
  style: SceneStyle;
  accent: string;
  width: number;
  height: number;
  /** Where the code begins, in pixels from the left edge of the window. */
  left: number;
  /** The way of the camera, to keep the lifted lines in their rows while it moves. */
  shots: readonly Shot[];
  aspect: number;
  /** Whether the line at the foot is shown: not when the last picture would cut it through its letters. */
  summedUp: boolean;
  /** Pixels between the count in the bar and the right edge of the window, for the last picture to show it. */
  counted: number;
}) => {
  const {
    fileName = "src/connect.ts",
    theme = "dark",
    fontFamily,
    delay = 0,
    speed = 1,
    timing,
  } = props;
  const { durationInFrames } = useSceneConfig();
  const t = Math.max(0, useSceneFrame() - delay) * speed;
  const tl = useTimeline(
    diffReviewTimeline,
    props,
    durationInFrames * speed,
    timing,
  );
  const tone = paper(style, theme);
  const plate = plateOf(accent, tone.plate);
  const eye = eyeAt(shots, aspect, useSceneFrame() / SCENE_FPS);

  const rows = rowsOf(props);
  const margin = marginOf(rows);
  const anyAdded = rows.some((line) => line.kind === "added");
  const landing = anyAdded ? tl.get("lift") : undefined;
  const landed = landing ? landing.progress(t, "show") : 0;
  const risen = landing ? smooth(landing.progress(t)) : 0;
  const closed = landing?.end ?? tl.elements[tl.elements.length - 1]?.end ?? 0;
  // The sum is drawn as the change closes: with the lift, or with the last stroke where nothing is added.
  const summing = landing ? landing.start + 3 : closed - 12;
  const summed = summedUp
    ? smooth(Math.min(1, Math.max(0, (t - summing) / 12)))
    : 0;
  const blink = Math.floor(t / BLINK) % 2 === 0;
  const began = tl.elements.length > 0 && t >= tl.elements[0].start;

  /** How far every row is: a removed one struck, a new one typed. */
  const state = rows.map((line, i) => {
    if (line.kind === "removed") {
      const e = tl.get(`remove:${margin[i].nth}`);
      return {
        gone: smooth(e.progress(t, "strike")),
        shown: [...line.text].length,
        begun: t >= e.start,
        busy: false,
        seen: 1,
      };
    }
    if (line.kind === "added") {
      const e = tl.get(`add:${margin[i].nth}`);
      const indent = indentOf(line.text);
      const keys = [...line.text].length - indent;
      const typing = e.beat("typing");
      if (t < e.start)
        return { gone: 0, shown: 0, begun: false, busy: false, seen: 0 };
      // A key lands on a whole step, the way it does on a keyboard.
      const shown =
        indent +
        Math.min(
          keys,
          Math.floor(((t - e.start) / Math.max(typing, 0.01)) * keys) + 1,
        );
      return {
        gone: 0,
        shown,
        begun: true,
        busy: t < e.start + typing + 2,
        seen: clamp((t - e.start + 1) / APPEAR),
      };
    }
    return {
      gone: 0,
      shown: [...line.text].length,
      begun: false,
      busy: false,
      seen: 1,
    };
  });
  const firstChange = rows.findIndex((line) => line.kind !== "context");
  /** The row the cursor is in: the last new line begun, before that the first line that will change. */
  const typingRow = rows
    .map((line, i) => line.kind === "added" && state[i].begun)
    .lastIndexOf(true);
  const caretRow = typingRow >= 0 ? typingRow : began ? -1 : firstChange;
  const struck = rows.filter(
    (line, i) => line.kind === "removed" && state[i].begun,
  ).length;
  const arrived = rows.filter(
    (line, i) => line.kind === "added" && state[i].begun,
  ).length;
  const firstRemoved = rows.findIndex((line) => line.kind === "removed");
  const firstAdded = rows.findIndex((line) => line.kind === "added");

  const text = (i: number): ReactNode => {
    const line = rows[i];
    const s = state[i];
    const color =
      line.kind === "added"
        ? `color-mix(in srgb, ${plate.ink} ${Math.round(landed * 100)}%, ${style.text.main})`
        : line.kind === "removed"
          ? `color-mix(in srgb, ${style.text.quiet} ${Math.round(s.gone * 100)}%, ${style.text.soft})`
          : style.text.soft;
    const indent = indentOf(line.text);
    return (
      <>
        <span
          style={{
            color,
            opacity: line.kind === "removed" ? 1 - 0.3 * s.gone : 1,
          }}
        >
          {[...line.text].slice(0, s.shown).join("")}
        </span>
        {i === caretRow && landed === 0 ? (
          <Caret on={s.busy || blink} color={style.text.main} />
        ) : null}
        {line.kind === "removed" ? (
          // The stroke grows from the left; the letters under it do not move.
          <span
            style={{
              position: "absolute",
              left: `calc(${indent}ch - 4px)`,
              top: ROW / 2,
              width: `calc(${[...line.text].length - indent}ch + 8px)`,
              height: 2,
              borderRadius: 1,
              background: style.text.soft,
              transformOrigin: "0 50%",
              transform: `scaleX(${s.gone})`,
            }}
          />
        ) : null}
      </>
    );
  };

  const digits = digitsOf(Math.max(...margin.map((m) => m.number), 1));
  const slash = fileName.lastIndexOf("/") + 1;
  // The count moves in from the right edge only as far as it stays clear of the name of the file.
  const inward = Math.min(
    counted,
    Math.max(30, width - (26 + 59 + 28 + [...fileName].length * 12) - 190),
  );
  const removedCount = rows.filter((line) => line.kind === "removed").length;
  const addedCount = rows.filter((line) => line.kind === "added").length;
  const count: CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: 7,
  };
  const number: CSSProperties = {
    width: `${digits}ch`,
    textAlign: "right",
    fontSize: 24,
  };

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
          display: "flex",
          alignItems: "center",
          padding: `0 ${inward}px 0 26px`,
          background: tone.bar,
          borderBottom: `1px solid ${style.line.fine}`,
          fontSize: 20,
          whiteSpace: "pre",
        }}
      >
        <div style={{ display: "flex", gap: 10, marginRight: 28 }}>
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
        <span style={{ color: style.text.quiet }}>
          {fileName.slice(0, slash)}
        </span>
        <span style={{ color: style.text.soft }}>{fileName.slice(slash)}</span>
        {/* The count of the change. Each half appears when its first line does. */}
        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            gap: 20,
            fontWeight: 500,
          }}
        >
          {anyAdded ? (
            <span
              style={{
                ...count,
                color: plate.ink,
                opacity: firstAdded >= 0 ? state[firstAdded].seen : 0,
              }}
            >
              <Sign plus size={15} />
              <span style={{ color: style.text.main }}>
                {Math.max(arrived, 1)}
              </span>
            </span>
          ) : null}
          {removedCount > 0 ? (
            <span
              style={{
                ...count,
                color: style.text.quiet,
                opacity: firstRemoved >= 0 ? state[firstRemoved].gone : 0,
              }}
            >
              <Sign plus={false} size={15} />
              <span style={{ color: style.text.soft }}>
                {Math.max(struck, 1)}
              </span>
            </span>
          ) : null}
        </div>
      </div>
      {/* Which lines of the old and of the new file are shown, the way a patch says it. */}
      <div
        style={{
          height: HUNK,
          boxSizing: "border-box",
          padding: `0 ${PAD.x}px 0 ${left - SIGN_GAP - SIGN}px`,
          lineHeight: `${HUNK - 1}px`,
          borderBottom: `1px solid ${style.line.fine}`,
          color: style.text.quiet,
          fontSize: 20,
          whiteSpace: "pre",
        }}
      >
        {`@@ -1,${rows.length - addedCount} +1,${rows.length - removedCount} @@`}
      </div>
      <div
        style={{
          display: "flex",
          padding: `${PAD.top}px 0 0 ${PAD.x}px`,
        }}
      >
        <div style={{ flex: "none", marginRight: SIGN_GAP }}>
          {rows.map((line, i) => {
            const s = state[i];
            const added = line.kind === "added";
            const removed = line.kind === "removed";
            return (
              <div
                key={i}
                style={{
                  ...row,
                  display: "flex",
                  alignItems: "center",
                  gap: NUMBER_GAP,
                  color: style.text.quiet,
                }}
              >
                <span
                  style={{ ...number, opacity: removed ? 1 - 0.4 * s.gone : 1 }}
                >
                  {margin[i].old || ""}
                </span>
                <span
                  style={{
                    ...number,
                    color:
                      added && landed > 0
                        ? `color-mix(in srgb, ${style.text.main} ${Math.round(landed * 100)}%, ${style.text.quiet})`
                        : style.text.quiet,
                    opacity: s.seen,
                  }}
                >
                  {margin[i].now || ""}
                </span>
                <span
                  style={{
                    width: SIGN,
                    marginLeft: 4,
                    color: added ? plate.ink : style.text.soft,
                    opacity:
                      line.kind === "context" ? 0 : added ? s.seen : s.gone,
                  }}
                >
                  <Sign plus={added} />
                </span>
              </div>
            );
          })}
        </div>
        <div style={{ flex: "none" }}>
          {groupsOf(rows).map((group) => {
            const lines = [];
            for (let i = group.from; i <= group.to; i++) lines.push(i);
            if (group.kind === "context")
              return lines.map((i) => (
                <div key={i} style={row}>
                  {text(i)}
                </div>
              ));
            // A plate is as wide as its longest line from the start, so nothing is laid out again when it shows.
            const inset = Math.min(...lines.map((i) => indentOf(rows[i].text)));
            const longest = Math.max(
              ...lines.map((i) => [...rows[i].text].length),
            );
            const added = group.kind === "added";
            const sunk = Math.max(...lines.map((i) => state[i].gone));
            const there = Math.max(...lines.map((i) => state[i].seen));
            const lift = added ? RAISED * there + (LIFT - RAISED) * risen : 0;
            // A plate nearer to the camera is seen further from the point the camera stands above than the
            // lines that stay on the window. This offset puts the lifted lines back into their column and
            // their row.
            const straight = carried(eye, lift, left, rows, group);
            return (
              <div
                key={group.from}
                {...(added
                  ? { "data-lift": lift, "data-glow": 0.7 * landed }
                  : {})}
                style={{
                  position: "relative",
                  boxSizing: "content-box",
                  width: `${Math.max(longest - inset, 1)}ch`,
                  marginLeft: `calc(${inset}ch - ${PLATE}px)`,
                  padding: `0 ${PLATE + 4}px 0 ${PLATE}px`,
                  borderRadius: SCENE_RADIUS.small,
                  ...(added
                    ? {
                        // A plate of its own from the first key on. It takes the colour when it lifts off.
                        background: `color-mix(in srgb, color-mix(in srgb, ${plate.ground} ${Math.round(landed * 100)}%, ${tone.plate}) ${Math.round(there * 100)}%, transparent)`,
                        transform: `translate(${straight[0].toFixed(3)}px, ${straight[1].toFixed(3)}px)`,
                      }
                    : {
                        // A groove in the window: dark inside, its upper and left wall in shadow, light on the lower lip.
                        background: `color-mix(in srgb, ${tone.pit} ${Math.round(sunk * 100)}%, transparent)`,
                        boxShadow:
                          sunk > 0
                            ? `inset 5px 9px 12px -4px color-mix(in srgb, ${tone.shade} ${Math.round(sunk * 100)}%, transparent), 0 1.5px 0 color-mix(in srgb, ${tone.lip} ${Math.round(sunk * 100)}%, transparent)`
                            : "none",
                      }),
                }}
              >
                {lines.map((i) => (
                  <div
                    key={i}
                    style={{
                      ...row,
                      marginLeft: `${-inset}ch`,
                      ...(added ? { rotate: LEAN } : {}),
                    }}
                  >
                    {text(i)}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
      {/* The change in one line, the way git sums it up: the last thing that happens, once the new lines have lifted. */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: FOOT,
          boxSizing: "border-box",
          display: "flex",
          alignItems: "center",
          // Stands in the column of the signs, so it is in the picture when the camera is near the change.
          padding: `0 30px 0 ${left - SIGN_GAP - SIGN}px`,
          background: tone.bar,
          borderTop: `1px solid ${style.line.fine}`,
          color: style.text.quiet,
          fontSize: 19,
          whiteSpace: "pre",
        }}
      >
        <span
          style={{
            opacity: summed,
            transform: `translateY(${((1 - summed) * 6).toFixed(2)}px)`,
            rotate: LEAN,
          }}
        >
          {"1 file changed"}
          {anyAdded ? (
            <>
              {", "}
              <span style={{ color: style.text.soft }}>{arrived}</span>
              {arrived === 1 ? " insertion(+)" : " insertions(+)"}
            </>
          ) : null}
          {removedCount > 0 ? (
            <>
              {", "}
              <span style={{ color: style.text.soft }}>{struck}</span>
              {struck === 1 ? " deletion(-)" : " deletions(-)"}
            </>
          ) : null}
        </span>
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------- component */

export function DiffReview(props: DiffReviewProps) {
  const {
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
    diffReviewTimeline,
    props,
    durationInFrames * speed,
    timing,
  );

  const rows = rowsOf(props);
  const margin = marginOf(rows);
  const letter = FONT * ADVANCE;
  const digits = digitsOf(Math.max(...margin.map((m) => m.number), 1));
  const left =
    PAD.x + 2 * digits * 24 * ADVANCE + 2 * NUMBER_GAP + 4 + SIGN + SIGN_GAP;
  const lengths = rows.map((line) => [...line.text].length);
  const longest = Math.max(0, ...lengths);
  // A long line makes the window wider instead of being cut off.
  const windowWidth = Math.max(
    WIDTH_LEAST,
    Math.ceil(left + longest * letter + PAD.right),
  );
  const windowHeight = Math.max(
    HEIGHT_LEAST,
    BAR + HUNK + PAD.top + rows.length * ROW + PAD.bottom + FOOT,
  );
  const lineAt = (i: number) => BAR + HUNK + PAD.top + i * ROW + ROW / 2;

  const aspect = width / videoHeight;
  const when = (frame: number) => (delay + frame / speed) / SCENE_FPS;
  const changed = rows.flatMap((line, i) => (line.kind === "context" ? [] : i));
  const added = rows.flatMap((line, i) => (line.kind === "added" ? i : []));
  const firstRow = changed[0] ?? 0;
  const first = tl.elements[0];
  const last = tl.elements[tl.elements.length - 1];
  const firstAdd = added.length > 0 ? tl.get("add:0") : undefined;
  const lastAdd =
    added.length > 0 ? tl.get(`add:${added.length - 1}`) : undefined;

  // Close enough to read single letters, never closer than a tall video can show.
  const near = Math.max(470, 320 * aspect);
  const firstIndent = indentOf(rows[firstRow]?.text ?? "") * letter;
  const firstWidth = (lengths[firstRow] ?? 0) * letter - firstIndent;
  // The line that is about to change fills the picture, as far as a close-up allows.
  const close = Math.min(Math.max(firstWidth * 1.12, near), near * 1.5);
  const start: Omit<Shot, "at"> = {
    on: [
      left + firstIndent + Math.min(firstWidth, close * 0.86) / 2,
      lineAt(firstRow),
    ],
    wide: close,
    shift: [close * -0.07, close * 0.05],
    turn: 21,
    tilt: 38,
    roll: -4,
    light: 1.5,
  };
  // The whole change, old and new lines, wide enough to read every one of them.
  const span = Math.max(0, ...changed.map((i) => lengths[i])) * letter;
  const middle =
    changed.length > 0
      ? (lineAt(changed[0]) + lineAt(changed[changed.length - 1])) / 2
      : windowHeight / 2;
  const reading = Math.max(span * 1.2, 640, 400 * aspect);
  const struckAt = first ? first.start + first.length : 0;
  const typedAt = firstAdd ? firstAdd.start + firstAdd.beat("typing") : 0;
  // The camera rests on the new lines, and what was there before lies behind them.
  const target = added.length > 0 ? added : changed;
  const focus: [number, number] =
    target.length > 0
      ? [
          left +
            (Math.max(...target.map((i) => lengths[i])) * letter) / 2 +
            (Math.min(...target.map((i) => indentOf(rows[i].text))) * letter) /
              2,
          (lineAt(target[0]) + lineAt(target[target.length - 1])) / 2,
        ]
      : [windowWidth / 2, windowHeight / 2];
  // Near the change: from the signs to the end of the new lines, so the plate takes most of the width and
  // every new line is in the picture to its end. A wide video has the other lines in it to their ends too,
  // unless one of them is far longer than the change.
  // A square or tall video shows much more of the window's height, so every line is in sight there: it takes in
  // the numbers in the margin, the signs and the longest line, with some air to the edge. The frame of the
  // window may be cut, the text is not.
  const narrow = aspect < 1.2;
  const plateRight =
    left + Math.max(0, ...target.map((i) => lengths[i])) * letter + PLATE + 26;
  const textRight = left + longest * letter + 24;
  // Several changes in one file: all of them are in the last picture when that does not make it much wider.
  // If it would, the camera ends on the last of them.
  const tops = changed.length > 0 ? lineAt(changed[0]) : 0;
  const ends = changed.length > 0 ? lineAt(changed[changed.length - 1]) : 0;
  const every = (ends - tops + ROW * 3.2) * aspect;
  /** The last picture when its left edge lies at `from`: where the camera looks, how wide it sees, the row of the lens. */
  const frameOf = (from: number) => {
    const to = Math.max(
      plateRight,
      narrow ? textRight : Math.min(textRight, from + 1250),
    );
    const across = Math.max(
      (to - from) * (narrow ? AIR : 1),
      520,
      300 * aspect,
    );
    const fits = every <= Math.min(across * 1.45, windowWidth * 1.02);
    const wide = fits ? Math.max(across, every) : across;
    const seen = wide / aspect;
    let level = focus[1];
    if (!fits && target.length > 0) {
      // The rows of the last change that belong together.
      let k = target.length - 1;
      while (k > 0 && target[k - 1] === target[k] - 1) k--;
      level = (lineAt(target[k]) + lineAt(target[target.length - 1])) / 2;
    }
    const y =
      windowHeight <= seen * 1.04
        ? windowHeight * 0.5
        : Math.min(
            Math.max(
              (fits ? (tops + ends) / 2 : level) - seen * 0.03,
              seen * 0.46,
            ),
            windowHeight - seen * 0.46,
          );
    return { x: (from + to) / 2, y, wide, level };
  };
  type Frame = ReturnType<typeof frameOf>;
  /**
   * The point the last shot rests on, and how high it floats. The camera stands as high above that point as
   * what lies under it, and the lens is sharp there. A floating plate is drawn beside its rows, by as much as
   * `carried` says, and a plate of one line more than half its own height: the point goes with the plate, and
   * the camera looks where it looked.
   */
  const restOn = (f: Frame, wide: number, y: number) => {
    const eye = eyeOf(
      { at: 0, on: [f.x, y], wide, turn: -9, tilt: 20 },
      aspect,
    );
    for (const group of groupsOf(rows)) {
      if (group.kind !== "added") continue;
      const box = plateBox(left, rows, group);
      const by = carried(eye, LIFT, left, rows, group);
      const near = [Math.abs(by[0]) + NEAR, Math.abs(by[1]) + NEAR];
      if (
        focus[0] < box.x[0] - near[0] ||
        focus[0] > box.x[1] + near[0] ||
        f.level < box.y[0] - near[1] ||
        f.level > box.y[1] + near[1]
      )
        continue;
      return {
        on: [
          Math.min(Math.max(focus[0], box.x[0] + NEAR), box.x[1] - NEAR) +
            by[0],
          Math.min(Math.max(f.level, box.y[0] + NEAR), box.y[1] - NEAR) + by[1],
        ] as [number, number],
        raised: LIFT,
      };
    }
    return { on: [focus[0], f.level] as [number, number], raised: 0 };
  };
  /** The last shot. `late` is how far the camera has gone on towards the place it would reach after the cut. */
  const lastOf = (
    f: Frame,
    wide: number,
    y: number,
    late = 0,
  ): Omit<Shot, "at"> => {
    const { on } = restOn(f, wide, y);
    return {
      on,
      shift: [on[0] - f.x, on[1] - y],
      wide: wide * (1 - 0.04 * late),
      turn: -9 - 3 * late,
      tilt: 20,
      roll: 0.4,
      sharp: 0.45,
      blur: 1.35,
      light: 1.4,
    };
  };
  // The edge of the last picture cuts no word in half: the name of the file, the row under it and the line at
  // the foot are in it whole, or not at all.
  const title = [BAR / 2 - 12, BAR / 2 + 12];
  const hunk = [BAR + HUNK / 2 - 11, BAR + HUNK / 2 + 11];
  const foot = [windowHeight - FOOT / 2 - 11, windowHeight - FOOT / 2 + 11];
  const edgesOf = (f: Frame, wide: number, y: number) => {
    const { raised } = restOn(f, wide, y);
    const sights = [0, LATE].map((late) =>
      sightOf(lastOf(f, wide, y, late), aspect, raised),
    );
    const columns = [f.x - wide * 0.42, f.x, f.x + wide * 0.42];
    const upper = sights.flatMap((s) => columns.map((c) => s.down(-1, c)));
    const lower = sights.flatMap((s) => columns.map((c) => s.down(1, c)));
    return {
      sights,
      top: [Math.min(...upper), Math.max(...upper)],
      bottom: [Math.min(...lower), Math.max(...lower)],
    };
  };
  type Edges = ReturnType<typeof edgesOf>;
  const headWhole = (e: Edges) =>
    [title, hunk].every(
      (band) => e.top[1] <= band[0] - EDGE || e.top[0] >= band[1] + EDGE,
    );
  const footIn = (e: Edges) => e.bottom[0] >= foot[1] + EDGE;
  const footOut = (e: Edges) => e.bottom[1] <= foot[0] - EDGE;
  const settle = (f: Frame) => {
    let [wide, y] = [f.wide, f.y];
    let view = edgesOf(f, wide, y);
    if (!headWhole(view) || !(footIn(view) || footOut(view))) {
      // A window that is only a little higher than the picture: the camera stays back until all of it is in.
      let fitted = false;
      for (let more = 1; more < 1.105 && !fitted; more += 0.01) {
        let at = windowHeight / 2;
        for (let i = 0; i < 4; i++)
          at += title[0] - EDGE - edgesOf(f, f.wide * more, at).top[1];
        const spare = edgesOf(f, f.wide * more, at).bottom[0] - foot[1] - EDGE;
        if (spare >= 0) {
          fitted = true;
          wide = f.wide * more;
          y = at - spare / 2;
        }
      }
      // A higher one: the upper edge of the picture goes above the name of the file or below the row under it,
      // whichever is nearer.
      if (!fitted && !headWhole(view)) {
        let [above, below] = [y, y];
        for (let i = 0; i < 4; i++) {
          above += title[0] - EDGE - edgesOf(f, wide, above).top[1];
          below += hunk[1] + EDGE - edgesOf(f, wide, below).top[0];
        }
        y = y - above <= below - y ? above : below;
      }
      view = edgesOf(f, wide, y);
    }
    return { wide, y, view };
  };
  // Near the change: from the numbers in the margin to the end of the new lines, so the plate takes most of the
  // width and every new line is in the picture to its end. A wide video has the other lines in it to their
  // ends too, unless one of them is far longer than the change.
  // A square or tall video shows much more of the window's height, so every line is in sight there, with some
  // air to the edge. The frame of the window may be cut, the text is not.
  let from = narrow ? PAD.x - 26 : PAD.x - 8;
  let frame = frameOf(from);
  let lastShot = settle(frame);
  if (!narrow)
    for (let i = 0; i < 6; i++) {
      // The window is nearest at the lowest row the picture shows, and its left edge leaves the picture there
      // first: the numbers of that row set how far left the picture begins.
      const low = Math.min(
        lineAt(rows.length - 1) + ROW / 2,
        lastShot.view.bottom[0],
      );
      const over =
        Math.max(...lastShot.view.sights.map((s) => s.across(-SIDE, low))) -
        (PAD.x - 4);
      if (over < 0.5) break;
      from -= over * 1.1;
      frame = frameOf(from);
      lastShot = settle(frame);
    }
  focus[1] = frame.level;
  const endWide = lastShot.wide;
  // Cut through its letters by the lower edge, the line at the foot is left out.
  const summedUp = footIn(lastShot.view) || footOut(lastShot.view);
  // The bar is as wide as the window, the last picture is not. The count stands where that picture has it in
  // sight, with some room to the edge.
  const counted =
    lastShot.view.top[1] <= title[0] - EDGE
      ? Math.ceil(
          Math.max(
            30,
            ...lastShot.view.sights.flatMap((s) =>
              title.map((y) => windowWidth - s.across(SIDE, y)),
            ),
          ),
        )
      : 30;
  const rest = lastOf(frame, lastShot.wide, lastShot.y);
  // The way round the change is finished just after the new lines have landed, not before, and little is left after that.
  const end = last ? last.end + ARRIVES : 60;
  const between = lastAdd && added.length > 1;
  /** Keeps a steep view on the window: where the camera looks, so little of the room below or above is seen. */
  const held = (y: number, wide: number) => {
    const view = (wide / aspect) * 1.2;
    return windowHeight <= view
      ? windowHeight * 0.5
      : Math.min(Math.max(y, view * 0.46), windowHeight - view * 0.46);
  };
  // A short change takes less time than the scene has before its lift, and what is left over lies before the
  // first stroke. The camera uses it: it begins further off and takes longer to come in.
  const early = Math.max(0, (first?.start ?? 0) - OPENS);
  const off = Math.min(1, early / 40);
  // The way in is the same one, only slower. A short change lies in the corner of its window, so from further
  // off the camera looks deeper into the window and less from the side: the window and not the room fills
  // the picture.
  const farWide = close * 1.3;
  const lens = start.on as [number, number];
  const deeper = Math.max(
    0,
    Math.min(windowWidth / 2, farWide / 2) - lens[0] - close * 0.07,
  );
  const far: Omit<Shot, "at"> = {
    ...start,
    wide: farWide,
    shift: [
      close * -0.07 - deeper * 0.6 * off,
      close * 0.05 - (farWide / aspect) * 0.12 * off,
    ],
    turn: 27 - 8 * off,
    tilt: 42 - 6 * off,
    roll: -5 + 2 * off,
  };
  const shots: Shot[] = [
    // The same view twice: the camera waits as long as the change does.
    ...(delay > 0 ? [{ ...far, at: 0, hold: 0 }] : []),
    // Towards the line that is about to go, until the stroke is half way through it.
    { ...far, at: when(0), hold: 0 },
    {
      ...start,
      at: when((first?.start ?? 0) + (first?.length ?? 0) * 0.5),
      hold: 0,
    },
    // Round the change in one arc: from the right of it, across the front, to the left.
    {
      // With one new line there is no shot between this one and the last: early enough for the rest of the
      // arc to be a move and not a jump.
      at: when(
        between
          ? Math.max(struckAt, typedAt)
          : Math.min(Math.max(struckAt, typedAt), end - AROUND),
      ),
      hold: 0,
      on: [left + span * 0.45, middle],
      shift: [0, middle - held(middle, reading * 0.92)],
      wide: reading * 0.92,
      turn: 14,
      tilt: 36,
      roll: -2.2,
      light: 1.5,
    },
    ...(lastAdd && between
      ? [
          {
            at: when(
              Math.min(lastAdd.start + lastAdd.beat("typing"), end - AROUND),
            ),
            hold: 0,
            on: [left + span * 0.5, focus[1]] as [number, number],
            shift: [
              0,
              focus[1] - held(focus[1], Math.max(reading, endWide) * 1.06),
            ] as [number, number],
            // Still to the right of the change: the way round it is finished once the new lines have lifted.
            wide: Math.max(reading, endWide) * 1.06,
            turn: 5,
            tilt: 34,
            roll: -0.8,
            light: 1.45,
          },
        ]
      : []),
    { ...rest, at: when(end), hold: 0 },
    // Lies behind the end of the scene, so the camera is still under way at the cut.
    { ...lastOf(frame, lastShot.wide, lastShot.y, 1), at: when(end + 80) },
  ];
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
        summedUp={summedUp}
        counted={counted}
      />
    </CameraMove>
  );
}
