"use client";

import { useId } from "react";
import {
  motionClip,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { defaultLabels, trendCompareTimeline } from "./timeline";

function numbers(input: string | number[] | undefined) {
  return typeof input === "string"
    ? input.split(",").map((token) => (token.trim() ? Number(token) : NaN))
    : input;
}

export interface TrendCompareProps extends ProductMotionProps {
  /** Draws only the card, without the stage background, to place it in your own layout. */
  inline?: boolean;
  /** Numbers of the accent line that draws itself, as an array or comma-separated text. Empty shows example data. */
  current?: number[] | string;
  /** Numbers of the gray line shown from the start, as an array or comma-separated text. Empty shows example data. */
  previous?: number[] | string;
  /** Texts along the horizontal axis, spread evenly. They are not tied to the data points. */
  labels?: string[];
  /** Heading in the top left of the card. */
  title?: string;
  /** Text before the axis values and the value at the dot, such as a currency sign. */
  prefix?: string;
  /** Legend name of the accent line. */
  currentLabel?: string;
  /** Legend name of the gray line. */
  previousLabel?: string;
  /** Time to draw the accent line, in frames at 30 fps. */
  duration?: number;
  /** Moves, trims or stretches single parts: "trace". */
  timing?: Timing<"trace">;
}

const march = [
  32400, 41700, 38600, 54500, 57700, 52100, 67200, 69900, 64500, 81400, 84900,
  79600, 96000,
];
const february = [
  27200, 30400, 37300, 34100, 42800, 48400, 43900, 53100, 58800, 55900, 68200,
  71700, 80000,
];
const left = 66,
  right = 825,
  top = 58,
  bottom = 302;
const x = (p: number) => left + p * (right - left);

function series(input: number[] | undefined, fallback: number[]) {
  const values = input?.filter(Number.isFinite);
  if (!values?.length) return fallback;
  return values.length === 1 ? [values[0], values[0]] : values;
}

function axis(values: number[]) {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const pad = low === high ? Math.abs(low) * 0.2 || 1 : 0;
  const raw = (high - low + 2 * pad) / 5;
  const unit = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((n) => n * unit >= raw) ?? 10) * unit;
  const first = Math.floor((low - pad) / step);
  const last = Math.ceil((high + pad) / step);
  return {
    ticks: Array.from(
      { length: last - first + 1 },
      (_, i) => (first + i) * step,
    ),
    y: (v: number) =>
      bottom - ((v / step - first) / (last - first)) * (bottom - top),
  };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Harmonic-mean tangents flatten at reversals so the curve never passes a local peak.
function trace(values: number[], y: (value: number) => number, p: number) {
  const n = values.length - 1;
  const slope = values.map((v, i) => {
    if (i === 0) return values[1] - v;
    if (i === n) return v - values[i - 1];
    const a = v - values[i - 1],
      b = values[i + 1] - v;
    return a * b > 0 ? (2 * a * b) / (a + b) : 0;
  });
  let value = values[0];
  let path = `M${left} ${y(value)}`;
  for (let i = 0; i < n * p; i++) {
    // Split the last cubic at the playhead. The tip, fill and label share this endpoint.
    const t = Math.min(1, n * p - i);
    const a = values[i],
      b = a + slope[i] / 3,
      d = values[i + 1],
      c = d - slope[i + 1] / 3;
    const ab = mix(a, b, t),
      bc = mix(b, c, t),
      cd = mix(c, d, t);
    const abc = mix(ab, bc, t);
    value = t === 1 ? d : mix(abc, mix(bc, cd, t), t);
    path += ` C${x((i + t / 3) / n)} ${y(ab)} ${x((i + (2 * t) / 3) / n)} ${y(abc)} ${x((i + t) / n)} ${y(value)}`;
  }
  return { path, value };
}

export function TrendCompare(props: TrendCompareProps) {
  const {
    inline = false,
    title = "Revenue trend",
    prefix = "$",
    currentLabel = "Mar",
    previousLabel = "Feb",
    labels = defaultLabels,
    accent = "#ff5834",
  } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    ink: props.ink ?? (dark ? "#fafafa" : "#191919"),
    background: props.background ?? (dark ? "#101010" : "#f2f2f3"),
  });
  const timeline = useTimeline(
    trendCompareTimeline,
    props,
    scene.length,
    props.timing,
  );
  const t = timeline.get("trace").progress(scene.frame);
  const p = t * t * (3 - 2 * t);
  const current = series(numbers(props.current), march);
  const previous = series(numbers(props.previous), february);
  const { ticks, y } = axis([...current, ...previous]);
  const { path, value } = trace(current, y, p);
  const opacity = Math.min(1, t * 16);
  const cx = x(p),
    cy = y(value);
  const id = useId().replace(/:/g, "");
  const muted = dark ? "#99999f" : "#65656c";
  const grey = dark ? "#77777e" : "#aeafb6";
  const edge = dark ? "#ffffff18" : "#19191918";
  const panel = dark ? "#191919" : "#fff";
  const digits = current.every(Number.isInteger) ? 0 : 2;
  const fmt = (v: number, compact = false) => {
    const amount = Math.abs(v).toLocaleString(
      "en-US",
      compact
        ? { notation: "compact", maximumSignificantDigits: 5 }
        : { minimumFractionDigits: digits, maximumFractionDigits: digits },
    );
    return `${v < 0 && Number(amount) !== 0 ? "−" : ""}${prefix}${amount}`;
  };
  return (
    <ProductStage
      scene={scene}
      inline={inline}
      designWidth={1080}
      designHeight={600}
    >
      <div
        style={{
          ...scene.panel,
          width: 896,
          height: 416,
          flexShrink: 0,
          padding: 24,
          borderColor: edge,
          borderRadius: 22,
          background: panel,
          boxShadow: inline
            ? "none"
            : dark
              ? "0 24px 60px #0006"
              : "0 24px 60px #0001",
          fontVariantNumeric: "tabular-nums",
          letterSpacing: "-.015em",
        }}
      >
        <div
          style={{ height: 24, display: "flex", gap: 22, alignItems: "center" }}
        >
          <span
            style={{ ...motionClip, flex: 1, fontSize: 19, fontWeight: 500 }}
          >
            {title}
          </span>
          {[currentLabel, previousLabel].map((label, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                opacity: i ? 1 : opacity,
                maxWidth: 200,
                fontSize: 15,
              }}
            >
              <span
                style={{
                  width: 18,
                  height: 3,
                  borderRadius: 2,
                  background: i ? grey : accent,
                  flexShrink: 0,
                }}
              />
              <span style={{ ...motionClip, color: i ? muted : scene.color }}>
                {label}
              </span>
            </div>
          ))}
        </div>
        <div style={{ position: "relative", height: 342 }}>
          <svg
            width={846}
            height={342}
            aria-hidden="true"
            style={{ display: "block" }}
          >
            <defs>
              <linearGradient
                id={id}
                gradientUnits="userSpaceOnUse"
                x1={0}
                x2={0}
                y1={top}
                y2={bottom}
              >
                <stop stopColor={accent} stopOpacity={0.28} />
                <stop offset="100%" stopColor={accent} stopOpacity={0.01} />
              </linearGradient>
            </defs>
            {ticks.map((v) => (
              <g key={v}>
                <line
                  x1={left}
                  x2={right}
                  y1={y(v)}
                  y2={y(v)}
                  stroke={edge}
                  strokeDasharray={v === 0 ? undefined : "4 4"}
                />
                <text x={0} y={y(v) + 5} fontSize={14} fill={muted}>
                  {fmt(v, true)}
                </text>
              </g>
            ))}
            <path
              d={trace(previous, y, 1).path}
              stroke={grey}
              strokeWidth={2.5}
              fill="none"
              strokeLinecap="round"
            />
            <path
              d={`${path} L${cx} ${bottom} H${left} Z`}
              fill={`url(#${id})`}
            />
            <g opacity={opacity}>
              <line
                x1={cx}
                x2={cx}
                y1={cy}
                y2={bottom}
                stroke={accent}
                strokeOpacity={0.65}
                strokeDasharray="3 4"
              />
              <path
                d={path}
                stroke={accent}
                strokeWidth={3.5}
                fill="none"
                strokeLinecap="round"
              />
              <circle cx={cx} cy={cy} r={13} fill={accent} opacity={0.18} />
              <circle
                cx={cx}
                cy={cy}
                r={6.5}
                fill={accent}
                stroke={panel}
                strokeWidth={2.5}
              />
            </g>
          </svg>
          {labels.map((label, i) => (
            <span
              key={i}
              style={{
                ...motionClip,
                position: "absolute",
                bottom: 0,
                left: x(labels.length === 1 ? 0.5 : i / (labels.length - 1)),
                transform: "translateX(-50%)",
                maxWidth: Math.min(80, (right - left) / labels.length),
                color: muted,
                fontSize: 14,
              }}
            >
              {label}
            </span>
          ))}
          <div
            style={{
              ...motionClip,
              position: "absolute",
              opacity,
              top: cy - 55,
              left: Math.min(787, Math.max(110, cx)),
              transform: "translateX(-50%)",
              maxWidth: 116,
              padding: "8px 13px",
              boxSizing: "border-box",
              background: dark ? "#303031" : "#fff",
              border: `1px solid ${edge}`,
              borderRadius: 10,
              boxShadow: dark ? "0 4px 12px #0004" : "0 4px 12px #0001",
              fontSize: 16,
              fontWeight: 600,
            }}
          >
            {fmt(value)}
          </div>
        </div>
      </div>
    </ProductStage>
  );
}
