"use client";
import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { useSceneConfig, useSceneFrame } from "@/lib/rolldot/frame-rate";
import { useSceneFont } from "@/lib/rolldot/scene-font";
import type { ResolvedTimeline, Timing } from "@/lib/rolldot/timeline";

export type Currency = "USD" | "EUR" | "GBP";
export interface FinanceProps<Id extends string> {
  /** Currency sign and format of every amount in the scene. */
  currency?: Currency;
  /** Main color, for highlights and active parts. */
  accent?: string;
  /** Typeface of all text. Instrument Sans loads by itself, load any other one yourself. */
  fontFamily?: string;
  /** Background of the frame, any CSS color or gradient. Replaces the one drawn by the scene. */
  background?: string;
  /** Size of the scene in the frame. 0.8 leaves more room around it, 1.2 comes closer. */
  scale?: number;
  /** Frames at 30 fps before the motion starts. */
  delay?: number;
  /** 2 is twice as fast. Shorten the sequence to match. */
  speed?: number;
  /** Moves, trims or stretches single parts of the motion by their name. */
  timing?: Timing<Id>;
}
export const ink = "#0a100f";
export const paper = "#f2f5f3";
export const lime = "#c2fa70";
export const center = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
} as const;
export const clampValue = (v: number, min: number, max: number) =>
  Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min;
export const cents = (value: number) =>
  Math.round(clampValue(value, 0, 99999999.99) * 100);
export const money = (amount: number, currency: Currency = "USD", digits = 0) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Math.round(amount * 100) / 100 || 0);
export const decimals = (...values: number[]) =>
  values.some((v) => cents(Math.abs(v)) % 100 !== 0) ? 2 : 0;
export function allocation(total: number, percent: number) {
  const units = cents(total);
  const ratio = Math.round(clampValue(percent, 0, 100) * 100) / 100;
  const held = Math.round((units * Math.round(ratio * 100)) / 10000);
  return {
    percent: ratio,
    reserve: held / 100,
    available: (units - held) / 100,
  };
}
export function cashSeries(opening: number, income: number, bill: number) {
  const start = cents(opening),
    up = cents(income),
    down = cents(bill);
  const unit = 354 / Math.max(1, up, down);
  const high = 441,
    first = high + up * unit,
    last = high + down * unit;
  return {
    opening: start / 100,
    income: up / 100,
    bill: down / 100,
    first,
    high,
    last,
    net: (up - down) / 100,
    closing: (start + up - down) / 100,
  };
}

// The original shot uses a 30 fps clock. A stretched phase holds subsequent phases back.
export function useFinanceFrame<Id extends string>(
  props: FinanceProps<Id>,
  timeline: ResolvedTimeline<Id>,
  lengths: readonly number[],
) {
  const at = (useSceneFrame() - (props.delay ?? 0)) * (props.speed ?? 1);
  return timeline.elements.reduce(
    (sum, e, i) => sum + e.progress(at) * lengths[i],
    0,
  );
}

/** Stage pixels left over beyond one edge of the 1920 x 1080 stage: in a tall or square frame, or at a small scale. */
const spare = (frame: number, stage: number) =>
  `${Math.max(0, Math.ceil((frame - stage) / 2 - 0.01))}px`;
/** Covers the whole frame from inside the stage. Put the background of a scene here. */
export const backdrop: CSSProperties = {
  position: "absolute",
  inset: "calc(var(--spare-y, 0px) * -1) calc(var(--spare-x, 0px) * -1)",
};
export function FinanceStage({
  children,
  fontFamily = "Instrument Sans",
  scale = 1,
}: {
  children: ReactNode;
  fontFamily?: string;
  scale?: number;
}) {
  useSceneFont(fontFamily);
  const { width, height } = useSceneConfig();
  const zoom = Math.min(width / 1920, height / 1080) * scale;
  const x = spare(width / zoom, 1920);
  const y = spare(height / zoom, 1080);
  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        fontFamily: `"${fontFamily}", Arial, sans-serif`,
        color: paper,
        lineHeight: 1.13,
        letterSpacing: "normal",
        background: "transparent",
      }}
    >
      <div
        style={{
          position: "absolute",
          width: 1920,
          height: 1080,
          top: "50%",
          left: "50%",
          // Without anything left over, the stage ends where the frame does.
          overflow: x === "0px" && y === "0px" ? "hidden" : undefined,
          ...({ "--spare-x": x, "--spare-y": y } as CSSProperties),
          transform: `translate(-50%, -50%) scale(${zoom})`,
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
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

export const mark = (
  <path d="M1 43Q1 14 29 6H43Q21 19 18 42L16 57H1ZM24 57l2-15Q29 19 50 7h13Q46 25 43 45l-2 12ZM48 57l2-12q2-12 13-25v37Z" />
);
