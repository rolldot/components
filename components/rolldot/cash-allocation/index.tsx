"use client";
import { useId } from "react";
import { AbsoluteFill } from "remotion";
import {
  allocation,
  backdrop,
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
import { type CashAllocationId, cashAllocationTimeline } from "./timeline";

export interface CashAllocationProps extends FinanceProps<CashAllocationId> {
  /** Heading above the two amounts. */
  title?: string;
  /** Money that the ring splits into two parts. Clamped to 0 through 99999999.99. */
  total?: number;
  /** Share of the total held back, in percent. Clamped to 0 through 100. */
  reservePercent?: number;
  /** Name of the held back part, shown with its share and amount. */
  reserveLabel?: string;
  /** Name of the remaining part, shown with its share and amount. */
  availableLabel?: string;
}
// Orthographic projection of a ribbed ring. The reserve lifts out of the stack.
function wedge(a: number, b: number) {
  const at = (d: number, r: number) => `${r * Math.cos(d)} ${r * Math.sin(d)}`;
  const large = b - a > Math.PI ? 1 : 0;
  return `M${at(a, 405)}A405 405 0 ${large} 1 ${at(b, 405)} L${at(b, 225)}A225 225 0 ${large} 0 ${at(a, 225)}Z`;
}
export function CashAllocation(props: CashAllocationProps) {
  const { durationInFrames } = useSceneConfig();
  const tl = useTimeline(
    cashAllocationTimeline,
    props,
    durationInFrames,
    props.timing,
  );
  const f = useFinanceFrame(
    props,
    tl,
    cashAllocationTimeline(props, { length: durationInFrames }).map(
      (e) => e.length,
    ),
  );
  const { accent = lime, currency = "USD" } = props;
  const uid = useId();
  const {
    total = 80000,
    reservePercent = 25,
    title = "Cash allocation",
    reserveLabel = "Reserved",
    availableLabel = "Available",
  } = props;
  const { percent, reserve, available } = allocation(total, reservePercent);
  const digits = decimals(reserve, available);
  const arc = ease(f, -9, 49),
    lift = smooth(f, 24, 44),
    turn = ease(f, -16, 115),
    v = ease(f, 19, 32);

  return (
    <FinanceStage {...props}>
      <AbsoluteFill>
        <div
          style={{
            ...backdrop,
            background:
              props.background ??
              "radial-gradient(ellipse at 70% 53%,#26352e,#0c1311 56%,#0a0f0d)",
          }}
        />
        <svg
          width="1920"
          height="1080"
          style={{ position: "absolute", inset: 0 }}
          aria-hidden="true"
        >
          <defs>
            {["silver", "acid"].map((name, i) => (
              <linearGradient
                key={name}
                id={uid + name}
                x1={0}
                y1={0}
                x2={1}
                y2={0.4}
              >
                {(i
                  ? ["#fff", accent, accent, "#ffffdb", accent]
                  : ["#a0aeac", "#f8fbfb", "#c1cfce", "#e6efec", "#909c97"]
                ).map((color, j) => (
                  <stop key={j} stopColor={color} offset={j / 4} />
                ))}
              </linearGradient>
            ))}
          </defs>
          {[0, 1].map((i) => {
            const start = -Math.PI * 0.62 + (1 - turn) * 2.1;
            const a =
                start + (i ? 0 : ((Math.PI * 2 * percent) / 100) * arc) + 0.009,
              b =
                start +
                (i ? (Math.PI * 2 * percent) / 100 : Math.PI * 2) * arc -
                0.009;
            if (b <= a) return null;
            const d = wedge(a, b);
            return (
              <g
                key={i}
                transform={`translate(${1325 + 37 * i * lift} ${545 - 138 * i * lift + (1 - arc) * 160}) scale(1.055 .68)`}
              >
                {range(26).map((n) => (
                  <g key={n} transform={`translate(0 ${(26 - n) * 7})`}>
                    <path d={d} fill={i ? accent : "#8a9995"} />
                    <path d={d} fill={ink} opacity={n % 2 ? 0.54 : 0.27} />
                  </g>
                ))}
                <path
                  d={d}
                  fill={`url(#${uid}${i ? "acid" : "silver"})`}
                  stroke="#ffffffba"
                  strokeWidth={2}
                />
                {range(144).map((n) => {
                  const theta = (n * Math.PI) / 72 + a;
                  if (theta > b) return null;
                  return (
                    <path
                      key={n}
                      d={`M${Math.cos(theta) * 369} ${Math.sin(theta) * 369}L${Math.cos(theta) * 396} ${Math.sin(theta) * 396}`}
                      stroke={ink}
                      strokeWidth={n % 6 === 0 ? 3 : 1.6}
                      opacity={0.45}
                    />
                  );
                })}
              </g>
            );
          })}
        </svg>
        <div style={{ position: "absolute", left: 135, top: 191 }}>
          <div
            style={{
              fontSize: fit(title, 86, 720),
              fontWeight: 530,
              letterSpacing: "-.06em",
              marginBottom: 68,
            }}
          >
            {title}
          </div>
          {[
            [reserveLabel, reserve, percent],
            [
              availableLabel,
              available,
              Math.round((100 - percent) * 100) / 100,
            ],
          ].map(([label, amount, share], i) => (
            <div
              key={i}
              style={{
                marginBottom: 53,
                opacity: i ? v : arc,
                transform: `translateY(${(1 - (i ? v : arc)) * 40}px)`,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  fontSize: fit(String(label), 42, 465),
                  gap: 18,
                  letterSpacing: "-.035em",
                  color: i ? "#d4dfdc" : accent,
                }}
              >
                <span
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: "50%",
                    background: "currentColor",
                  }}
                />
                {label} · {share}%
              </div>
              <div
                style={{
                  fontSize: fit(
                    money(Number(amount), currency, digits),
                    119,
                    665,
                  ),
                  fontWeight: 550,
                  lineHeight: 1.12,
                  letterSpacing: "-.064em",
                }}
              >
                {money(Number(amount) * arc, currency, digits)}
              </div>
            </div>
          ))}
        </div>
      </AbsoluteFill>
    </FinanceStage>
  );
}
