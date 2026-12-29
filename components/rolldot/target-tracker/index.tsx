"use client";

import {
  motionClamp,
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type TargetTrackerId, targetTrackerTimeline } from "./timeline";

export interface TargetTrackerProps extends ProductMotionProps {
  /** Draws only the card, without the stage background, to place it in your own layout. */
  inline?: boolean;
  /** Amount where the progress starts. The card shows it as percent of the target, not as a number. */
  from?: number;
  /** Amount where the progress ends. Above the target, the dial stays full and the percent goes past 100. */
  to?: number;
  /** Goal amount that equals 100 percent, shown top right. Rounded, at least 1. */
  target?: number;
  /** Text before the target and the remaining amount, such as a currency sign. */
  prefix?: string;
  /** Heading in the top left of the card. */
  label?: string;
  /** Time for the dial to move from the start to the end amount, in frames at 30 fps. */
  duration?: number;
  /** Moves, trims or stretches single parts: "sweep". */
  timing?: Timing<TargetTrackerId>;
}

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export function TargetTracker(props: TargetTrackerProps) {
  const {
    inline = false,
    from = 80000,
    to = 96000,
    prefix = "$",
    label = "Revenue goal",
    accent = "#ff5834",
  } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    ink: props.ink ?? (dark ? "#fafafa" : "#191919"),
    background: props.background ?? (dark ? "#101010" : "#ececee"),
  });
  const timeline = useTimeline(
    targetTrackerTimeline,
    props,
    scene.length,
    props.timing,
  );
  const progress = motionEase(timeline.get("sweep").progress(scene.frame));
  const target = Math.max(1, Math.round(props.target ?? 100000));
  const value = Math.max(0, Math.round(from + (to - from) * progress));
  const ratio = value / target;
  const fill = motionClamp(ratio);
  const percent =
    value < target
      ? Math.min(99, Math.round(ratio * 100))
      : Math.round(ratio * 100);
  const digits = percent >= 10000 ? compact.format(percent) : String(percent);
  const gap = Math.abs(target - value);
  const amount = prefix + (gap >= 1000000 ? compact : whole).format(gap);
  const muted = dark ? "#99999f" : "#636369";

  return (
    <ProductStage
      scene={scene}
      inline={inline}
      designWidth={690}
      designHeight={390}
    >
      <div
        style={{
          ...scene.panel,
          position: "relative",
          width: 440,
          height: 220,
          padding: 24,
          borderColor: dark ? "#ffffff18" : "#19191918",
          borderRadius: 22,
          background: dark ? "#191919" : "#fff",
          boxShadow: inline
            ? "none"
            : dark
              ? "0 22px 54px #0006"
              : "0 20px 50px #18181c18",
          fontVariantNumeric: "tabular-nums",
          letterSpacing: "-.02em",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span
            style={{ ...motionClip, flex: 1, fontSize: 19, fontWeight: 500 }}
          >
            {label}
          </span>
          <span
            style={{
              ...motionClip,
              maxWidth: "48%",
              color: muted,
              fontSize: 16,
            }}
          >
            {prefix}
            {whole.format(target)}
          </span>
        </div>
        <svg
          aria-hidden="true"
          width="280"
          height="144"
          viewBox="-140 -138 280 144"
          style={{
            position: "absolute",
            bottom: 20,
            left: "50%",
            transform: "translateX(-50%)",
          }}
          strokeLinecap="round"
        >
          {Array.from({ length: 100 }, (_, i) => {
            const active = motionClamp(fill * 100 - i);
            const major = i % 10 === 0 || i === 99;
            return (
              <g
                key={i}
                transform={`rotate(${(i * 180) / 99})`}
                strokeWidth={major ? 2.6 : 2}
              >
                <path
                  d={major ? "M-130 0H-104" : "M-130 0H-110"}
                  stroke={dark ? "#414144" : "#dcdce1"}
                />
                <path
                  d={major ? "M-130 0H-104" : "M-130 0H-110"}
                  stroke={accent}
                  opacity={active}
                />
              </g>
            );
          })}
          <path
            d="M-100 0L-92 -4V4Z"
            transform={`rotate(${fill * 180})`}
            fill={scene.color}
          />
        </svg>
        <div
          style={{
            position: "absolute",
            bottom: 24,
            left: "50%",
            transform: "translateX(-50%)",
            width: 174,
            textAlign: "center",
          }}
        >
          <div
            style={{
              lineHeight: "54px",
              fontWeight: 600,
              fontSize: Math.min(50, 165 / digits.length),
              letterSpacing: "-.055em",
            }}
          >
            {digits}
            <span style={{ fontSize: ".68em", marginLeft: 2 }}>%</span>
          </div>
          <div
            style={{
              ...motionClip,
              fontSize: 15,
              lineHeight: "20px",
              color: muted,
            }}
          >
            {gap === 0 ? (
              "Goal reached"
            ) : (
              <>
                <span style={{ color: scene.color }}>{amount}</span>{" "}
                {value > target ? "over target" : "remaining"}
              </>
            )}
          </div>
        </div>
      </div>
    </ProductStage>
  );
}
