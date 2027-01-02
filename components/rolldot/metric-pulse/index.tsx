"use client";

import { useId, useMemo } from "react";
import {
  motionClamp,
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { Slab, STONE } from "./slab";
import { type MetricPulseId, metricPulseTimeline } from "./timeline";

function numbers(input: string | number[] | undefined) {
  return typeof input === "string"
    ? input.split(",").map((token) => (token.trim() ? Number(token) : NaN))
    : input;
}

export interface MetricPulseProps extends ProductMotionProps {
  /** Draws only the flat card, without the stone slab, to place it in your own layout. */
  inline?: boolean;
  /** Makes the label and the percent badge of the flat card larger. */
  largeHeader?: boolean;
  /** Number where the count starts. The percent badge compares with it and is hidden when it is 0. */
  from?: number;
  /** Number where the count ends. */
  to?: number;
  /** Trend line data, as an array or comma-separated text. Needs at least two numbers, else it follows from and to. */
  values?: number[] | string;
  /** Gray comparison line with its own vertical scale that fades out, and it needs at least two values. */
  previous?: number[];
  /** Heading above the number. */
  label?: string;
  /** Text before the number, such as a currency sign. A minus sign stays in front of it. */
  prefix?: string;
  /** Text after the number, such as a unit. */
  suffix?: string;
  /** Digits after the decimal point, from 0 to 20. */
  decimals?: number;
  /** Time for the number to count and the line to draw, in frames at 30 fps. */
  duration?: number;
  /** Moves, trims or stretches single parts: "value", "sparkline". */
  timing?: Timing<MetricPulseId>;
}

const trend = [
  0, 0.08, 0.04, 0.2, 0.22, 0.16, 0.29, 0.41, 0.38, 0.32, 0.35, 0.49, 0.6, 0.54,
  0.58, 0.69, 0.76, 0.68, 0.64, 0.77, 0.87, 0.83, 0.91, 1,
];

// Cut the line at a fractional sample so the marker stays on the stroke.
function trace(samples: number[], progress: number) {
  let min = samples[0],
    max = samples[0];
  for (const sample of samples) {
    min = Math.min(min, sample);
    max = Math.max(max, sample);
  }
  const last = samples.length - 1;
  const x = (index: number) => 8 + (374 * index) / last;
  const y = (value: number) =>
    max === min ? 40 : 70 - (60 * (value - min)) / (max - min);
  const position = last * progress;
  const index = Math.min(last - 1, Math.floor(position));
  const tip =
    samples[index] + (samples[index + 1] - samples[index]) * (position - index);
  let d = `M8 ${y(samples[0])}`;
  for (let i = 1; i <= index; i++) d += ` L${x(i)} ${y(samples[i])}`;
  return { d: `${d} L${x(position)} ${y(tip)}`, x: x(position), y: y(tip) };
}

export function MetricPulse(props: MetricPulseProps) {
  const {
    inline = false,
    largeHeader = false,
    from = 80000,
    to = 96000,
    label = "Monthly revenue",
    prefix = "$",
    suffix = "",
    decimals = 0,
    accent = "#ff5834",
  } = props;
  const fillId = useId();
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    ink: props.ink ?? (dark ? "#fafafa" : "#191919"),
    background: props.background ?? (inline ? undefined : STONE[dark ? 0 : 1]),
  });
  const timeline = useTimeline(
    metricPulseTimeline,
    props,
    scene.length,
    props.timing,
  );
  // Alone in its frame the number is milled into a slab that breaks along the trend. Inline or on a transparent
  // background it is part of another picture: the bare card, flat and still.
  const alone = !inline && props.background !== "transparent";
  const passed = timeline.get("value").progress(scene.frame);
  // On the slab the count creeps up with the line, waits with it, and runs to the end when the slab gives way.
  const progress = !alone
    ? motionEase(passed)
    : passed >= 1
      ? 1
      : 0.22 * motionEase(passed / 0.68) +
        0.78 * (1 - (1 - motionClamp((passed - 0.77) / 0.2)) ** 3);
  const value = progress === 1 ? to : from + (to - from) * progress;
  const compare = (now: number, min = 0, max = 1) =>
    from === 0
      ? undefined
      : (((now - from) / Math.abs(from)) * 100).toLocaleString("en-US", {
          minimumFractionDigits: min,
          maximumFractionDigits: max,
          signDisplay: "exceptZero",
        });
  const percent = compare(value);
  const precision = Math.min(20, Math.max(0, Math.trunc(decimals)));
  const formatter = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
    signDisplay: "exceptZero",
  });
  const format = (n: number) => {
    const digits = formatter.format(n);
    return `${digits.startsWith("-") ? "-" : ""}${prefix}${digits.replace(/^[+-]/, "")}${suffix}`;
  };
  const chars = Math.max(format(from).length, format(to).length);
  const given =
    typeof props.values === "string" ? props.values : props.values?.join();
  const samples = useMemo(() => {
    const own = numbers(given)?.filter(Number.isFinite);
    return own && own.length > 1
      ? own
      : trend.map((t) => from + (to - from) * t);
  }, [given, from, to]);
  if (alone) {
    // As many digits as the end shows, so that nothing jumps while it counts.
    const places = compare(to)?.includes(".") ? 1 : 0;
    return (
      <Slab
        scene={scene}
        label={label}
        number={format(value)}
        widest={[format(from), format(to)].reduce((a, b) =>
          b.length > a.length ? b : a,
        )}
        percent={compare(value, places, places)}
        finalPercent={compare(to)}
        change={
          from === to
            ? 0
            : Math.sign(to - from) *
              (from === 0 ? 1 : Math.min(1, Math.abs((to - from) / from) / 0.2))
        }
        samples={samples}
        previous={props.previous}
        draw={timeline.get("sparkline")}
      />
    );
  }
  const line = trace(samples, timeline.get("sparkline").progress(scene.frame));
  const history = props.previous?.filter(Number.isFinite);
  const baseline = history && history.length > 1 ? trace(history, 1) : null;
  const edge = dark ? "#ffffff18" : "#19191918";
  const muted = dark ? "#99999f" : "#65656b";

  return (
    <ProductStage
      scene={scene}
      inline={inline}
      designWidth={720}
      designHeight={400}
    >
      <div
        style={{
          ...scene.panel,
          width: 440,
          height: largeHeader ? 226 : 220,
          flexShrink: 0,
          padding: 24,
          borderRadius: 22,
          borderColor: edge,
          background: dark ? "#191919" : "#ffffff",
          boxShadow: inline
            ? "none"
            : dark
              ? "0 22px 54px #0006"
              : "0 18px 48px #19191912",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            height: largeHeader ? 34 : 28,
            gap: 12,
          }}
        >
          <span
            style={{
              ...motionClip,
              color: muted,
              fontSize: largeHeader ? 25 : 19,
              fontWeight: 500,
              letterSpacing: "-.015em",
              flex: 1,
            }}
          >
            {label}
          </span>
          {percent && (
            <span
              style={{
                display: "flex",
                alignItems: "center",
                gap: 4,
                padding: "5px 10px",
                borderRadius: 99,
                background: edge,
                fontSize: largeHeader ? 22 : 16,
                letterSpacing: "-.01em",
                fontWeight: 600,
                maxWidth: 175,
              }}
            >
              {percent !== "0" && (
                <svg
                  aria-hidden="true"
                  width="17"
                  height="17"
                  viewBox="0 0 18 18"
                  style={{ flexShrink: 0 }}
                >
                  <path
                    d="M3 15 15 3M5 3h10v10"
                    transform={
                      value < from ? "translate(0 18) scale(1 -1)" : undefined
                    }
                    stroke={accent}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                </svg>
              )}
              <span style={motionClip}>{percent}%</span>
            </span>
          )}
        </div>
        <div
          style={{
            ...motionClip,
            fontSize: Math.min(56, 575 / chars),
            height: 62,
            lineHeight: "62px",
            fontWeight: 600,
            letterSpacing: "-.045em",
          }}
        >
          {format(value)}
        </div>
        <svg
          aria-hidden="true"
          width="390"
          height="80"
          viewBox="0 0 390 80"
          style={{ display: "block" }}
        >
          <defs>
            <linearGradient
              id={fillId}
              gradientUnits="userSpaceOnUse"
              x1="0"
              x2="0"
              y1="0"
              y2="80"
            >
              <stop stopColor={accent} stopOpacity=".28" />
              <stop offset="1" stopColor={accent} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M0 10H390M0 40H390M0 70H390"
            stroke={edge}
            strokeDasharray="3 5"
          />
          {baseline && (
            <path
              d={baseline.d}
              fill="none"
              stroke={muted}
              opacity={0.75 * (1 - progress)}
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          <g
            opacity={Math.min(
              1,
              timeline.get("sparkline").progress(scene.frame) * 12,
            )}
          >
            <path d={`${line.d} V80 H8 Z`} fill={`url(#${fillId})`} />
            <path
              d={line.d}
              fill="none"
              stroke={accent}
              strokeWidth="3"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <circle cx={line.x} cy={line.y} r="8" fill={accent} opacity=".2" />
            <circle cx={line.x} cy={line.y} r="4" fill={accent} />
          </g>
        </svg>
      </div>
    </ProductStage>
  );
}
