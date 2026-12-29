"use client";
import { type ReactNode, useId } from "react";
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
  mark,
  money,
  paper,
  range,
  smooth,
  useFinanceFrame,
  Wordmark,
} from "@/lib/rolldot/finance-scene";
import { useSceneConfig } from "@/lib/rolldot/frame-rate";
import { useTimeline } from "@/lib/rolldot/timeline";
import { type PaymentCardId, paymentCardTimeline } from "./timeline";

export interface PaymentCardProps extends FinanceProps<PaymentCardId> {
  /** "title" shows two lines and the card, "balance" an amount and the card, "end" logo and closing line. */
  mode?: "title" | "balance" | "end";
  /** Company name on the card and next to the logo. */
  brand?: string;
  /** Card digits. Only the last four digits are shown, padded with zeros. */
  lastFour?: string;
  /** First large line. Used only in mode "title". */
  headline?: string;
  /** Second large line, in the accent color. Used only in mode "title". */
  feature?: string;
  /** Small label above the amount. Used only in mode "balance". */
  caption?: string;
  /** Amount of money in the chosen currency, from 0 to 99999999.99. Used only in mode "balance". */
  balance?: number;
  /** Line under the company name. Used only in mode "end". */
  cta?: string;
  /** At the end the card grows toward the camera and the text slides out. Used only in mode "title". */
  zoomOut?: boolean;
  /** Your own logo as SVG shapes for a 64 x 64 view box. It takes the accent color. */
  logo?: ReactNode;
}
// The same family of engraved curves appears on the card and the closing frame.
function Etching({ accent, phase }: { accent: string; phase: number }) {
  const uid = useId();
  return (
    <svg
      data-card-engraving=""
      viewBox="0 0 920 576"
      width="100%"
      height="100%"
      style={{ position: "absolute", inset: 0 }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-foil`} x1="0%" y1="0%" x2="95%" y2="35%">
          {[
            "#899394",
            "#dce6e6",
            "#73817d",
            "#fafcf8",
            accent,
            "#f7ffde",
            accent,
          ].map((c, i) => (
            <stop key={i} offset={i / 6} stopColor={c} />
          ))}
        </linearGradient>
      </defs>
      <g fill="none" stroke={`url(#${uid}-foil)`}>
        {range(84).map((i) => {
          const u = i / 83;
          const lift = 47 * Math.sin(u * 4 + phase);
          return (
            <path
              key={i}
              strokeOpacity={0.28 + u * 0.71}
              strokeWidth={1.15 + u * 1.35}
              d={`M-85 ${362 + 375 * u} C 290 ${260 + 640 * u} ${490 - 320 * u} ${670 - 370 * u + lift} ${615 - 125 * u} ${320 - 260 * u + lift} S ${755 + 95 * u} ${-188 + 600 * u} 1010 ${32 + 460 * u}`}
            />
          );
        })}
      </g>
    </svg>
  );
}

function MetalCard({
  lastFour,
  mark,
  brand,
  accent,
  phase,
}: {
  brand: string;
  accent: string;
  phase: number;
  lastFour: string;
  mark: ReactNode;
}) {
  const uid = useId();
  const shine = 18 + 63 * Math.sin(phase);
  return (
    <div
      style={{
        width: 920,
        height: 576,
        position: "relative",
        borderRadius: 48,
        background:
          "linear-gradient(120deg,#eef1ed,#77807a 22%,#fff 42%,#535b59 66%,#d9dfda)",
        boxShadow:
          "1px 3px 0 #434b49, 2px 6px 0 #a6ada8, 3px 9px 0 #535b58,0 72px 95px #000b",
        padding: "var(--card-rim, 3px)",
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          position: "relative",
          borderRadius: 46,
          overflow: "hidden",
          background:
            "repeating-linear-gradient(2deg,#fafafa08 0 1px,transparent 1px 3px), linear-gradient(130deg,#4d5652,#1e2523 39%,#0d1311 63%,#343f39)",
        }}
      >
        <Etching accent={accent} phase={phase} />
        <div style={{ position: "absolute", left: 55, top: 51 }}>
          <Wordmark {...{ brand, mark, accent }} size={fit(brand, 68, 470)} />
        </div>
        <svg
          width="176"
          height="96"
          viewBox="0 0 176 96"
          style={{ position: "absolute", top: 226, left: 64 }}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`${uid}-chip`} x1="0" x2="1" y1="0" y2="1">
              {["#858d84", "#fffef4", "#9da39c", "#e2e4df", "#9ca498"].map(
                (c, i) => (
                  <stop key={i} offset={i / 4} stopColor={c} />
                ),
              )}
            </linearGradient>
          </defs>
          <g stroke="#484e49" strokeWidth="2">
            <rect
              x="2"
              y="2"
              width="116"
              height="92"
              rx="18"
              fill={`url(#${uid}-chip)`}
            />
            <path
              d="M22 2L39 20H80L98 2M22 94L39 76H80L98 94M39 20Q23 50 39 76M80 20Q96 50 80 76M2 32H34M2 62H34M86 32H118M86 62H118"
              fill="none"
            />
          </g>
          {[0, 1, 2, 3].map((i) => (
            <path
              key={i}
              d={`M${137 + i * 9} ${41 - 6 * i} q${4 + 3 * i} ${7 + 6 * i} 0 ${14 + 12 * i}`}
              fill="none"
              stroke="white"
              strokeLinecap="round"
              strokeWidth={3}
            />
          ))}
        </svg>
        <div
          style={{
            position: "absolute",
            left: 60,
            bottom: 56,
            fontSize: 32,
            letterSpacing: 4,
            fontWeight: 550,
            textShadow: "0 1px 6px #000,0 0 15px #101412",
          }}
        >
          •••• {lastFour}
        </div>
        <div
          style={{
            position: "absolute",
            right: 48,
            bottom: 44,
            width: 86,
            height: 86,
            borderRadius: "50%",
            background: accent,
            boxShadow: "-42px 0 0 #ffffffe0",
          }}
        />
        <AbsoluteFill
          style={{
            background: `linear-gradient(115deg,transparent ${shine - 35}%,#fff1 ${shine - 16}%,#fff3 ${shine}%,transparent ${shine + 23}%)`,
          }}
        />
      </div>
    </div>
  );
}

export function PaymentCard(props: PaymentCardProps) {
  const { durationInFrames } = useSceneConfig();
  const tl = useTimeline(
    paymentCardTimeline,
    props,
    durationInFrames,
    props.timing,
  );
  const f = useFinanceFrame(
    props,
    tl,
    paymentCardTimeline(props, { length: durationInFrames }).map(
      (e) => e.length,
    ),
  );
  const { accent = lime, currency = "USD" } = props;
  const {
    brand = "Rill",
    headline = "Cash flow,",
    feature = "in focus.",
    lastFour = "0842",
    mode = "title",
    balance = 60000,
    caption = "Available to spend",
    cta = "See where your money goes.",
  } = props;
  const closing = mode === "balance";
  const logo = props.logo ?? mark;
  const t = ease(f, -6, 49),
    drift = smooth(f, 0, 108),
    push = closing || !props.zoomOut ? 0 : smooth(f, 86, 22);
  if (mode === "end")
    return (
      <FinanceStage {...props}>
        <Closing
          brand={brand}
          accent={accent}
          cta={cta}
          mark={logo}
          frame={f}
          background={props.background}
        />
      </FinanceStage>
    );
  return (
    <FinanceStage {...props}>
      <AbsoluteFill>
        <div
          style={{
            ...backdrop,
            background:
              props.background ??
              `radial-gradient(ellipse at 87% 45%,${accent}23,transparent 53%),linear-gradient(120deg,#0b100f,#111916 72%,#151c1a)`,
          }}
        />
        {!closing && (
          <div style={{ position: "absolute", left: 128, top: 100 }}>
            <Wordmark
              {...{ brand, accent, mark: logo }}
              size={fit(brand, 64, 700)}
            />
          </div>
        )}
        <div
          style={{
            position: "absolute",
            left: 126,
            top: closing ? 337 : 346,
            transform: `translateX(${-530 * push}px)`,
            opacity: 1 - push,
          }}
        >
          {(closing
            ? [
                caption,
                money(cents(balance) / 100, currency, decimals(balance)),
              ]
            : [headline, feature]
          ).map((line, i) => {
            const v = ease(f, i * 6 - 4, 29);
            return (
              <div
                key={i}
                style={{
                  opacity: v,
                  transform: `translateY(${(1 - v) * 84}px)`,
                  fontSize: fit(line, closing && !i ? 60 : 175, 735),
                  fontWeight: closing && !i ? 460 : 560,
                  lineHeight: 1.04,
                  letterSpacing: "-.057em",
                  color: i ? accent : paper,
                  marginBottom: closing ? 26 : 0,
                }}
              >
                {line}
              </div>
            );
          })}
        </div>
        <div
          style={{
            position: "absolute",
            left: 901,
            top: 250,
            transform: `perspective(2200px) translateX(${(1 - t) * 420 - 330 * push}px) rotateZ(${-16 + 8 * drift}deg) rotateY(${(closing ? 1 : -1) * ((1 - t) * 68 + 24 - 18 * drift)}deg) rotateX(${18 - 14 * drift}deg) scale(${0.856 + 0.08 * drift + push * 2.7})`,
          }}
        >
          <MetalCard
            lastFour={lastFour.replace(/\D/g, "").slice(-4).padStart(4, "0")}
            mark={logo}
            {...{ brand, accent }}
            phase={(closing ? 1.6 : -0.85) + f * 0.031}
          />
        </div>
      </AbsoluteFill>
    </FinanceStage>
  );
}

function Closing({
  brand,
  accent,
  cta,
  mark,
  frame: f,
  background,
}: {
  brand: string;
  accent: string;
  cta: string;
  mark: ReactNode;
  frame: number;
  background?: string;
}) {
  const v = ease(f, 0, 29),
    w = ease(f, 11, 28);
  return (
    <AbsoluteFill style={{ ...center, gap: 44 }}>
      <div style={{ ...backdrop, background: background ?? ink }} />
      <div
        style={{
          position: "absolute",
          inset: "-420px -500px",
          opacity: 0.18,
          transform: `translateY(${250 + 160 * v}px) rotate(-13deg)`,
        }}
      >
        <Etching accent={accent} phase={f * 0.014} />
      </div>
      <div
        style={{
          transform: `translateY(${40 - 40 * v}px) scale(${0.85 + 0.15 * v})`,
          opacity: v,
        }}
      >
        <Wordmark
          brand={brand}
          mark={mark}
          size={fit(brand, 198, 1120)}
          accent={accent}
        />
      </div>
      <div
        style={{
          fontWeight: 460,
          letterSpacing: "-.045em",
          fontSize: fit(cta, 65, 1360),
          color: accent,
          opacity: w,
          transform: `translateY(${(1 - w) * 38}px)`,
        }}
      >
        {cta}
      </div>
    </AbsoluteFill>
  );
}
