"use client";
import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { useSceneConfig, useSceneFrame } from "@/lib/rolldot/frame-rate";
import { useSceneFont } from "@/lib/rolldot/scene-font";
import {
  type Schedule,
  type Timing,
  useTimeline,
} from "@/lib/rolldot/timeline";

export interface MobileProps<Id extends string> {
  /** Main color, for highlights and active parts. */
  accent?: string;
  /** Typeface of all text. Instrument Sans loads by itself, load any other one yourself. */
  fontFamily?: string;
  /** Background of the frame, any CSS color or gradient. Replaces the one drawn by the scene. */
  background?: string;
  /** Size of the scene in the frame. 0.8 leaves more room around it, 1.2 comes closer. */
  scale?: number;
  /** 2 is twice as fast. Shorten the sequence to match. */
  speed?: number;
  /** Frames at 30 fps before the motion starts. */
  delay?: number;
  /** Moves, trims or stretches single parts of the motion by their name. */
  timing?: Timing<Id>;
}
export function useMobileFrame<Id extends string, P extends MobileProps<Id>>(
  props: P,
  schedule: Schedule<Id, P>,
) {
  const { durationInFrames } = useSceneConfig();
  const frame = useSceneFrame();
  const timeline = useTimeline(schedule, props, durationInFrames, props.timing);
  const at = (frame - (props.delay ?? 0)) * (props.speed ?? 1);
  // Resolve each segment against its original length so nested scenes share the shot clock.
  const defs = schedule(props, { length: durationInFrames });
  const f = timeline.elements.reduce(
    (sum, e, i) => sum + defs[i].length * e.progress(at),
    0,
  );
  return { f, offset: frame - f };
}
/** Stage pixels left over beyond one edge of the 1920 x 1080 stage: in a tall or square frame, or at a small scale. */
const spare = (frame: number, stage: number) =>
  `${Math.max(0, Math.ceil((frame - stage) / 2 - 0.01))}px`;
/** Covers the whole frame from inside the stage. Put the background of a scene here. */
export const backdrop: CSSProperties = {
  position: "absolute",
  inset: "calc(var(--spare-y, 0px) * -1) calc(var(--spare-x, 0px) * -1)",
};
export function MobileStage({
  children,
  scale = 1,
  background,
  fontFamily = "Instrument Sans",
}: {
  children: ReactNode;
  scale?: number;
  background?: string;
  fontFamily?: string;
}) {
  useSceneFont(fontFamily);
  const { width, height } = useSceneConfig();
  const zoom = Math.min(width / 1920, height / 1080) * scale;
  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        background,
        fontFamily: `"${fontFamily}", Arial, sans-serif`,
        color: ink,
        lineHeight: 1.12,
        fontVariantNumeric: "tabular-nums",
        letterSpacing: "-.025em",
      }}
    >
      <div
        style={{
          position: "absolute",
          width: 1920,
          height: 1080,
          left: "50%",
          top: "50%",
          ...({
            "--spare-x": spare(width / zoom, 1920),
            "--spare-y": spare(height / zoom, 1080),
          } as CSSProperties),
          transform: `translate(-50%, -50%) scale(${zoom})`,
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
}

type FilmProps = {
  brand: string;
  headline: string;
  feature: string;
  accent: string;
  cta: string;
  cuts: number[];
};

export const range = (length: number) => Array.from({ length }, (_, i) => i);
export const progress = (f: number, start: number, len: number) =>
  Math.min(1, Math.max(0, (f - start) / len));
export const ease = (f: number, start: number, len: number) =>
  1 - (1 - progress(f, start, len)) ** 4;
export const smooth = (f: number, start: number, len: number) =>
  0.5 - 0.5 * Math.cos(Math.PI * progress(f, start, len));

export function fit(text: string, max: number, width: number) {
  const units = Array.from(text).reduce(
    (sum, c) =>
      sum +
      (/[il.,! ']/.test(c)
        ? 0.27
        : /[MW@%]/.test(c)
          ? 0.97
          : /[a-z0-9]/.test(c)
            ? 0.55
            : 0.73),
    0,
  );
  return Math.min(max, width / Math.max(1, units));
}

export type Trip = FilmProps & {
  prompt: string;
  reply: string;
  music?: number;
  effects?: number;
};
export type Shot = { p: Trip; f: number };
export const ink = "#0b182c",
  grey = "#646e80";
export const route = {
  train: "EC 35",
  coach: "03",
  seat: "12A",
  time: "09:33",
  arrival: "12:50",
  old: "7",
  platform: "12",
  price: "€49",
};
export const fill: CSSProperties = { position: "absolute", inset: 0 };
export const center: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};
export const row: CSSProperties = {
  ...center,
  justifyContent: "space-between",
};
export const depth =
  "0 42px 95px -28px #08163355,0 8px 18px -8px #08163322, inset 0 1px 1px #fffd";
export const abs = (
  left: number,
  top: number,
  width?: number,
  height?: number,
): CSSProperties => ({ position: "absolute", left, top, width, height });
export const title: CSSProperties = {
  fontWeight: 650,
  letterSpacing: "-.041em",
  lineHeight: 1.04,
};
export function Mark({ size = 54, color }: { size?: number; color: string }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill={color}
    >
      <path d="M1 43 23 10h14L15 43zm20 0L42 11l20 32H48L42 32l-7 11zM0 49h62l-8 9H0z" />
    </svg>
  );
}
export function Brand({
  p,
  size = 46,
  white = false,
}: {
  p: Pick<Trip, "brand" | "accent">;
  size?: number;
  white?: boolean;
}) {
  return (
    <div
      style={{
        ...center,
        gap: size * 0.19,
        fontSize: fit(p.brand, size, size * 4.6),
        ...title,
        fontWeight: 700,
        color: white ? "white" : ink,
      }}
    >
      <Mark size={size} color={white ? "white" : p.accent} />
      {p.brand}
    </div>
  );
}
export function Icon({
  kind,
  size = 26,
  color = "currentColor",
}: {
  kind: keyof typeof icons;
  size?: number;
  color?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={icons[kind]} />
    </svg>
  );
}
const icons = {
  rail: "M5 15V6Q5 2 9 2H15Q19 2 19 6V15Q19 18 16 18H8Q5 18 5 15ZM5 11H19M9 14.5h.1M15 14.5h.1M8 18l-3 4m11-4 3 4M7 20h10M10 5h4",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  back: "M15 5l-7 7 7 7",
  check: "M4 12l5 5L20 6",
  ticket: "M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4zM15 5v3m0 3v2m0 3v3",
  heart: "M12 21 3 12C-2 4 7 0 12 7c5-7 14-3 9 5z",
  user: "M8 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21q0-7 8-7t8 7",
  explore: "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0m7 3 2-5 5-2-2 5z",
  clock: "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M12 6v6l4 2",
  bell: "M4 17q2-3 2-8a6 6 0 0 1 12 0q0 5 2 8ZM10 20q2 3 4 0",
  lock: "M6 10h12v10H6zM9 10V7a3 3 0 0 1 6 0v3",
  seat: "M6 3a2 2 0 0 1 2 2l1 9h9a2 2 0 0 1 0 4H7a2 2 0 0 1-2-2L4 5q0-2 2-2M9 18v3m7-3v3",
};
export function Caption({
  children,
  f,
  left = 154,
  top = 430,
  width = 760,
  size = 128,
  white = false,
}: {
  children: ReactNode;
  f: number;
  left?: number;
  top?: number;
  width?: number;
  size?: number;
  white?: boolean;
}) {
  const t = ease(f, 0, 29);
  return (
    <div
      style={{
        ...abs(left, top, width),
        ...title,
        fontSize: size,
        color: white ? "white" : ink,
        opacity: t,
        transform: `translateY(${(1 - t) * 80}px)`,
      }}
    >
      {children}
    </div>
  );
}
export function RailLine({
  accent,
  progress,
}: {
  accent: string;
  progress: number;
}) {
  return (
    <div
      style={{
        flex: 1,
        margin: "0 24px",
        height: 4,
        background: "#adb3bf55",
        borderRadius: 8,
        position: "relative",
      }}
    >
      <div
        style={{ height: 4, width: `${progress * 100}%`, background: accent }}
      />
      {range(2).map((i) => (
        <div
          key={i}
          style={{
            ...abs(0, -5, 14, 14),
            left: i ? "100%" : "0%",
            marginLeft: -7,
            borderRadius: 20,
            background: "white",
            border: `4px solid ${i && progress < 1 ? "#bcc3cf" : accent}`,
          }}
        />
      ))}
    </div>
  );
}
