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
const PAD = { x: 40, top: 34, right: 56, bottom: 40 };
const FONT = 30;
const ROW = 50;
/** How wide JetBrains Mono sets a letter, in parts of the font size. */
const ADVANCE = 0.6;
/** The margin: line number, a gap, the plus or minus sign, a gap, the code. */
const NUMBER_GAP = 22;
const SIGN = 18;
const SIGN_GAP = 32;
/** How far a plate reaches beyond its letters. */
const PLATE = 16;
/** Pixels the new lines float above the window once they have landed. */
const LIFT = 26;
/** The last shot: how far the camera stands to the side and below, in degrees. */
const REST = { turn: 5, tilt: 14 };
/** The lens of Camera Move: it sees `wide` pixels from `wide / (2 * Math.sqrt(LENS * aspect))` pixels away. */
const LENS = 0.12764;
/** Frames the cursor is on, then off, while nothing is typed. */
const BLINK = 12;
/** Frames a sign or a number in the margin takes to appear. */
const APPEAR = 4;

const digitsOf = (count: number) => Math.max(2, String(count).length);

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

/** What stands in the margin of every row: its number in the old or the new file, and its place in its kind. */
const marginOf = (rows: readonly DiffRow[]) => {
  let before = 0;
  let after = 0;
  let removed = 0;
  let added = 0;
  return rows.map((line) => {
    if (line.kind === "removed") return { number: ++before, nth: removed++ };
    if (line.kind === "added") return { number: ++after, nth: added++ };
    before++;
    return { number: ++after, nth: 0 };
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
  eye,
}: {
  props: DiffReviewProps;
  style: SceneStyle;
  accent: string;
  width: number;
  height: number;
  /** Where the code begins, in pixels from the left edge of the window. */
  left: number;
  /** Where the camera rests in the end: the point of the window it stands above, and how high. */
  eye: { x: number; height: number };
}) => {
  const {
    fileName = "src/connect.ts",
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

  const rows = rowsOf(props);
  const margin = marginOf(rows);
  const anyAdded = rows.some((line) => line.kind === "added");
  const landing = anyAdded ? tl.get("lift") : undefined;
  const landed = landing ? landing.progress(t, "show") : 0;
  const lift = landing ? LIFT * smooth(landing.progress(t)) : 0;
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
        ? `color-mix(in srgb, ${accent} ${Math.round(landed * 100)}%, ${style.text.main})`
        : line.kind === "removed"
          ? `color-mix(in srgb, ${style.text.quiet} ${Math.round(s.gone * 100)}%, ${style.text.soft})`
          : style.text.soft;
    const indent = indentOf(line.text);
    return (
      <>
        <span style={{ color }}>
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
  const removedCount = rows.filter((line) => line.kind === "removed").length;
  const count: CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: 7,
  };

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
          display: "flex",
          alignItems: "center",
          padding: "0 30px 0 26px",
          background: style.surface.raised,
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
                color: accent,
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
            return (
              <div
                key={i}
                style={{ ...row, display: "flex", alignItems: "center" }}
              >
                <span
                  style={{
                    width: `${digits}ch`,
                    marginRight: NUMBER_GAP,
                    textAlign: "right",
                    color:
                      added && landed > 0
                        ? `color-mix(in srgb, ${style.text.main} ${Math.round(landed * 100)}%, ${style.text.quiet})`
                        : style.text.quiet,
                    opacity:
                      line.kind === "removed" ? 1 - 0.45 * s.gone : s.seen,
                  }}
                >
                  {margin[i].number}
                </span>
                <span
                  style={{
                    width: SIGN,
                    color: added ? accent : style.text.soft,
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
            // A plate nearer to the camera is seen further from the point the camera stands above than the
            // lines that stay on the window: its indent would look too small. This offset puts the first
            // letter of the lifted lines back into its column, as the last shot sees it.
            const column = left + inset * FONT * ADVANCE;
            const straight =
              (lift * (eye.x - column)) / Math.max(eye.height - lift, 1);
            return (
              <div
                key={group.from}
                {...(added
                  ? { "data-lift": lift, "data-glow": 0.42 * landed }
                  : {})}
                style={{
                  position: "relative",
                  boxSizing: "content-box",
                  width: `${Math.max(longest - inset, 1)}ch`,
                  marginLeft: `calc(${inset}ch - ${PLATE}px)`,
                  padding: `0 ${PLATE + 4}px 0 ${PLATE}px`,
                  borderRadius: SCENE_RADIUS.small,
                  background: added
                    ? landed > 0
                      ? `color-mix(in srgb, color-mix(in srgb, ${accent} 15%, ${style.surface.raised}) ${Math.round(landed * 100)}%, transparent)`
                      : "transparent"
                    : sunk > 0
                      ? `color-mix(in srgb, ${style.surface.sunken} ${Math.round(sunk * 100)}%, transparent)`
                      : "transparent",
                  ...(added
                    ? { transform: `translateX(${straight.toFixed(3)}px)` }
                    : {}),
                }}
              >
                {lines.map((i) => (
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
  const left = PAD.x + digits * letter + NUMBER_GAP + SIGN + SIGN_GAP;
  const lengths = rows.map((line) => [...line.text].length);
  const longest = Math.max(0, ...lengths);
  // A long line makes the window wider instead of being cut off.
  const windowWidth = Math.max(
    WIDTH_LEAST,
    Math.ceil(left + longest * letter + PAD.right),
  );
  const windowHeight = Math.max(
    HEIGHT_LEAST,
    BAR + PAD.top + rows.length * ROW + PAD.bottom,
  );
  const lineAt = (i: number) => BAR + PAD.top + i * ROW + ROW / 2;

  const aspect = width / videoHeight;
  const when = (frame: number) => (delay + frame / speed) / SCENE_FPS;
  const changed = rows.flatMap((line, i) => (line.kind === "context" ? [] : i));
  const added = rows.flatMap((line, i) => (line.kind === "added" ? i : []));
  const firstRow = changed[0] ?? 0;
  const first = tl.elements[0];
  const last = tl.elements[tl.elements.length - 1];
  const firstAdd = added.length > 0 ? tl.get("add:0") : undefined;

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
    turn: 20,
    tilt: 38,
    roll: -4,
    light: 1.25,
  };
  // The whole change, old and new lines, wide enough to read every one of them.
  const span = Math.max(0, ...changed.map((i) => lengths[i])) * letter;
  const middle =
    changed.length > 0
      ? (lineAt(changed[0]) + lineAt(changed[changed.length - 1])) / 2
      : windowHeight / 2;
  const reading = Math.max(span * 1.25, 640, 420 * aspect);
  const whole = Math.max(windowWidth * 1.16, windowHeight * 1.22 * aspect);
  const struckAt = first ? first.start + first.length : 0;
  const typedAt = firstAdd ? firstAdd.start + firstAdd.beat("typing") : 0;
  // Every shot needs a time of its own, also when a timing override squeezes the run.
  const second = Math.max(when(Math.max(struckAt, typedAt)), when(0) + 0.3);
  const third = Math.max(when(last ? last.end : 0), second + 0.6);
  // The camera rests on the whole window, the lens on the new lines.
  const centre: [number, number] = [windowWidth / 2, windowHeight / 2];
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
        // The same view twice: the camera waits as long as the change does.
        ...(delay > 0 ? [{ ...start, at: 0, hold: 0 }] : []),
        {
          ...start,
          at: when(0),
          hold:
            ((first?.start ?? 0) + (first?.length ?? 0) * 0.5) /
            speed /
            SCENE_FPS,
        },
        {
          at: second,
          hold: 0.1 / speed,
          on: [left + span / 2, middle],
          wide: reading,
          turn: 13,
          tilt: 28,
          roll: -2.2,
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
