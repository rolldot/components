"use client";

import { AbsoluteFill } from "remotion";
import {
  backdrop,
  center,
  cents,
  decimals,
  ease,
  type FinanceProps,
  FinanceStage,
  fit,
  ink,
  lime,
  money,
  range,
  smooth,
  useFinanceFrame,
} from "@/lib/rolldot/finance-scene";
import { useSceneConfig } from "@/lib/rolldot/frame-rate";
import { useTimeline } from "@/lib/rolldot/timeline";
import { type PaymentReceivedId, paymentReceivedTimeline } from "./timeline";

export interface PaymentReceivedProps extends FinanceProps<PaymentReceivedId> {
  /** Name of who paid, shown below the amount after the prefix. */
  payer?: string;
  /** Money received, counted up in the center. Clamped to 0 through 99999999.99. */
  amount?: number;
  /** Heading above the amount, next to the round arrow icon. */
  label?: string;
  /** Words in front of the payer name, on the same line. */
  prefix?: string;
  /** Moves everything up and out at the end instead of turning the arrow into a check mark. */
  exit?: boolean;
}
export function PaymentReceived(props: PaymentReceivedProps) {
  const { durationInFrames } = useSceneConfig();
  const tl = useTimeline(
    paymentReceivedTimeline,
    props,
    durationInFrames,
    props.timing,
  );
  const f = useFinanceFrame(
    props,
    tl,
    paymentReceivedTimeline(props, { length: durationInFrames }).map(
      (e) => e.length,
    ),
  );
  const { accent = lime, currency = "USD" } = props;

  const {
    amount = 24000,
    payer = "Meridian",
    label = "Payment received",
    prefix = "From",
  } = props;
  const value = cents(amount) / 100;
  const final = money(value, currency, decimals(value));
  const x = ease(f, -4, 40),
    count = props.exit ? x : smooth(f, -4, 44),
    rise = props.exit ? ease(f, 14, 26) : smooth(f, 44, 26),
    confirm = props.exit ? 0 : smooth(f, 74, 18),
    t = props.exit ? smooth(f, 74, 34) : 0;
  return (
    <FinanceStage {...props}>
      <AbsoluteFill style={{ ...center, color: ink }}>
        <div style={{ ...backdrop, background: props.background ?? accent }} />
        <svg
          aria-hidden="true"
          width={1920}
          height={1080}
          overflow="visible"
          style={{ position: "absolute", inset: 0 }}
        >
          {range(60).map((i) => (
            <ellipse
              key={i}
              cx={960}
              cy={600}
              rx={720 + 14 * i + 90 * x}
              ry={280 + 12 * i + 90 * x}
              fill="none"
              stroke={ink}
              transform={`rotate(${-15 + i * 0.45 + f * 0.08} 960 600)`}
              strokeOpacity={0.13}
              strokeWidth={1.5}
            />
          ))}
        </svg>
        <div
          style={{
            ...center,
            flexDirection: "column",
            gap: 25,
            transform: `translateY(calc(${(1 - x) * 100 - 800 * t}px - var(--spare-y, 0px) * ${t})) scale(${0.85 + 0.15 * x})`,
          }}
        >
          <div
            style={{
              ...center,
              gap: 20,
              fontSize: fit(label, 51, 965),
              fontWeight: 520,
              letterSpacing: "-.04em",
            }}
          >
            <span
              style={{
                ...center,
                background: ink,
                color: accent,
                width: 76,
                height: 76,
                borderRadius: "50%",
                position: "relative",
                fontSize: 52,
                transform: `rotate(${45 * (1 - x)}deg)`,
              }}
            >
              <span style={{ opacity: 1 - confirm }}>{"↙\ufe0e"}</span>
              {confirm > 0 && (
                <svg
                  aria-hidden="true"
                  width="48"
                  height="48"
                  viewBox="0 0 48 48"
                  style={{ position: "absolute" }}
                >
                  <path
                    d="M7 25l11 11 23-25"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pathLength={1}
                    strokeDasharray={1}
                    strokeDashoffset={1 - confirm}
                  />
                </svg>
              )}
            </span>
            {label}
          </div>
          <div
            style={{
              fontWeight: 560,
              fontSize: fit(`+${final}`, 248, 1340),
              lineHeight: 1.04,
              letterSpacing: "-.075em",
              opacity: x,
            }}
          >
            +{money(value * count, currency, decimals(value))}
          </div>
          <div
            style={{
              fontSize: fit(payer, 58, 810),
              opacity: rise,
              letterSpacing: "-.04em",
              transform: `translateY(${(1 - rise) * 50}px)`,
            }}
          >
            {prefix} {payer}
          </div>
        </div>
      </AbsoluteFill>
    </FinanceStage>
  );
}
