import {
  motionClamp,
  motionClip,
  motionEase,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { useTimeline } from "@/lib/rolldot/timeline";
import type { TargetTrackerProps } from ".";
import { targetTrackerTimeline } from "./timeline";

export const whole = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});
export const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

/** The props, with the usual value wherever nothing is given. */
export const filled = (props: TargetTrackerProps) => {
  const {
    inline = false,
    from = 80000,
    to = 96000,
    prefix = "$",
    label = "Revenue goal",
    theme = "dark",
    fontFamily = "Instrument Sans",
    accent = "#ff5834",
    scale = 1,
    delay = 0,
    speed = 1,
  } = props;
  return {
    ...props,
    inline,
    from,
    to,
    target: Math.max(1, Math.round(props.target ?? 100000)),
    prefix,
    label,
    theme,
    fontFamily,
    accent,
    scale,
    delay,
    speed,
  };
};

/** What the scene says about an amount. */
export const readingOf = (value: number, target: number, prefix: string) => {
  const ratio = value / target;
  const percent =
    value < target
      ? Math.min(99, Math.round(ratio * 100))
      : Math.round(ratio * 100);
  const digits = percent >= 10000 ? compact.format(percent) : String(percent);
  // As long as anything is missing, it does not say that nothing is.
  const gap =
    Math.abs(target - Math.round(value)) || (value === target ? 0 : 1);
  const amount = prefix + (gap >= 1000000 ? compact : whole).format(gap);
  const side = value > target ? "over target" : "remaining";
  return { ratio, digits, gap, amount, side };
};

/**
 * The flat card: what `inline` and a transparent background draw. Scenes that
 * only need the card import it from here and stay free of the glass.
 */
export function TargetTrackerCard(given: TargetTrackerProps) {
  const props = filled(given);
  const { from, to, target, prefix, label, accent, inline } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    ink: props.ink ?? (dark ? "#fafafa" : "#191919"),
    background: props.background ?? (dark ? "#101010" : "#ececee"),
  });
  const sweep = useTimeline(
    targetTrackerTimeline,
    props,
    scene.length,
    props.timing,
  ).get("sweep");
  const progress = motionEase(sweep.progress(scene.frame));
  const { ratio, digits, gap, amount, side } = readingOf(
    Math.max(0, Math.round(from + (to - from) * progress)),
    target,
    prefix,
  );
  const fill = motionClamp(ratio);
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
                <span style={{ color: scene.color }}>{amount}</span> {side}
              </>
            )}
          </div>
        </div>
      </div>
    </ProductStage>
  );
}
