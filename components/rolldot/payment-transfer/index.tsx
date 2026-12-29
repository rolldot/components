"use client";
import { type ReactNode, useId } from "react";
import { AbsoluteFill } from "remotion";
import {
  backdrop,
  center,
  cents,
  ease,
  type FinanceProps,
  FinanceStage,
  fit,
  ink,
  lime,
  mark,
  money,
  paper,
  range,
  smooth,
  useFinanceFrame,
} from "@/lib/rolldot/finance-scene";
import { useSceneConfig } from "@/lib/rolldot/frame-rate";
import { useTimeline } from "@/lib/rolldot/timeline";
import { type PaymentTransferId, paymentTransferTimeline } from "./timeline";

export interface PaymentTransferProps extends FinanceProps<PaymentTransferId> {
  /** Name under the left circle, which shows the logo. */
  sender?: string;
  /** Name under the right circle. Its first letter is shown inside the circle. */
  recipient?: string;
  /** Large amount at the top, with cents. Clamped to 0 through 99999999.99. */
  amount?: number;
  /** Status line at the bottom while the payment is on its way. */
  pending?: string;
  /** Status line at the bottom once the payment has arrived. */
  complete?: string;
  /** SVG shapes for the mark in the sender circle, drawn in a 64 by 64 box. */
  logo?: ReactNode;
}
export function PaymentTransfer(props: PaymentTransferProps) {
  const { durationInFrames } = useSceneConfig();
  const tl = useTimeline(
    paymentTransferTimeline,
    props,
    durationInFrames,
    props.timing,
  );
  const f = useFinanceFrame(
    props,
    tl,
    paymentTransferTimeline(props, { length: durationInFrames }).map(
      (e) => e.length,
    ),
  );
  const { accent = lime, currency = "USD" } = props;
  const uid = useId();
  const {
    sender = "Rill",
    recipient = "Northline",
    amount = 6400,
    pending = "Sending payment",
    complete = "Payment delivered",
  } = props;
  const [whole, fraction] = money(cents(amount) / 100, currency, 2).split(".");
  const flow = smooth(f, 9, 59),
    arrived = ease(f, 65, 21);

  return (
    <FinanceStage {...props}>
      <AbsoluteFill>
        <div
          style={{
            ...backdrop,
            background:
              props.background ??
              `radial-gradient(ellipse at ${17 + flow * 66}% 51%,${accent}21, transparent 40%),${ink}`,
          }}
        />
        <svg
          width="1920"
          height="1080"
          aria-hidden="true"
          style={{ position: "absolute", inset: 0 }}
        >
          <defs>
            <pattern
              id={`${uid}-grid`}
              width="27"
              height="27"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="2" cy="2" r="1.5" fill="#abc2b835" />
            </pattern>
            <radialGradient id={`${uid}-spark`}>
              <stop stopColor="white" />
              <stop offset=".18" stopColor={accent} />
              <stop offset="1" stopColor={accent} stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${uid}-grid)`} />
          {range(51).map((i) => {
            const h = (i - 25) * 21;
            const d = `M320 539 C 700 ${540 + h} 1260 ${540 - h} 1600 539`;
            return (
              <g key={i}>
                <path
                  d={d}
                  fill="none"
                  stroke="#647771"
                  strokeOpacity=".5"
                  strokeWidth="1.4"
                />
                <path
                  d={d}
                  fill="none"
                  stroke={i % 4 ? accent : paper}
                  pathLength="1"
                  strokeDasharray=".10 1.5"
                  strokeDashoffset={
                    0.1 -
                    flow * 1.1 +
                    Math.sin(Math.PI * flow) * Math.cos(i * 0.21) * 0.082
                  }
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />
              </g>
            );
          })}
          <ellipse
            cx={320 + flow * 1280}
            cy={540}
            rx={155}
            ry={62}
            fill={`url(#${uid}-spark)`}
            opacity={Math.sin(Math.PI * flow)}
          />
        </svg>
        <div
          style={{
            position: "absolute",
            top: 112,
            width: "100%",
            textAlign: "center",
            fontSize: fit(whole, 137, 1235),
            fontWeight: 550,
            letterSpacing: "-.065em",
          }}
        >
          {whole}
          <span style={{ color: accent }}>.{fraction}</span>
        </div>
        {[sender, recipient].map((name, i) => (
          <div
            key={i}
            style={{
              ...center,
              position: "absolute",
              top: 540,
              left: i ? 1600 : 320,
            }}
          >
            {range(4).map((n) => (
              <div
                key={n}
                style={{
                  position: "absolute",
                  width: 257 + n * 34,
                  height: 257 + n * 34,
                  borderRadius: "50%",
                  border: `2px solid ${accent}`,
                  opacity: (i ? arrived : 1 - flow) * (0.65 - n * 0.14),
                  transform: `scale(${i ? 0.8 + arrived * 0.2 : 1 + 0.2 * flow})`,
                }}
              />
            ))}
            <div
              style={{
                ...center,
                position: "absolute",
                width: 220,
                height: 220,
                borderRadius: "50%",
                background:
                  i && arrived < 0.3
                    ? "linear-gradient(130deg,#48514d,#141b19)"
                    : accent,
                boxShadow: "0 22px 40px #0007,inset 0 2px 3px #ffffff77",
                fontSize: 107,
                fontWeight: 570,
                color: i && arrived < 0.3 ? paper : ink,
              }}
            >
              {i ? (
                Array.from(name ?? "")[0]
              ) : (
                <svg
                  width={104}
                  height={104}
                  viewBox="0 0 64 64"
                  fill={ink}
                  aria-hidden="true"
                >
                  {props.logo ?? mark}
                </svg>
              )}
            </div>
            <span
              style={{
                position: "absolute",
                top: 216,
                fontSize: fit(name ?? "", 51, 405),
                fontWeight: 520,
                letterSpacing: "-.04em",
                whiteSpace: "nowrap",
              }}
            >
              {name}
            </span>
          </div>
        ))}
        <div
          style={{
            ...center,
            position: "absolute",
            bottom: 139,
            width: "100%",
            color: accent,
            fontSize: fit(f < 67 ? pending : complete, 54, 1120),
            fontWeight: 500,
            letterSpacing: "-.035em",
          }}
        >
          {f < 67 ? pending : complete}
        </div>
      </AbsoluteFill>
    </FinanceStage>
  );
}
