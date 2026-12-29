"use client";
import { useId } from "react";
import {
  motionClamp,
  motionClip,
  motionEase,
  motionSpring,
  type ProductMotionProps,
  ProductPointer,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type PlanSwitcherId, planSwitcherTimeline } from "./timeline";

export interface PlanSwitcherProps extends ProductMotionProps {
  /** Draws only the card, without backdrop or fit to the frame, so it can sit inside your own layout. */
  inline?: boolean;
  /** Plan name next to the logo mark. */
  plan?: string;
  /** Price per month on monthly billing. Rounded and clamped to 1 to 999. */
  monthly?: number;
  /** Price per month on yearly billing. Rounded, at least 0 and never more than `monthly`. */
  annualMonthly?: number;
  /** Currency sign in front of the amounts. */
  currency?: "$" | "€" | "£";
  /** Shows or hides the animated mouse pointer. */
  showPointer?: boolean;
  /** Moves, trims or stretches single parts: "enter", "select", "price", "savings". */
  timing?: Timing<PlanSwitcherId>;
}

// Each pane represents one month. The highlights follow the turn of the stack.
function YearStack({
  accent,
  open,
  turn,
}: {
  accent: string;
  open: number;
  turn: number;
}) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 400 330" width={400} height={330} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}glass`} x1="0%" y1="0%" x2="95%" y2="100%">
          <stop stopColor="#ffffff" stopOpacity=".96" />
          <stop offset=".26" stopColor={accent} stopOpacity=".94" />
          <stop offset=".58" stopColor={accent} stopOpacity=".42" />
          <stop offset="1" stopColor="#19184c" stopOpacity=".8" />
        </linearGradient>
        <linearGradient id={`${id}edge`}>
          <stop stopColor={accent} />
          <stop offset=".17" stopColor="#fff" />
          <stop offset=".49" stopColor={accent} />
          <stop offset=".8" stopColor="#fff" />
          <stop offset="1" stopColor={accent} />
        </linearGradient>
      </defs>
      {Array.from({ length: 12 }, (_, i) => {
        const h = i / 11;
        const sweep = motionEase((turn - h * 0.21) / 0.79);
        const angle = 26 + 13 * h + 12 * sweep + 82 * h * sweep;
        const y =
          171 + (0.5 - h) * (99 + 35 * open + 16 * Math.sin(turn * Math.PI));
        const shape = (
          <rect
            x={-103}
            y={-103}
            width={206}
            height={206}
            rx={36}
            transform={`rotate(${angle})`}
          />
        );
        return (
          <g key={h} transform={`translate(200 ${y}) scale(1 .53)`}>
            <g
              transform="translate(0 8)"
              fill="#1e1d51"
              fillOpacity=".56"
              stroke={accent}
              strokeWidth="2"
            >
              {shape}
            </g>
            <g
              fill={`url(#${id}glass)`}
              stroke={`url(#${id}edge)`}
              strokeWidth="3.3"
            >
              {shape}
            </g>
            <g
              transform="scale(.97)"
              fill="none"
              stroke="#fff"
              opacity=".34"
              strokeWidth="1.5"
            >
              {shape}
            </g>
          </g>
        );
      })}
    </svg>
  );
}

function planAmount(n: number | undefined, fallback: number) {
  return n === undefined || !Number.isFinite(n)
    ? fallback
    : Math.max(0, Math.min(999, Math.round(n)));
}

function PriceReel({ from, to, t }: { from: number; to: number; t: number }) {
  const before = String(from);
  const after = String(to).padStart(before.length, " ");
  return (
    <span
      style={{
        display: "inline-flex",
        fontVariantNumeric: "tabular-nums",
        lineHeight: 1.04,
      }}
    >
      {Array.from(before, (digit, i) => {
        const next = after[i],
          start = Number(digit),
          end = Number(next);
        const steps = (start - end + 10) % 10;
        const progress = motionEase((t - 0.05 * i) / 0.9);
        const width = next === " " ? 1 - motionEase((t - 0.45) / 0.55) : 1;
        return (
          <span
            key={before.length - i}
            style={{
              display: "block",
              height: "1.04em",
              width: `${width}ch`,
              overflow: "hidden",
            }}
          >
            <span
              style={{
                display: "block",
                transform: `translateY(${-progress * steps * 1.04}em)`,
              }}
            >
              {Array.from({ length: steps + 1 }, (_, k) => (
                <span
                  key={(start - k + 10) % 10}
                  style={{ display: "block", height: "1.04em" }}
                >
                  {(start - k + 10) % 10}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}

export function PlanSwitcher(props: PlanSwitcherProps) {
  const scene = useProductMotion({
    ...props,
    accent: props.accent ?? "#9984ff",
  });
  const { frame, length, dark, muted, edge, accent } = scene;
  const timeline = useTimeline(
    planSwitcherTimeline,
    props,
    length,
    props.timing,
  );
  const enter = motionEase(timeline.get("enter").progress(frame));
  const select = timeline.get("select");
  const move = motionEase(select.progress(frame));
  const price = timeline.get("price").progress(frame);
  const toggle = motionEase(price * 2.35);
  const leave = motionEase((price - 0.3) * 1.6);
  const saved = motionSpring(timeline.get("savings").progress(frame));
  const monthly = Math.max(1, planAmount(props.monthly, 49));
  const yearly = Math.min(monthly, planAmount(props.annualMonthly, 35));
  const savings = (monthly - yearly) * 12;
  const { currency = "$", plan = "Studio Pro", showPointer = true } = props;
  const amount = (v: number) => currency + v.toLocaleString("en-US");
  const total = monthly * 12 - Math.round(savings * motionEase(price));
  const annual = price >= 1;
  return (
    <ProductStage scene={scene} inline={props.inline}>
      <div
        style={{
          ...scene.panel,
          position: "relative",
          width: 912,
          height: 490,
          borderRadius: 40,
          background: dark ? "linear-gradient(125deg,#22222e,#101018)" : "#fff",
          transform: `perspective(1600px) translateY(${32 * (1 - enter)}px) rotateX(${8 * (1 - enter)}deg) scale(${0.91 + 0.09 * enter})`,
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 52,
            top: 58,
            width: 392,
            display: "flex",
            alignItems: "center",
            gap: 18,
            fontSize: 39,
            fontWeight: 650,
            letterSpacing: "-.055em",
          }}
        >
          <svg
            width="48"
            height="48"
            viewBox="0 0 48 48"
            fill="none"
            style={{ flexShrink: 0 }}
            aria-hidden="true"
          >
            <path d="M2 14 24 2 46 14 24 26Z" fill={accent} />
            <path
              d="M4 23 24 34 44 23M4 33 24 44 44 33"
              stroke={accent}
              strokeWidth={5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </svg>
          <span style={motionClip}>{plan}</span>
        </div>
        <div
          style={{
            position: "absolute",
            left: 52,
            top: 157,
            width: 392,
            height: 76,
            borderRadius: 24,
            background: dark ? "#09091288" : "#edeef6",
            display: "flex",
            boxShadow: `inset 0 0 0 1px ${edge}`,
          }}
        >
          <div
            style={{
              position: "absolute",
              left: 6 + 190 * toggle,
              top: 6,
              width: 190,
              height: 64,
              borderRadius: 19,
              background: dark ? "#393949" : "#fff",
              boxShadow: "0 2px 6px #0002,inset 0 1px 0 #ffffff31",
            }}
          />
          {["Monthly", "Yearly"].map((item, i) => (
            <span
              key={item}
              style={{
                width: "50%",
                position: "relative",
                textAlign: "center",
                lineHeight: "76px",
                fontSize: 26,
                fontWeight: 620,
                color: toggle > 0.5 === (i === 1) ? scene.color : muted,
              }}
            >
              {item}
            </span>
          ))}
        </div>
        <div
          style={{
            position: "absolute",
            left: 48,
            top: 267,
            display: "flex",
            alignItems: "center",
            fontWeight: 650,
            fontSize: monthly >= 100 ? 94 : 112,
            letterSpacing: "-.055em",
          }}
        >
          <span style={{ fontSize: ".7em", marginRight: 9 }}>{currency}</span>
          <PriceReel from={monthly} to={yearly} t={price} />
          <span
            style={{
              fontSize: 25,
              color: muted,
              fontWeight: 500,
              letterSpacing: "-.03em",
              marginLeft: 14,
              marginTop: 42,
            }}
          >
            / month
          </span>
        </div>
        <div
          style={{
            position: "absolute",
            left: 53,
            top: 404,
            fontSize: 25,
            color: muted,
          }}
        >
          {annual ? `Billed ${amount(yearly * 12)} yearly` : "Billed monthly"}
        </div>
        <div
          style={{
            position: "absolute",
            right: 16,
            top: 16,
            borderRadius: 28,
            width: 400,
            height: 456,
            overflow: "hidden",
            background: `radial-gradient(ellipse at 48% -14%, ${accent}, transparent 67%),linear-gradient(135deg,#252449,#101020)`,
            boxShadow: "inset 0 0 0 1px #ffffff18",
            color: "#fff",
          }}
        >
          <YearStack accent={accent} open={enter} turn={price} />
          <div
            style={{
              position: "absolute",
              bottom: 30,
              left: 30,
              right: 30,
              borderTop: "1px solid #ffffff27",
              paddingTop: 20,
            }}
          >
            <div style={{ fontSize: 21, color: "#dad9ed" }}>12-month total</div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                height: 51,
              }}
            >
              <span
                style={{
                  fontSize: 39,
                  fontWeight: 650,
                  letterSpacing: "-.05em",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {amount(total)}
              </span>
              {savings > 0 && (
                <span
                  style={{
                    fontSize: 21,
                    fontWeight: 620,
                    padding: "7px 14px",
                    borderRadius: 24,
                    color: "#9efad7",
                    background: "#50eebb1e",
                    opacity: motionClamp(saved),
                    transform: `scale(${0.7 + 0.3 * saved})`,
                  }}
                >
                  Save {amount(savings)}
                </span>
              )}
            </div>
          </div>
        </div>
        {showPointer && (
          <ProductPointer
            x={476 - 124 * move + 91 * leave}
            y={343 - 140 * move - 47 * Math.sin(Math.PI * move) + 74 * leave}
            age={frame - select.end}
            accent={accent}
            opacity={motionClamp(move * 4) * (1 - leave)}
          />
        )}
      </div>
    </ProductStage>
  );
}
