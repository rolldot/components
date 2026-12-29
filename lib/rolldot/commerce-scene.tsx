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

export interface CommerceProps<Id extends string> {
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
export type StoreBrand = {
  /** Name of the shop. */
  brand?: string;
  /** Your logo as a React element. Replaces the sample mark next to the name. */
  logo?: ReactNode;
};
export type PriceProps = {
  /** Price as a number. The currency sign is added. */
  price?: number;
  /** Currency sign and format of every amount in the scene. */
  currency?: "USD" | "EUR" | "GBP";
};
export type ListingProps = StoreBrand &
  PriceProps & {
    /** Name of the product. */
    product?: string;
    /** Color, size or version, shown with the product name. */
    variant?: string;
    /** Address of the product picture. Without it, the sample product is drawn. */
    imageSrc?: string;
  };

export function useCommerceFrame<Id extends string>(
  props: CommerceProps<Id>,
  schedule: Schedule<Id, { timing?: Timing<Id> }>,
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
export function CommerceStage({
  children,
  scale = 1,
  fontFamily = "Instrument Sans",
}: {
  children: ReactNode;
  scale?: number;
  fontFamily?: string;
}) {
  useSceneFont(fontFamily);
  const { width, height } = useSceneConfig();
  const zoom = Math.min(width / 1920, height / 1080) * scale;
  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        fontFamily: `"${fontFamily}", Arial, sans-serif`,
        color: ink,
        lineHeight: 1.1,
        letterSpacing: "normal",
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

export function unitPrice(price: number) {
  return Number.isFinite(price)
    ? Math.round(Math.min(9999.99, Math.max(0, price)) * 100)
    : 0;
}
export function money({ price = 249, currency = "USD" }: PriceProps, n = 1) {
  const amount = unitPrice(price) * n;
  const digits = amount % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount / 100);
}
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

export function Wordmark({
  brand,
  accent,
  size = 58,
  mark,
}: {
  brand: string;
  accent: string;
  size?: number;
  mark: ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: size * 0.24,
        fontSize: size,
        fontWeight: 650,
        letterSpacing: "-.06em",
        lineHeight: 1,
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill={accent}
        role="img"
        aria-label={brand}
      >
        {mark}
      </svg>
      {brand}
    </div>
  );
}

export const ink = "#12141b",
  gray = "#666b79",
  paper = "#f2f3f6";
export const center: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};
export const row: CSSProperties = {
  ...center,
  justifyContent: "space-between",
};
export const shadow =
  "0 75px 120px -42px #12193338,0 13px 30px -8px #08123b12, inset 0 0 0 1px #0001";
export const mark = (
  <path d="M1 22 17 6h46L47 22ZM1 40l16-16h46L47 40ZM1 58l16-16h46L47 58Z" />
);
export function Logo({
  p,
  size = 58,
  white = false,
}: {
  p: StoreBrand & { brand: string; accent: string };
  size?: number;
  white?: boolean;
}) {
  return (
    <Wordmark
      brand={p.brand}
      accent={white ? "white" : p.accent}
      size={fit(p.brand, size, size * 5.2)}
      mark={p.logo ?? mark}
    />
  );
}
export function Check({
  size = 46,
  color = "white",
  t = 1,
}: {
  size?: number;
  color?: string;
  t?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M7 25l11 11 23-25"
        stroke={color}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength="1"
        strokeDasharray="1"
        strokeDashoffset={1 - t}
      />
    </svg>
  );
}
export function Reveal({
  f,
  delay = 0,
  above = 0.16,
  children,
}: {
  f: number;
  delay?: number;
  /** Room above the line, in em. Accents on capitals stand there. */
  above?: number;
  children: ReactNode;
}) {
  const t = ease(f, delay, 27);
  // Tight letter spacing moves the last letter past the end of the line, so the
  // box is wider than the line as well.
  return (
    <div
      style={{
        position: "relative",
        top: `${-above}em`,
        overflow: "hidden",
        padding: `${above}em .1em .12em`,
        margin: `0 -.1em ${-above - 0.12}em`,
      }}
    >
      <div style={{ transform: `translateY(${(1 - t) * 115}%)` }}>
        {children}
      </div>
    </div>
  );
}
export function Barcode({ width = 505 }: { width?: number }) {
  return (
    <div
      style={{ height: 72, display: "flex", width, gap: 3, overflow: "hidden" }}
    >
      {range(73).map((i) => (
        <div
          key={i}
          style={{ background: ink, flex: 1 + ((i * i * 13 + i * 11) % 7) }}
        />
      ))}
    </div>
  );
}
