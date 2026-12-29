"use client";
import { useId } from "react";
import {
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductPointer,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import {
  type AdaptivePlanId,
  adaptivePlanTimeline,
  planSteps,
} from "./timeline";

export interface AdaptivePlanProps extends ProductMotionProps {
  /** Four task names. The first three show at once, the fourth is added later. Empty ones use the sample text. */
  steps?: string[];
  /** Follow-up message that gets sent in the input field. */
  prompt?: string;
  /** Heading of the project window. */
  title?: string;
  /** Heading of the report that opens at the end. */
  report?: string;
  /** Time label in the folder path and at the top of the report. */
  period?: string;
  /** Name of the first bar in the report chart. */
  firstLabel?: string;
  /** Value of the first bar in percent. Rounded and clamped to 0 to 100. */
  firstRate?: number;
  /** Name of the second bar in the report chart. */
  secondLabel?: string;
  /** Value of the second bar in percent. Rounded and clamped to 0 to 100. */
  secondRate?: number;
  /** Moves, trims or stretches single parts: "send", "insert", "measure", "draft", "compare", "open", "bars". */
  timing?: Timing<AdaptivePlanId>;
}

const row = { display: "flex", alignItems: "center", gap: 15 };
const percent = (n: number) =>
  Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : 0;

function Tick({
  fill,
  active,
  accent,
  edge,
  frame,
}: {
  fill: number;
  active: boolean;
  accent: string;
  edge: string;
  frame: number;
}) {
  return (
    <svg
      aria-hidden="true"
      width="36"
      height="36"
      viewBox="0 0 30 30"
      style={{
        flexShrink: 0,
        transform: `scale(${1 + 0.14 * Math.sin(Math.PI * fill)})`,
      }}
    >
      <circle
        cx="15"
        cy="15"
        r="11.5"
        stroke={edge}
        strokeWidth="2"
        fill="none"
      />
      {active && (
        <circle
          cx="15"
          cy="15"
          r="11.5"
          fill="none"
          stroke={accent}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeDasharray="32 41"
          transform={`rotate(${frame * 9} 15 15)`}
        />
      )}
      <circle cx="15" cy="15" r={12.5 * motionEase(fill * 1.6)} fill={accent} />
      <path
        d="M9 15l4 4 8-8"
        fill="none"
        stroke="white"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.7"
        pathLength="1"
        strokeDasharray="1"
        strokeDashoffset={1 - motionEase((fill - 0.25) / 0.75)}
        opacity={fill}
      />
    </svg>
  );
}

// The folios shift apart as the assistant builds the deck.
function Folios({ accent, phase }: { accent: string; phase: number }) {
  const uid = useId();
  return (
    <svg
      aria-hidden="true"
      width="297"
      height="170"
      viewBox="0 -29 363 225"
      style={{ position: "absolute", top: 0, right: 0 }}
    >
      <defs>
        <linearGradient id={`${uid}paper`} x1="0" x2="1" y1="0" y2=".6">
          <stop stopColor="#f6fffe" />
          <stop offset=".14" stopColor="#bffff2" />
          <stop offset=".63" stopColor={accent} />
          <stop offset="1" stopColor="#045475" />
        </linearGradient>
        <linearGradient id={`${uid}edge`} x1="0" x2="1" y1="0" y2="0">
          <stop stopColor="#a1fff8" />
          <stop offset=".45" stopColor="#013544" />
          <stop offset=".97" stopColor={accent} />
          <stop offset="1" stopColor="#b5fff8" />
        </linearGradient>
        <linearGradient id={`${uid}shine`} x1="0.05" x2="0.8" y1=".1" y2="1">
          <stop stopColor="white" stopOpacity=".84" />
          <stop offset=".38" stopColor="#c9fcff" stopOpacity=".07" />
          <stop offset=".93" stopColor="#003557" stopOpacity=".44" />
        </linearGradient>
      </defs>
      {Array.from({ length: 9 }, (_, i) => {
        const sheet = i;
        const lift = sheet * (6.7 + 2.4 * phase);
        return (
          <g
            key={sheet}
            transform={`translate(${63 + sheet * (4.6 + phase * 1.6)} ${79 - lift}) rotate(${sheet * (1.15 + phase)} 123 48)`}
          >
            <path
              d="M0 39V35L242 48v4q0 4-6 7l-108 47q-8 3-16 0L6 46q-6-3-6-7"
              fill={`url(#${uid}edge)`}
            />
            <path
              d="M6 31 116 -10q8-3 15 1L237 43q10 5 0 10L128 101q-8 3-16 0L5 41q-10-6 1-10"
              fill={`url(#${uid}paper)`}
              stroke="#deffff"
              strokeWidth="1.15"
            />
            <path
              d="M6 31 116 -10q8-3 15 1L237 43q10 5 0 10L128 101q-8 3-16 0L5 41q-10-6 1-10"
              fill={`url(#${uid}shine)`}
            />
            {sheet === 8 && (
              <g
                transform="matrix(.9 .47 -.92 .38 123 4)"
                fill="white"
                opacity=".77"
              >
                <path d="M0 0H44V7H0zM0 14H79V17H0zM0 21H61V24H0z" />
                <path fillRule="evenodd" d="M0 36H104V101H0zM2 38V99H102V38z" />
                <path d="M10 90V75h11v15zM28 90V62h11v28zM46 90V68h11v22zM64 90V54h11v36zM82 90V45h11v45z" />
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function Tool({ i }: { i: number }) {
  return (
    <svg
      aria-hidden="true"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d={
          [
            "M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0m0 0v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0",
            "M4 20h4L20 8l-4-4L4 16zM12 8l4 4M6 9V3M3 6h6M18 15v6M15 18h6",
            "M6 3H14L20 9V21H4V3zM14 3V9H20M8 13h8M8 17h6",
            "M4 20v-7h4v7H4zm6 0V4h4v16h-4zm6 0V9h4v11h-4z",
          ][i]
        }
      />
    </svg>
  );
}

type Series = { label: string; rate: number; color: string };
// An orthographic projection of a fluted acrylic column. The silhouette,
// contact shadow and reflections all use the same moving top plane.
function Column({
  series,
  x,
  draw,
  dark,
}: {
  series: Series;
  x: number;
  draw: number;
  dark: boolean;
}) {
  const uid = useId();
  const material = (key: string) => `url(#${uid}${key})`;
  const h = series.rate * 2.19 * draw;
  const y = 300 - h;
  const tone = series.color;
  const surface = `M-88 ${y}a88 25 0 0 0 176 0V300a88 25 0 0 1-176 0Z`;
  return (
    <g transform={`translate(${x} 0)`}>
      <defs>
        <linearGradient id={`${uid}glass`}>
          <stop stopColor="#001e35" stopOpacity=".78" />
          <stop offset=".035" stopColor="white" stopOpacity=".55" />
          <stop offset=".09" stopColor="white" stopOpacity=".05" />
          <stop offset=".26" stopColor="#dfffff" stopOpacity=".55" />
          <stop offset=".48" stopColor="white" stopOpacity=".02" />
          <stop offset=".62" stopColor="#002334" stopOpacity=".16" />
          <stop offset=".85" stopColor="#00172d" stopOpacity=".68" />
          <stop offset=".977" stopColor="#031e27" stopOpacity=".26" />
          <stop offset="1" stopColor="white" stopOpacity=".56" />
        </linearGradient>
        <linearGradient id={`${uid}vertical`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="white" stopOpacity=".32" />
          <stop offset=".38" stopColor={tone} stopOpacity="0" />
          <stop offset=".92" stopColor="#022239" stopOpacity=".37" />
          <stop offset="1" stopColor="#bdffff" stopOpacity=".34" />
        </linearGradient>
        <linearGradient id={`${uid}cap`} x1=".12" x2=".8" y1=".12" y2=".94">
          <stop stopColor="white" stopOpacity=".84" />
          <stop offset=".56" stopColor="white" stopOpacity=".36" />
          <stop offset=".95" stopColor="white" stopOpacity=".04" />
        </linearGradient>
        <radialGradient id={`${uid}foot`}>
          <stop stopColor="#001430" stopOpacity=".58" />
          <stop offset=".69" stopColor={tone} stopOpacity=".38" />
          <stop offset="1" stopColor={tone} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}shade`}>
          <stop stopColor={tone} stopOpacity=".36" />
          <stop offset="1" stopColor={tone} stopOpacity="0" />
        </linearGradient>
      </defs>
      <ellipse cx="9" cy="305" rx="123" ry="36" fill={material("foot")} />
      <path
        d={`M-70 285l${h * 0.7} -${h * 0.15}h160L86 306Q-24 339-70 285`}
        fill={material("shade")}
      />
      {h > 0 && (
        <>
          <path d={surface} fill={tone} />
          <path d={surface} fill={material("glass")} />
          <path d={surface} fill={material("vertical")} />
          {Array.from({ length: 33 }, (_, i) => {
            const angle = (Math.PI * (i + 1)) / 34;
            const sx = 88 * Math.cos(angle),
              sy = 25 * Math.sin(angle);
            return (
              <g key={angle} transform={`translate(${sx} ${sy})`}>
                <path
                  d={`M0 ${y}V300`}
                  stroke="#022940"
                  strokeOpacity=".24"
                  strokeWidth={2.2 * Math.sin(angle)}
                />
                <path
                  d={`M1.3 ${y}V300`}
                  stroke="#e1fffc"
                  strokeOpacity=".46"
                  strokeWidth={1.35 * Math.sin(angle)}
                />
              </g>
            );
          })}
          <path
            d="M-88 300a88 25 0 0 0 176 0"
            fill="none"
            stroke="#bffff7"
            strokeOpacity=".7"
            strokeWidth="1.4"
          />
        </>
      )}
      <ellipse
        cy={y}
        rx="88"
        ry="25"
        fill={tone}
        opacity={Math.min(1, h / 10)}
      />
      <ellipse
        cy={y}
        rx="88"
        ry="25"
        fill={material("cap")}
        stroke={dark ? "#c8fffccc" : "#ffffff"}
        strokeWidth="2"
      />
      <ellipse
        cy={y}
        rx="82"
        ry="22"
        fill="none"
        stroke="#ffffff"
        opacity=".6"
      />
      <path
        d={`M-80 ${y - 9}Q-34 ${y - 36} 35 ${y - 20}`}
        fill="none"
        stroke="#fff"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </g>
  );
}

function Report({
  series,
  period,
  report,
  dark,
  open,
  bars,
  muted,
  edge,
}: {
  series: Series[];
  period: string;
  report: string;
  dark: boolean;
  open: number;
  bars: number;
  muted: string;
  edge: string;
}) {
  const gap = Math.abs(series[0].rate - series[1].rate);
  const draw = [motionEase(bars / 0.81), motionEase((bars - 0.19) / 0.81)];
  const focus = motionEase((bars - 0.58) / 0.42);
  const stroke = dark ? "#effaff29" : "#10284424";
  const cover = dark ? "#111d26" : "#ffffff";
  const shadow = dark
    ? "0 32px 60px -22px #000b"
    : "0 38px 70px -32px #0e32495e";
  const micro = {
    fontSize: 16,
    fontWeight: 600,
    letterSpacing: ".07em",
    color: muted,
  };
  return (
    <>
      {[2, 1].map((n) => (
        <div
          key={n}
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: 12,
            background: dark ? "#263946" : "#ecf5f8",
            transform: `translate(${n * 6}px,${n * 5}px) rotate(${n * (1.1 + 3 * (1 - open))}deg)`,
            boxShadow: `0 2px 6px #0002,${shadow}`,
            border: `1px solid ${edge}`,
          }}
        />
      ))}
      <div
        style={{
          position: "absolute",
          inset: 0,
          padding: "30px 42px",
          borderRadius: 12,
          background: `linear-gradient(140deg,${cover} 35%,${dark ? "#132837" : "#f1f8fc"})`,
          border: `1px solid ${edge}`,
          boxShadow: "0 6px 21px #001c3333,inset 0 1px 0 #ffffff36",
          overflow: "hidden",
        }}
      >
        <div style={{ ...row, ...micro, gap: 12 }}>
          <svg
            width="32"
            height="28"
            viewBox="0 0 32 28"
            aria-hidden="true"
            fill={series[0].color}
          >
            <path d="M0 25 10 5v20zM12 25 22 0v25zM24 25l8-15v15z" />
          </svg>
          <span style={{ ...motionClip, flex: 1 }}>{period.toUpperCase()}</span>
          <span>FIG. 01</span>
        </div>
        <div
          style={{
            ...motionClip,
            fontSize: 53,
            fontWeight: 620,
            letterSpacing: "-.057em",
            marginTop: 16,
          }}
        >
          {report}
        </div>
        <div style={{ position: "relative", height: 379, marginTop: 10 }}>
          <svg
            aria-hidden="true"
            viewBox="0 0 680 379"
            width="680"
            height="379"
            style={{ position: "absolute", left: 0, top: 0 }}
          >
            {[0, 25, 50, 75, 100].map((v) => (
              <g key={v} transform={`translate(0 ${300 - v * 2.19})`}>
                <text
                  fill={muted}
                  fontSize="16"
                  letterSpacing="0"
                  textAnchor="end"
                  x="48"
                  y="5"
                >
                  {v}%
                </text>
                <path
                  d="M62 0H676"
                  stroke={stroke}
                  strokeWidth={v ? 1 : 1.75}
                  strokeDasharray={v ? "4 5" : undefined}
                />
              </g>
            ))}
            {series.map((item, i) => (
              <Column
                key={i === 0 ? "a" : "b"}
                x={220 + i * 286}
                series={item}
                draw={draw[i]}
                dark={dark}
              />
            ))}
          </svg>
          {series.map((item, i) => (
            <div
              key={i === 0 ? "a" : "b"}
              style={{
                position: "absolute",
                width: 270,
                top: 0,
                left: 85 + i * 286,
                textAlign: "center",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: 216 - item.rate * draw[i] * 2.19,
                  fontSize: 46,
                  letterSpacing: "-.053em",
                  fontWeight: 650,
                  opacity: motionEase(draw[i] * 4),
                }}
              >
                {Math.round(item.rate * draw[i])}
                <span style={{ fontSize: 29 }}>%</span>
              </div>
              <div
                style={{
                  ...motionClip,
                  marginTop: 339,
                  fontSize: 25,
                  fontWeight: 600,
                }}
              >
                {item.label}
              </div>
            </div>
          ))}
        </div>
        <div
          style={{
            ...row,
            borderTop: `1.5px solid ${stroke}`,
            paddingTop: 17,
            marginTop: 12,
            opacity: focus,
            transform: `translateY(${12 * (1 - focus)}px)`,
          }}
        >
          <span style={{ flex: 1, fontSize: 22, color: muted }}>
            Difference
          </span>
          <span style={{ fontWeight: 650, fontSize: 30 }}>
            {gap}{" "}
            <span
              style={{
                fontSize: 22,
                fontWeight: 500,
                letterSpacing: "-.025em",
              }}
            >
              percentage {gap === 1 ? "point" : "points"}
            </span>
          </span>
        </div>
      </div>
    </>
  );
}
export function AdaptivePlan(props: AdaptivePlanProps) {
  const {
    theme = "light",
    accent = "#109474",
    steps = planSteps,
    title = "Activation review",
    prompt = "Break it down by plan.",
    report = "Trial activation",
    period = "May 2026",
    firstLabel = "Team",
    firstRate = 78,
    secondLabel = "Starter",
    secondRate = 52,
  } = props;
  const dark = theme === "dark";
  const scene = useProductMotion({
    ...props,
    theme,
    accent,
    ink: props.ink ?? (dark ? "#f5faff" : "#101e29"),
    background: props.background ?? (dark ? "#0e1e2c" : "#d5e4ed"),
  });
  const time = useTimeline(
    adaptivePlanTimeline,
    props,
    scene.length,
    props.timing,
  );
  const progress = (id: AdaptivePlanId) => time.get(id).progress(scene.frame);
  const send = motionEase(progress("send"));
  const age = scene.frame - time.get("send").end;
  const insert = motionEase(progress("insert"));
  const open = motionEase(progress("open"));
  const bars = progress("bars");
  const fills = [
    1,
    progress("measure"),
    progress("draft"),
    progress("compare"),
  ];
  const count = fills.filter((v) => v >= 0.65).length;
  const series = [
    { label: firstLabel, rate: percent(firstRate), color: accent },
    { label: secondLabel, rate: percent(secondRate), color: "#4c82e8" },
  ];
  const muted = dark ? "#afc0cf" : "#5c7080";
  const edge = dark ? "#ffffff21" : "#17394b22";
  const moving = open > 0 && open < 1;
  const frame = Math.max(0, scene.frame);
  const focus = motionEase(frame / 32);
  const phase = (send + insert + fills[1] + fills[2] + fills[3]) / 5;
  const height = 573 + 32 * insert;
  const boardScale = 1.09 + 0.046 * focus - 0.435 * open;
  const paper = dark ? "#121f2b" : "#fcfeff";
  const work = motionEase(1.7 * insert);
  const strip = motionEase((insert - 0.36) / 0.64);
  const incoming = motionEase(progress("open") * 2.7);
  // The light is drawn for a wide frame. Grow it to cover a tall or square one.
  const unit = Math.min(scene.width / 1440, scene.height / 810) * scene.scale;
  const cover = Math.max(
    1,
    scene.width / unit / 4320,
    scene.height / unit / 2430,
  );
  return (
    <ProductStage scene={scene} designWidth={1440} designHeight={810}>
      <div
        style={{
          position: "relative",
          width: 1440,
          height: 810,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {props.background === undefined && (
          <div
            style={{
              position: "absolute",
              inset: "-100%",
              transform: cover > 1 ? `scale(${cover})` : undefined,
              background: dark
                ? "linear-gradient(123deg,#06101a 28%,#213e4e 43%,#0a1d2b 45%,#102839 55%,#05131f 66%)"
                : "linear-gradient(123deg,#adbfce 28%,#deeaf1 43%,#bacbd6 45%,#cedfe8 55%,#edf6fc 66%)",
            }}
          >
            <div
              style={{
                position: "absolute",
                inset: 0,
                opacity: dark ? 0.35 : 0.6,
                background:
                  "linear-gradient(124deg,transparent 42%,#dafbff44 43%,#edfaff59 47%,transparent 48%,transparent 49%,#e0faff33 50%,transparent 55%,#1634592b 56%,transparent 64%)",
                transform: `translateX(${-60 * open}px)`,
              }}
            />
          </div>
        )}
        <div
          style={{
            position: "absolute",
            top: 405 - height / 2,
            left: 333 - 398 * open,
            width: 774,
            height,
            transform: `scale(${boardScale})${scene.glide(moving || (focus > 0 && focus < 1) || (insert > 0 && insert < 1))}`,
            borderRadius: 31,
            boxShadow: dark
              ? "0 40px 90px -24px #000b,0 12px 24px #0005,0 0 0 7px #b4e1f214,0 0 0 8px #daf4ff38"
              : "0 47px 76px -24px #14354b54,0 14px 26px -9px #19324430,0 0 0 7px #f4fbff63,0 0 0 8px #ffffffc7",
            background: paper,
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 0,
              overflow: "hidden",
              borderRadius: 31,
              border: `1px solid ${edge}`,
            }}
          >
            <div
              style={{
                position: "absolute",
                inset: "0 0 auto",
                height: 202,
                background: dark
                  ? "linear-gradient(112deg,#183240,#193d48 65%,#265365)"
                  : "linear-gradient(112deg,#f7fcff,#e1f3f5 65%,#badfe9)",
              }}
            >
              <Folios accent={accent} phase={phase} />
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: `linear-gradient(0deg,${paper} 0%,transparent 52%)`,
                }}
              />
            </div>
            <div style={{ position: "absolute", left: 36, top: 33, right: 36 }}>
              <div
                style={{
                  ...row,
                  color: muted,
                  gap: 11,
                  fontSize: 19,
                  letterSpacing: "-.018em",
                  fontWeight: 550,
                }}
              >
                <svg
                  aria-hidden="true"
                  width="25"
                  height="25"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                >
                  <path d="M2 7V5q0-2 2-2h6l3 3h7q2 0 2 2v10q0 2-2 2H4q-2 0-2-2zM2 9h20" />
                </svg>
                Projects
                <svg
                  aria-hidden="true"
                  width="10"
                  height="15"
                  viewBox="0 0 10 15"
                >
                  <path
                    d="m2 2 5 5.5L2 13"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                  />
                </svg>
                <span style={{ ...motionClip, maxWidth: 260 }}>{period}</span>
              </div>
              <div
                style={{
                  ...motionClip,
                  width: 465,
                  fontSize: Math.max(
                    33,
                    Math.min(49, 845 / Math.max(1, title.length)),
                  ),
                  fontWeight: 640,
                  letterSpacing: "-.055em",
                  height: 61,
                  lineHeight: "61px",
                  marginTop: 16,
                }}
              >
                {title}
              </div>
            </div>
            <div
              style={{
                ...row,
                position: "absolute",
                top: 162,
                left: 36,
                right: 36,
                height: 31,
                gap: 9,
              }}
            >
              <div
                style={{
                  width: 126,
                  fontSize: 19,
                  letterSpacing: "-.02em",
                  color: muted,
                }}
              >
                {count} of {insert > 0.5 ? 4 : 3} tasks
              </div>
              {planSteps.map((label, i) => (
                <div
                  key={label}
                  style={{
                    flex: i === 3 ? insert : 1,
                    height: 7,
                    borderRadius: 6,
                    background: edge,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${100 * motionEase(fills[i])}%`,
                      height: "100%",
                      background: accent,
                      borderRadius: 6,
                    }}
                  />
                </div>
              ))}
            </div>
            <div
              style={{ position: "absolute", left: 21, right: 21, top: 212 }}
            >
              {planSteps.map((label, i) => {
                const extra = i === 3;
                const active = count === i;
                const arrival = extra ? strip : 1;
                const rowHeight = 77 + 13 * insert;
                const highlight = extra
                  ? arrival * (1 - fills[i])
                  : (fills[i - 1] ?? 0) * (1 - fills[i]);
                return (
                  <div
                    key={label}
                    style={{
                      ...row,
                      height: rowHeight,
                      gap: 18,
                      padding: "0 16px",
                      position: "relative",
                      opacity: arrival,
                      transform: `translateY(${(1 - arrival) * 21}px)${scene.glide(insert > 0 && insert < 1)}`,
                    }}
                  >
                    <div
                      style={{
                        position: "absolute",
                        inset: "5px 0",
                        background: accent,
                        opacity: 0.1 * highlight,
                        borderRadius: 17,
                      }}
                    />
                    <Tick
                      fill={fills[i]}
                      active={active}
                      accent={accent}
                      edge={dark ? "#647786" : "#b9c9d3"}
                      frame={frame}
                    />
                    <span
                      style={{
                        ...motionClip,
                        flex: 1,
                        fontSize: 29,
                        fontWeight: active ? 590 : 520,
                        position: "relative",
                      }}
                    >
                      {steps[i] || label}
                    </span>
                    <span
                      style={{
                        ...row,
                        gap: 8,
                        fontSize: 18,
                        color: muted,
                        letterSpacing: "-.018em",
                        padding: "7px 12px",
                        boxShadow: `inset 0 0 0 1px ${edge}`,
                        borderRadius: 10,
                        background: dark ? "#e0f7ff06" : "#f2f7fa",
                      }}
                    >
                      <Tool i={i} />
                      {["Data", "Analysis", "Draft", "Chart"][i]}
                    </span>
                  </div>
                );
              })}
            </div>
            <div
              style={{
                ...row,
                position: "absolute",
                left: 23,
                right: 23,
                bottom: 23,
                height: 83,
                padding: "0 13px 0 24px",
                background: dark
                  ? "linear-gradient(#253b49,#1c303f)"
                  : "linear-gradient(#fff,#f8fbff)",
                borderRadius: 21,
                border: `1px solid ${dark ? "#7ec1d061" : "#a5bacd"}`,
                boxShadow: `0 6px 18px #091a2d14,0 0 0 4px ${dark ? "#7cc4ff14" : "#e7eef4"},inset 0 1px 0 #ffffff30`,
                opacity: 1 - work,
                transform: `translateY(${-30 * work}px) scale(${1 - 0.064 * work})`,
              }}
            >
              <svg
                aria-hidden="true"
                width="28"
                height="28"
                viewBox="0 0 24 24"
                stroke={muted}
                strokeWidth="1.65"
                fill="none"
                strokeLinecap="round"
              >
                <path d="M21 12 13 20A6.36 6.36 0 1 1 4 11L13 2a4.24 4.24 0 0 1 6 6l-9 9a2.12 2.12 0 0 1-3-3l8-8" />
              </svg>
              <span style={{ ...motionClip, flex: 1, fontSize: 27 }}>
                {prompt}
              </span>
              <div
                style={{
                  display: "grid",
                  placeItems: "center",
                  width: 56,
                  height: 56,
                  background: `linear-gradient(160deg,#ffffff33,#0002),${accent}`,
                  boxShadow:
                    "inset 0 1px 1px #ffffff78, inset 0 -2px 3px #0002,0 3px 6px #123e4b26",
                  borderRadius: 16,
                  transform: `scale(${1 - 0.12 * Math.max(0, 1 - Math.abs(age) / 5)})`,
                }}
              >
                <svg
                  aria-hidden="true"
                  width="34"
                  height="34"
                  viewBox="0 0 32 32"
                >
                  <path
                    d="M16 26V6M6 16 16 6l10 10"
                    stroke="white"
                    fill="none"
                    strokeWidth="2.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>
          </div>
          <ProductPointer
            x={804 - 91 * send}
            y={583 - 73 * send}
            age={age}
            opacity={motionEase(3 * send) * (1 - motionEase(age / 10))}
            size={46}
            accent={accent}
          />
        </div>
        <div
          style={{
            position: "absolute",
            width: 764,
            height: 632,
            left: 620,
            top: 89,
            opacity: incoming,
            transform:
              open === 1
                ? undefined
                : `perspective(1780px) translate(${-324 * (1 - open)}px,${85 * (1 - open)}px) rotateY(${-58 * (1 - open)}deg) rotateZ(${5 * (1 - open)}deg) scale(${0.55 + 0.45 * open})${scene.glide(moving)}`,
            transformOrigin: "30% 50%",
          }}
        >
          <Report
            series={series}
            period={period}
            report={report}
            dark={dark}
            open={open}
            bars={bars}
            muted={muted}
            edge={edge}
          />
        </div>
      </div>
    </ProductStage>
  );
}
