"use client";

import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useRemotionEnvironment } from "remotion";
import {
  SCENE_FPS,
  useSceneConfig,
  useSceneFrame,
} from "@/lib/rolldot/frame-rate";
import { useGlide } from "@/lib/rolldot/glide";
import { SCENE_FONT, useSceneFont } from "@/lib/rolldot/scene-font";
import {
  monoStack,
  SCENE_ACCENT,
  SCENE_RADIUS,
  type SceneStyle,
  type SceneTheme,
  sceneStyle,
  useSceneMono,
} from "@/lib/rolldot/scene-style";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { CameraMove, type Shot } from "../camera-move";
import {
  type Act,
  actsOf,
  cursorsOf,
  type TeamCursor,
  type TeamCursorsElementId,
  teamCursorsFrames,
  teamCursorsTimeline,
} from "./timeline";

export type { CursorTarget, CursorVisit, TeamCursor } from "./timeline";

/**
 * Several people at work on one screen, filmed by Camera Move. Your interface stands in a dark room as a window,
 * two to four named pointers go to the elements they work on, one after another, and the camera follows whoever
 * acts next. It ends on the whole screen with every pointer at rest.
 *
 * Mark the elements in your interface with data-shot="name", the same way Camera Move finds its targets.
 */
export interface TeamCursorsProps {
  /** Your interface as ordinary React. Without it the scene films a sample board. */
  children?: ReactNode;
  /** Width and height of your interface in pixels. Needed with your own interface. */
  size?: readonly [width: number, height: number];
  /** The people: a name and the targets their pointer visits, in order. Two to four. */
  cursors?: readonly TeamCursor[];
  /** Your own camera path, in Camera Move's shots. Left out, the camera follows the pointers. */
  shots?: readonly Shot[];
  /** The one colour of the scene: the first pointer and what it selects on the sample board. */
  accent?: string;
  /** The room and the window: dark in a near-black room, or white in a grey one. With your own interface it styles the room, the window edge and the pointers. */
  theme?: SceneTheme;
  /** Frames (at 30 fps) before the first pointer moves. The screen is there from the beginning. */
  delay?: number;
  /** 2 is twice as fast. */
  speed?: number;
  /** Pictures averaged into every rendered frame. More is smoother and slower. */
  samples?: number;
  /** Moves, trims or stretches single parts: "visit:0", "visit:1" and so on in the order they happen, "whole". */
  timing?: Timing<TeamCursorsElementId>;
}

/** Seconds the scene takes, for the length of your composition. */
export const teamCursorsSeconds = ({
  delay = 0,
  speed = 1,
  ...content
}: Pick<TeamCursorsProps, "cursors" | "delay" | "speed"> = {}) =>
  (delay + teamCursorsFrames(content) / speed) / SCENE_FPS;

/* ------------------------------------------------------------------ numbers */

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const progress = (t: number, a: number, b: number) =>
  b <= a ? (t < a ? 0 : 1) : clamp((t - a) / (b - a));
const smooth = (k: number) => k * k * (3 - 2 * k);
const smoother = (k: number) => k * k * k * (k * (k * 6 - 15) + 10);

/** The sample board. */
const BOARD = [1600, 1000] as const;
/** The first and the last visit: how far the camera stands to the side and below, and how it is rolled, in degrees. */
const FIRST = { turn: 20, tilt: 38, roll: -4 };
const LAST = { turn: 9, tilt: 25, roll: -1.6 };
/** Frames after arriving at which a pointer clicks, and frames its ring takes. */
const PRESS = 5;
const RING = 16;
/** Where each pointer comes from before its first visit, as a direction from its target. */
const FROM: readonly (readonly [number, number])[] = [
  [0.72, 0.7],
  [-0.9, 0.44],
  [0.66, -0.75],
  [-0.62, -0.78],
];
/** The arrow, 24 units high, with its tip at 3, 2. */
const ARROW = "M3 2v18.4l4.9-4.6 3.5 7.9 3.4-1.5-3.4-7.7h6.9z";
/** Sizes of a pointer in pixels of a 1600 by 1000 interface. */
const POINTER = { arrow: 42, font: 24, pillX: 29, pillY: 20, pillH: 38 };
/** The mark of Camera Move's copies. Copy 0 is the screen, the others hold what floats. */
const COPY = "data-camera-copy";
const SHOWN = "data-team-cursor";
/** A pointer on a floating element is drawn with that element, in the copy Camera Move cuts it from. */
const SHOW = `[${SHOWN}="up"][${SHOWN}="up"][${SHOWN}="up"],[${SHOWN}="up"][${SHOWN}="up"][${SHOWN}="up"] *{visibility:visible!important}`;

type Rect = [x: number, y: number, w: number, h: number];
type Found = {
  /** Which of Camera Move's copies this is: the screen, one of what floats, or none of them. */
  copy: "screen" | "floating" | "none";
  /** Where the tip rests for every visit, how far the pill has left its place right of the arrow (0 to 1), and how far up it goes then. */
  rests: ([x: number, y: number, left: number, up: number] | null)[];
  /** Everything that floats above the screen right now. */
  floats: Rect[];
};

const round = (v: number) => Math.round(v * 100) / 100;

/* ------------------------------------------------------------------ pointers */

type Tone = {
  fill: string;
  edge: string;
  pill: string;
  line: string;
  text: string;
};

/** One accent, the others in greys: a light one, a grey one with a dark pill, an outlined one. */
const tonesOf = (style: SceneStyle, accent: string): Tone[] => [
  {
    fill: accent,
    edge: style.surface.sunken,
    pill: accent,
    line: "transparent",
    text: style.onAccent,
  },
  {
    fill: style.text.main,
    edge: style.surface.sunken,
    pill: style.text.main,
    line: "transparent",
    text: style.surface.base,
  },
  {
    fill: style.text.quiet,
    edge: style.surface.sunken,
    pill: style.surface.raised,
    line: style.line.strong,
    text: style.text.main,
  },
  {
    fill: style.surface.base,
    edge: style.text.soft,
    pill: style.surface.base,
    line: style.text.quiet,
    text: style.text.soft,
  },
];

const Pointers = ({
  size,
  acts,
  names,
  starts,
  t,
  found,
  style,
  accent,
}: {
  size: readonly [number, number];
  acts: readonly Act[];
  names: readonly string[];
  /** Frame at which every visit starts. */
  starts: readonly number[];
  t: number;
  found: Found | null;
  style: SceneStyle;
  accent: string;
}) => {
  const glide = useGlide();
  if (!found) return null;
  const [W, H] = size;
  const unit = Math.sqrt(W * H) / 1265;
  const tones = tonesOf(style, accent);
  const pillWidth = (name: string) =>
    ([...name].length * 0.6 * POINTER.font + 24) * unit;
  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        pointerEvents: "none",
      }}
    >
      <style>{SHOW}</style>
      {names.map((name, c) => {
        const mine = acts
          .map((act, i) => ({ ...act, start: starts[i], rest: found.rests[i] }))
          .filter((act) => act.cursor === c && act.rest);
        const first = mine[0];
        if (!first?.rest) return null;
        const [dx, dy] = FROM[c % FROM.length];
        const reach = Math.min(W, H) * 0.3;
        let x = clamp(first.rest[0] + dx * reach, 12, W - 12);
        let y = clamp(first.rest[1] + dy * reach, 12, H - 12);
        let left = first.rest[2];
        let up = first.rest[3];
        let moving = false;
        let press = 0;
        let ring = -1;
        for (const [j, act] of mine.entries()) {
          if (!act.rest) continue;
          const [bx, by, bl, bu] = act.rest;
          const raw = progress(t, act.start, act.start + act.travel);
          if (raw <= 0) break;
          const k = smoother(raw);
          const far = Math.hypot(bx - x, by - y);
          // A hand never draws a straight line: the way bends to one side, each pointer to its own.
          const bend =
            Math.sin(Math.PI * k) * far * 0.13 * ((c + j) % 2 ? -1 : 1);
          const [ax, ay] = [x, y];
          x = mix(ax, bx, k) + (bend * (by - ay)) / (far || 1);
          y = mix(ay, by, k) - (bend * (bx - ax)) / (far || 1);
          left = j === 0 ? bl : mix(left, bl, smooth(raw));
          up = j === 0 ? bu : mix(up, bu, smooth(raw));
          moving = raw < 1;
          if (act.click) {
            const since = t - (act.start + act.travel + PRESS);
            press = Math.max(press, Math.exp(-((since / 2.6) ** 2)));
            if (since >= 0 && since < RING) ring = since / RING;
          } else ring = raw < 1 ? -1 : ring;
        }
        const alpha =
          c === 0 && first.start <= 0
            ? 1
            : smooth(
                progress(t, first.start, first.start + first.travel * 0.4),
              );
        if (alpha <= 0) return null;
        const over = found.floats.some(
          ([fx, fy, fw, fh]) =>
            x >= fx && x <= fx + fw && y >= fy && y <= fy + fh,
        );
        // On the screen a pointer under a floating element is hidden, and the copy with that element shows it.
        const visible =
          found.copy === "none" || (found.copy === "screen" ? !over : over);
        const tone = tones[c % tones.length];
        const arrow = POINTER.arrow * unit;
        const width = pillWidth(name);
        const reachRing = mix(7, 27, 1 - (1 - Math.max(ring, 0)) ** 2) * unit;
        return (
          <div
            key={c}
            {...{ [SHOWN]: found.copy === "floating" && over ? "up" : "flat" }}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: 0,
              height: 0,
              opacity: visible ? alpha : 0,
              transform: `translate(${x.toFixed(3)}px, ${y.toFixed(3)}px)${glide(moving)}`,
            }}
          >
            {ring >= 0 ? (
              <div
                style={{
                  position: "absolute",
                  left: -reachRing,
                  top: -reachRing,
                  width: reachRing * 2,
                  height: reachRing * 2,
                  boxSizing: "border-box",
                  borderRadius: SCENE_RADIUS.pill,
                  border: `${(2.2 * unit).toFixed(2)}px solid ${tone.fill === style.surface.base ? tone.edge : tone.fill}`,
                  opacity: (1 - ring) ** 1.5 * 0.9,
                }}
              />
            ) : null}
            <svg
              viewBox="0 0 24 24"
              width={arrow}
              height={arrow}
              style={{
                position: "absolute",
                left: (-3 / 24) * arrow,
                top: (-2 / 24) * arrow,
                overflow: "visible",
                transformOrigin: `${(3 / 24) * arrow}px ${(2 / 24) * arrow}px`,
                transform: `scale(${(1 - press * 0.12).toFixed(4)})`,
              }}
            >
              <title>{name}</title>
              <path
                d={ARROW}
                fill={tone.fill}
                stroke={tone.edge}
                strokeWidth={1.5}
                strokeLinejoin="round"
              />
            </svg>
            <div
              style={{
                position: "absolute",
                left: POINTER.pillX * unit,
                top: POINTER.pillY * unit,
                width,
                height: POINTER.pillH * unit,
                boxSizing: "border-box",
                borderRadius: SCENE_RADIUS.pill,
                background: tone.pill,
                boxShadow: `inset 0 0 0 ${(1.4 * unit).toFixed(2)}px ${tone.line}`,
                color: tone.text,
                fontFamily: monoStack(),
                fontSize: POINTER.font * unit,
                fontWeight: 600,
                lineHeight: `${POINTER.pillH * unit}px`,
                textAlign: "center",
                whiteSpace: "nowrap",
                transform: `translate(${(-left * (width + (POINTER.pillX - 8) * unit)).toFixed(3)}px, ${(left * up).toFixed(3)}px)${glide(moving)}`,
              }}
            >
              {name}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/** Your interface with the pointers on it. Every copy Camera Move makes measures its own targets. */
const Stage = ({
  size,
  acts,
  names,
  starts,
  delay,
  speed,
  style,
  accent,
  children,
}: {
  size: readonly [number, number];
  acts: readonly Act[];
  names: readonly string[];
  starts: readonly number[];
  delay: number;
  speed: number;
  style: SceneStyle;
  accent: string;
  children: ReactNode;
}) => {
  const frame = useSceneFrame();
  const t = Math.max(0, frame - delay) * speed;
  const root = useRef<HTMLDivElement>(null);
  const [key, setKey] = useState("");
  const [W, H] = size;
  const unit = Math.sqrt(W * H) / 1265;

  const measure = useRef(() => {});
  measure.current = () => {
    const host = root.current;
    if (!host) return;
    const all = host.getBoundingClientRect();
    const k = W / (all.width || 1);
    const boxOf = (el: Element): Rect => {
      const b = el.getBoundingClientRect();
      return [
        (b.left - all.left) * k,
        (b.top - all.top) * k,
        b.width * k,
        b.height * k,
      ];
    };
    const mark = host.closest(`[${COPY}]`)?.getAttribute(COPY);
    const pill = (name: string) =>
      ([...name].length * 0.6 * POINTER.font + 24 + POINTER.pillX) * unit;
    const rests = acts.map((act): Found["rests"][number] => {
      let x: number;
      let y: number;
      let within: Rect = [0, 0, W, H];
      /** The upper edge of what the pointer is on. */
      let top: number;
      if (typeof act.on === "string") {
        const el = host.querySelector(`[data-shot="${CSS.escape(act.on)}"]`);
        if (!el) return null;
        const [bx, by, bw, bh] = boxOf(el);
        if (bw * bh <= 0) return null;
        // A little right of and below the middle, so the arrow does not cover the label.
        x = bx + bw / 2 + Math.min(bw * 0.3, 46 * unit);
        y = by + bh / 2 + Math.min(bh * 0.22, 10 * unit);
        top = by;
        const plate = el.closest("[data-lift]");
        if (plate && host.contains(plate)) {
          // On something that may float the whole pointer stays on it, as far as it fits.
          within = boxOf(plate);
          y = Math.max(
            by + 2,
            Math.min(
              y,
              within[1] +
                within[3] -
                (POINTER.pillY + POINTER.pillH + 5) * unit,
            ),
          );
        }
      } else {
        [x, y] = act.on;
        top = y - 4 * unit;
      }
      // Without room on the right the pill goes above the target, to the left of the tip. The step
      // between the two places is short but not sudden, so nothing jumps when the element under it changes its size.
      const over =
        x + pill(names[act.cursor] ?? "") - (within[0] + within[2] - 6 * unit);
      const above = Math.max(
        within[1] + 4 * unit,
        top - (POINTER.pillH + 8) * unit,
      );
      return [
        round(x),
        round(y),
        round(clamp((over + 24 * unit) / (2 * unit))),
        round(above - (y + POINTER.pillY * unit)),
      ];
    });
    const floats = [...host.querySelectorAll("[data-lift]")]
      .filter((el) => Number(el.getAttribute("data-lift")) >= 0.01)
      .map((el) => boxOf(el).map(round) as Rect)
      .filter(([, , w, h]) => w * h > 0);
    const found: Found = {
      copy: mark == null ? "none" : mark === "0" ? "screen" : "floating",
      rests,
      floats,
    };
    const next = JSON.stringify(found);
    setKey((before) => (before === next ? before : next));
  };
  // After every frame is laid out and before it is painted.
  useLayoutEffect(() => measure.current());
  // A typeface that arrives late moves the targets.
  useEffect(() => {
    const again = () => measure.current();
    void document.fonts.ready.then(again);
    document.fonts.addEventListener("loadingdone", again);
    return () => document.fonts.removeEventListener("loadingdone", again);
  }, []);

  return (
    <div
      ref={root}
      style={{ position: "relative", width: W, height: H, overflow: "hidden" }}
    >
      {children}
      <Pointers
        size={size}
        acts={acts}
        names={names}
        starts={starts}
        t={t}
        found={key ? (JSON.parse(key) as Found) : null}
        style={style}
        accent={accent}
      />
    </div>
  );
};

/* -------------------------------------------------------------- sample board */

type Card = {
  id: string;
  title: string;
  ref: string;
  due: string;
  tag: string;
  done?: boolean;
};

const COLUMNS: { title: string; cards: Card[] }[] = [
  {
    title: "To do",
    cards: [
      {
        id: "post",
        title: "Write the launch post",
        ref: "TEN-148",
        due: "Thu",
        tag: "Marketing",
      },
      {
        id: "demo",
        title: "Record the product demo",
        ref: "TEN-151",
        due: "Fri",
        tag: "Marketing",
      },
      {
        id: "changelog",
        title: "Update the changelog",
        ref: "TEN-153",
        due: "Mon",
        tag: "Product",
      },
      {
        id: "support",
        title: "Brief the support team",
        ref: "TEN-155",
        due: "Tue",
        tag: "Support",
      },
    ],
  },
  {
    title: "In progress",
    cards: [
      {
        id: "pricing",
        title: "Publish the pricing page",
        ref: "TEN-142",
        due: "Today",
        tag: "Website",
      },
      {
        id: "emails",
        title: "Onboarding emails",
        ref: "TEN-139",
        due: "Wed",
        tag: "Product",
      },
      {
        id: "homepage",
        title: "Translate the homepage",
        ref: "TEN-144",
        due: "Thu",
        tag: "Website",
      },
    ],
  },
  {
    title: "Review",
    cards: [
      {
        id: "billing",
        title: "Billing settings",
        ref: "TEN-131",
        due: "Today",
        tag: "Product",
        done: true,
      },
      {
        id: "docs",
        title: "Docs for the new API",
        ref: "TEN-136",
        due: "Tue",
        tag: "Docs",
      },
      {
        id: "invoices",
        title: "Invoice template",
        ref: "TEN-128",
        due: "Wed",
        tag: "Product",
      },
    ],
  },
];

/** What the sample board does when a pointer clicks: frames since the click on a card (negative before it), and whether the first pointer made it. */
type Ticks = Record<string, { since: number; first: boolean }>;

const Tick = ({
  k,
  color,
  style,
}: {
  k: number;
  color: string;
  style: SceneStyle;
}) => (
  <svg viewBox="0 0 26 26" width={26} height={26} style={{ display: "block" }}>
    <title>Done</title>
    <rect
      x={1.5}
      y={1.5}
      width={23}
      height={23}
      rx={7}
      fill={k > 0 ? color : "none"}
      fillOpacity={k}
      stroke={k > 0 ? color : style.text.quiet}
      strokeWidth={1.6}
    />
    <path
      d="M7.5 13.4l3.7 3.7 7.3-8"
      fill="none"
      stroke={color === style.text.main ? style.surface.base : style.onAccent}
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={17}
      strokeDashoffset={17 * (1 - k)}
    />
  </svg>
);

const SampleBoard = ({
  style,
  accent,
  ticks,
  people,
}: {
  style: SceneStyle;
  accent: string;
  ticks: Ticks;
  people: readonly string[];
}) => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      background: style.surface.base,
      color: style.text.main,
      fontFamily: `"${SCENE_FONT}", system-ui, sans-serif`,
      // Stated here, or the base styles of a project with Tailwind would change it.
      lineHeight: "normal",
    }}
  >
    <div
      style={{
        height: 78,
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        gap: 16,
        padding: "0 40px",
        background: style.surface.raised,
        borderBottom: `1px solid ${style.line.fine}`,
      }}
    >
      <span
        style={{
          width: 16,
          height: 16,
          borderRadius: SCENE_RADIUS.pill,
          background: accent,
        }}
      />
      <span style={{ fontSize: 25, fontWeight: 600, letterSpacing: "-0.01em" }}>
        Tenure
      </span>
      <span style={{ fontSize: 23, color: style.text.quiet }}>
        Launch board
      </span>
      <div style={{ flex: 1 }} />
      <div style={{ display: "flex" }}>
        {people.map((name, i) => (
          <span
            key={i}
            style={{
              width: 38,
              height: 38,
              marginLeft: i ? -8 : 0,
              boxSizing: "border-box",
              borderRadius: SCENE_RADIUS.pill,
              border: `2px solid ${style.surface.raised}`,
              background: i === 0 ? accent : style.surface.sunken,
              boxShadow:
                i === 0 ? "none" : `inset 0 0 0 1px ${style.line.strong}`,
              color: i === 0 ? style.onAccent : style.text.soft,
              fontSize: 17,
              fontWeight: 600,
              lineHeight: "34px",
              textAlign: "center",
            }}
          >
            {[...name][0] ?? ""}
          </span>
        ))}
      </div>
      <span
        style={{
          padding: "9px 20px",
          borderRadius: SCENE_RADIUS.pill,
          boxShadow: `inset 0 0 0 1px ${style.line.strong}`,
          fontSize: 19,
          fontWeight: 500,
          color: style.text.soft,
        }}
      >
        Share
      </span>
    </div>
    <div style={{ display: "flex", gap: 28, padding: "34px 40px 0" }}>
      {COLUMNS.map((column) => (
        <div key={column.title} style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              gap: 10,
              padding: "0 6px 18px",
              fontSize: 21,
              fontWeight: 600,
              color: style.text.soft,
            }}
          >
            {column.title}
            <span
              style={{
                fontFamily: monoStack(),
                fontSize: 17,
                fontWeight: 500,
                color: style.text.quiet,
              }}
            >
              {column.cards.length}
            </span>
          </div>
          {column.cards.map((card) => {
            const tick = ticks[card.id];
            const k = card.done
              ? 1
              : tick
                ? 1 - (1 - progress(tick.since, 0, 9)) ** 3
                : 0;
            const mine = Boolean(tick?.first);
            const tone = mine ? accent : style.text.main;
            // What the first pointer ticks lifts off. The mark is there from the start, so the pointer knows its card.
            const rise = tick?.first ? smooth(progress(tick.since, 2, 20)) : 0;
            return (
              <div
                key={card.id}
                data-lift={mine ? 22 * rise : undefined}
                style={{
                  position: "relative",
                  height: 176,
                  marginBottom: 20,
                  boxSizing: "border-box",
                  padding: "26px 28px",
                  borderRadius: SCENE_RADIUS.window,
                  background: style.surface.raised,
                  boxShadow: `inset 0 0 0 1px ${style.line.fine}`,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                  <div data-shot={card.id} style={{ flex: "none" }}>
                    <Tick
                      k={k}
                      color={card.done ? style.text.quiet : tone}
                      style={style}
                    />
                  </div>
                  <div
                    style={{
                      fontSize: 27,
                      fontWeight: 600,
                      letterSpacing: "-0.015em",
                      whiteSpace: "nowrap",
                      color: card.done ? style.text.quiet : style.text.main,
                    }}
                  >
                    {card.title}
                  </div>
                </div>
                <div
                  style={{
                    position: "absolute",
                    left: 28,
                    right: 28,
                    bottom: 26,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <span
                    style={{
                      fontFamily: monoStack(),
                      fontSize: 18,
                      color: style.text.quiet,
                    }}
                  >
                    {card.ref} · {card.due}
                  </span>
                  <span
                    style={{
                      padding: "6px 15px",
                      borderRadius: SCENE_RADIUS.pill,
                      background: style.surface.sunken,
                      boxShadow: `inset 0 0 0 1px ${style.line.fine}`,
                      fontSize: 17,
                      fontWeight: 500,
                      color: style.text.soft,
                    }}
                  >
                    {card.tag}
                  </span>
                </div>
                {/* The edge in the colour of whoever ticked the card. */}
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    borderRadius: SCENE_RADIUS.window,
                    boxShadow: `inset 0 0 0 2px ${mine ? accent : "transparent"}`,
                    opacity: mine ? k : 0,
                  }}
                />
              </div>
            );
          })}
        </div>
      ))}
    </div>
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

/** The sample board reads the clock itself, so it also answers in the copies Camera Move freezes. */
const SampleScene = ({
  acts,
  starts,
  delay,
  speed,
  style,
  accent,
  people,
}: {
  acts: readonly Act[];
  starts: readonly number[];
  delay: number;
  speed: number;
  style: SceneStyle;
  accent: string;
  people: readonly string[];
}) => {
  const t = Math.max(0, useSceneFrame() - delay) * speed;
  const ticks: Ticks = {};
  acts.forEach((act, i) => {
    if (!act.click || typeof act.on !== "string" || ticks[act.on]) return;
    const since = t - (starts[i] + act.travel + PRESS);
    ticks[act.on] = { since, first: act.cursor === 0 };
  });
  return (
    <SampleBoard style={style} accent={accent} ticks={ticks} people={people} />
  );
};

/* ---------------------------------------------------------------- component */

export function TeamCursors(props: TeamCursorsProps) {
  const {
    children,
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
  const own = children !== undefined;
  useSceneFont(own ? "none" : SCENE_FONT);
  useSceneMono();
  const tl = useTimeline(
    teamCursorsTimeline,
    props,
    durationInFrames * speed,
    timing,
  );
  if (
    own &&
    (props.size?.length !== 2 || !props.size.every((side) => side > 0))
  )
    throw new Error(
      "Team Cursors: size has to be [width, height] of your interface in pixels.",
    );
  const size = own && props.size ? props.size : BOARD;
  const [W, H] = size;
  const people = cursorsOf(props);
  const acts = actsOf(props);
  if (acts.length === 0)
    throw new Error(
      'Team Cursors: cursors is empty. Start with cursors={[{ name: "Ines", visits: ["a-data-shot-name"] }]}.',
    );
  const names = people.map((cursor) => cursor.name);
  const visits = acts.map((_, i) => tl.get(`visit:${i}`));
  const starts = visits.map((e) => e.start);
  const settle = tl.get("whole");

  const aspect = videoWidth / videoHeight;
  const when = (frame: number) => (delay + frame / speed) / SCENE_FPS;
  const whole = Math.max(W * 1.16, H * 1.22 * aspect);
  let shots = props.shots;
  if (!shots?.length) {
    const follow: Shot[] = [];
    acts.forEach((act, i) => {
      const e = visits[i];
      const k = acts.length > 1 ? i / (acts.length - 1) : 0;
      const last = follow[follow.length - 1];
      // Every shot needs a time of its own, also when a timing override squeezes the run.
      const at = last
        ? Math.max(when(e.start + e.beat("travel")), last.at + 0.2)
        : 0;
      const wide = Math.min(whole / 1.5, W * (i === 0 ? 0.42 : 0.5));
      follow.push({
        at,
        // The camera stays for the click and leaves early, so the way to the next pointer is not a whip pan.
        hold: last
          ? Math.max(0, when(e.end) - at) * 0.6
          : Math.max(0, when(e.start + e.beat("travel") + PRESS + 8) - at),
        on: act.on,
        wide,
        // The pointer and its name stand right of and below the target.
        shift: [wide * -0.13, wide * -0.045],
        turn: mix(FIRST.turn, LAST.turn, k),
        tilt: mix(FIRST.tilt, LAST.tilt, k),
        roll: mix(FIRST.roll, LAST.roll, k),
      });
    });
    const before = follow[follow.length - 1];
    follow.push({
      at: Math.max(when(settle.end), before.at + 0.6),
      on: [W / 2, H / 2],
      wide: whole,
      turn: 5,
      tilt: 14,
      roll: -0.6,
      sharp: 0.9,
      blur: 0.6,
      light: 1.12,
    });
    shots = follow;
  }

  return (
    <CameraMove
      size={size}
      radius={SCENE_RADIUS.window}
      room={style.room}
      lightsOn={0.3}
      samples={isRendering ? samples : undefined}
      shots={shots}
    >
      <Stage
        size={size}
        acts={acts}
        names={names}
        starts={starts}
        delay={delay}
        speed={speed}
        style={style}
        accent={accent}
      >
        {own ? (
          children
        ) : (
          <SampleScene
            acts={acts}
            starts={starts}
            delay={delay}
            speed={speed}
            style={style}
            accent={accent}
            people={names}
          />
        )}
      </Stage>
    </CameraMove>
  );
}
