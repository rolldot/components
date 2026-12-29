"use client";
import { useId } from "react";
import { AbsoluteFill } from "remotion";
import {
  backdrop,
  cashSeries,
  center,
  decimals,
  ease,
  type FinanceProps,
  FinanceStage,
  fit,
  ink,
  lime,
  money,
  paper,
  range,
  smooth,
  useFinanceFrame,
} from "@/lib/rolldot/finance-scene";
import { useSceneConfig } from "@/lib/rolldot/frame-rate";
import { useTimeline } from "@/lib/rolldot/timeline";
import { type CashFlowId, cashFlowTimeline } from "./timeline";

export interface CashFlowProps extends FinanceProps<CashFlowId> {
  /** Heading above the large balance. */
  title?: string;
  /** Balance at the start of the line. Clamped to 0 through 99999999.99. */
  opening?: number;
  /** Money received, which makes the line rise. Clamped to 0 through 99999999.99. */
  income?: number;
  /** Money paid, which makes the line fall. Clamped to 0 through 99999999.99. */
  expense?: number;
  /** Three captions on the chart, for the opening balance, the money in and the money out. */
  labels?: readonly [string, string, string];
  /** Labels along the bottom of the chart, spread evenly from left to right. */
  ticks?: readonly string[];
}
export function CashFlow(props: CashFlowProps) {
  const { durationInFrames } = useSceneConfig();
  const tl = useTimeline(
    cashFlowTimeline,
    props,
    durationInFrames,
    props.timing,
  );
  const f = useFinanceFrame(
    props,
    tl,
    cashFlowTimeline(props, { length: durationInFrames }).map((e) => e.length),
  );
  const { accent = lime, currency = "USD" } = props;
  const uid = useId();
  const {
    opening = 62400,
    income = 24000,
    expense = 6400,
    title = "Cash balance",
    labels = ["Opening", "Received", "Paid"],
    ticks = ["08:00", "10:00", "12:00", "14:00", "16:00"],
  } = props;
  const balances = cashSeries(opening, income, expense);
  const digits = decimals(balances.opening, balances.income, balances.bill);
  const format = (n: number) => money(n, currency, digits);
  const draw = ease(f, -4, 33),
    a = smooth(f, 29, 17),
    b = smooth(f, 76, 13),
    pull = ease(f, -7, 54);
  const rise = a * a * (3 - 2 * a),
    fall = b * b * (3 - 2 * b);
  const value =
    balances.opening + balances.income * rise - balances.bill * fall;

  const x =
      260 +
      draw * 340 +
      45 * (1 - (1 - a) ** 3 + a ** 3) +
      375 * smooth(f, 46, 22) +
      45 * (1 - (1 - b) ** 3 + b ** 3) +
      410 * smooth(f, 89, 20),
    y =
      balances.first +
      (balances.high - balances.first) * rise +
      (balances.last - balances.high) * fall;
  const curve = `M-50 ${balances.first} H600 C645 ${balances.first} 645 441 690 441 H1065 C1110 441 1110 ${balances.last} 1155 ${balances.last} H1750`;
  return (
    <FinanceStage {...props}>
      <AbsoluteFill style={{ color: ink }}>
        <div style={{ ...backdrop, background: props.background ?? paper }} />
        <div
          style={{
            position: "absolute",
            inset: 0,
            transform: `translateX(${(1 - pull) * 110}px) scale(${1.15 - 0.15 * pull + 0.026 * fall})`,
          }}
        >
          <div
            style={{
              position: "absolute",
              top: 112,
              left: 158,
              fontSize: fit(title, 51, 1000),
              letterSpacing: "-.045em",
              fontWeight: 520,
            }}
          >
            {title}
          </div>
          <div
            style={{
              position: "absolute",
              top: 166,
              left: 150,
              fontSize: Math.min(
                ...[
                  balances.opening,
                  balances.opening + balances.income,
                  balances.closing,
                ].map((v) => fit(format(v), 162, 940)),
              ),
              fontWeight: 580,
              letterSpacing: "-.069em",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {format(value)}
          </div>
          <div
            style={{
              ...center,
              position: "absolute",
              right: 157,
              top: 170,
              padding: "20px 34px",
              borderRadius: 60,
              background: ink,
              color: paper,
              gap: 16,
              fontSize: 40,
              letterSpacing: "-.035em",
            }}
          >
            <span style={{ color: accent }}>
              {value < balances.opening
                ? "↘\ufe0e"
                : value === balances.opening
                  ? "→"
                  : "↗\ufe0e"}
            </span>{" "}
            {format(value - balances.opening)} net
          </div>
          <svg
            width={1920}
            height={1080}
            aria-hidden="true"
            style={{ position: "absolute", inset: 0 }}
          >
            <defs>
              <clipPath id={`${uid}-area`}>
                <rect x="152" y="350" width={x - 152} height={554} />
              </clipPath>
              <linearGradient id={`${uid}-tint`} x1="0" x2="0" y1="0" y2="1">
                <stop stopColor={accent} />
                <stop offset="1" stopColor={accent} stopOpacity=".05" />
              </linearGradient>
              <pattern
                width="10"
                height="10"
                patternUnits="userSpaceOnUse"
                id={`${uid}-slanted`}
                patternTransform="rotate(32)"
              >
                <path
                  d="M1 0V10"
                  stroke={ink}
                  opacity=".16"
                  strokeWidth="1.5"
                />
              </pattern>
            </defs>
            {range(6).map((i) => (
              <path
                key={i}
                d={`M152 ${393 + i * 102}H1768`}
                stroke="#15212228"
                strokeDasharray="9 10"
                strokeWidth="2"
              />
            ))}
            <g clipPath={`url(#${uid}-area)`}>
              <path d={`${curve} V905 H-50 Z`} fill={`url(#${uid}-tint)`} />
              <path d={`${curve} V905 H-50 Z`} fill={`url(#${uid}-slanted)`} />
              <path d={curve} strokeWidth="10" fill="none" stroke={ink} />
            </g>
            <path
              d={`M${x} ${y}V904`}
              stroke={ink}
              strokeDasharray="6 8"
              strokeWidth={2}
            />
            <circle cx={x} cy={y} r={32} fill={ink} opacity=".1" />
            <circle
              cx={x}
              cy={y}
              r="17"
              stroke={ink}
              strokeWidth="8"
              fill={accent}
            />
          </svg>
          {labels.map((label, i) => {
            const v = [draw, smooth(f, 47, 17), smooth(f, 91, 16)][i],
              val = [
                format(balances.opening),
                `+${format(balances.income)}`,
                `−${format(balances.bill)}`,
              ][i];
            return (
              <div
                key={i}
                style={{
                  textAlign: "center",
                  position: "absolute",
                  left: [400, 878, 1365][i],
                  top: [
                    balances.first > 540
                      ? balances.first - 135
                      : balances.first + 75,
                    535,
                    balances.last > 700
                      ? balances.last - 135
                      : balances.last + 75,
                  ][i],
                  transform: `translate(-50%,${(1 - v) * 25}px)`,
                  opacity: v,
                }}
              >
                <div
                  style={{
                    fontWeight: 560,
                    fontSize: fit(val, 57, 360),
                    letterSpacing: "-.05em",
                  }}
                >
                  {val}
                </div>
                <div
                  style={{
                    fontSize: fit(label, 35, 350),
                    letterSpacing: "-.03em",
                    color: "#4a5b54",
                  }}
                >
                  {label}
                </div>
              </div>
            );
          })}
          <div
            style={{
              position: "absolute",
              bottom: 102,
              left: 152,
              right: 152,
              display: "flex",
              justifyContent: "space-between",
              fontSize: 30,
              color: "#4b5b54",
            }}
          >
            {ticks.map((v, i) => (
              <span key={i}>{v}</span>
            ))}
          </div>
        </div>
      </AbsoluteFill>
    </FinanceStage>
  );
}
