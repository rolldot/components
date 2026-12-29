"use client";
import { useId } from "react";

import {
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type WindowTimelineId, windowTimelineTimeline } from "./timeline";

export interface WindowTimelineProps extends ProductMotionProps {
  /** Draws only the windows and day view, without backdrop, so they sit inside your own layout. */
  inline?: boolean;
  /** Heading of the day view that opens at the end. */
  date?: string;
  /** Hour when the first activity starts, on a 24 hour clock. Rounded down, clamped to 0 through 22. */
  startHour?: number;
  /** Title of the first window, the mail activity. */
  inbox?: string;
  /** Title of the second window, the call. */
  audio?: string;
  /** Title of the third window, the design work. */
  canvas?: string;
  /** Color of the mail window and its block in the day view. */
  inboxColor?: string;
  /** Color of the call window and its block in the day view. */
  audioColor?: string;
  /** Moves, trims or stretches single parts: "fold", "expand". */
  timing?: Timing<WindowTimelineId>;
}

type App = "inbox" | "audio" | "canvas";
const plane = { position: "absolute", inset: 0 } as const;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clock = (minute: number) =>
  [Math.floor(minute / 60), minute % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");

// The cover is a bent, fluted glass tube. Draw stations from the far side
// towards the seam. Varying the projected cross section gives it a twist.
const ribs = Array.from({ length: 94 }, (_, n) => {
  const t = (n / 93) * Math.PI * 2 - 1.08;
  const r = 47 + 9 * Math.sin(3 * t - 0.3);
  const x = r * Math.cos(t);
  const y = r * 0.86 * Math.sin(t);
  return {
    angle: n,
    pose: `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${(t * 57.296 + 38 * Math.cos(3 * t)).toFixed(2)}) scale(${(1 + 0.26 * Math.cos(t * 3)).toFixed(3)} 1)`,
  };
});

function Sculpture({ accent }: { accent: string }) {
  const id = useId();
  return (
    <g>
      <defs>
        <linearGradient id={id} x1="0" x2="1" y1=".1" y2=".8">
          {[
            "#0c093f",
            "#3631b4",
            accent,
            "#ffdfec",
            "#ffc5aa",
            accent,
            "#7142cd",
            "#292187",
            "#8788ff",
            "#a9f6ff",
            "#5257ce",
          ].map((c, i) => (
            <stop key={i} offset={i / 10} stopColor={c} />
          ))}
        </linearGradient>
        <ellipse
          id={`${id}rib`}
          rx="29"
          ry="12"
          fill={`url(#${id})`}
          stroke="#e9eaff"
          strokeWidth=".65"
          strokeOpacity=".64"
        />
      </defs>
      {ribs.map(({ angle, pose }) => (
        <use key={angle} href={`#${id}rib`} transform={pose} />
      ))}
    </g>
  );
}

// A close crop of the same print fills the desktop beneath the apps.
function Desktop({
  dark,
  accent,
  orbit,
  cover,
}: {
  dark: boolean;
  accent: string;
  orbit: number;
  cover: number;
}) {
  return (
    <svg
      aria-hidden="true"
      width="1460"
      height="920"
      viewBox="-730 -460 1460 920"
      style={{
        position: "absolute",
        left: -320,
        top: -232,
        overflow: cover > 1 ? "visible" : undefined,
        opacity: dark ? 0.26 : 0.31,
        transform: `translate3d(${125 - orbit * 156}px,-32px,0) rotate(${orbit * 13}deg)${cover > 1 ? ` scale(${cover})` : ""}`,
      }}
    >
      <g transform="rotate(30) scale(9 7.4)">
        <Sculpture accent={accent} />
      </g>
    </svg>
  );
}

function Artwork({ accent, phase }: { accent: string; phase: number }) {
  return (
    <svg
      aria-hidden="true"
      width="100%"
      height="100%"
      viewBox="0 0 310 144"
      style={{
        display: "block",
        background: "linear-gradient(115deg,#100d26,#261e54 60%,#0f0b22)",
      }}
    >
      <g transform={`translate(224 72) rotate(${-24 + phase * 20}) scale(.94)`}>
        <Sculpture accent={accent} />
      </g>
      <g fill="#faf7ff">
        <path
          d="M18 22h15m-7.5 -7.5v15m-5.3-12.8 10.6 10.6m-10.6 0 10.6-10.6"
          stroke="white"
          strokeWidth="2"
        />
        <text x="41" y="25" fontSize="9" letterSpacing="2">
          Nº 04
        </text>
        <text x="14" y="88" fontSize="58" fontWeight="500" letterSpacing="-4">
          Orbit
        </text>
        <path d="M19 110H129" stroke="#f6efff" opacity=".6" />
        <text x="19" y="127" fontSize="8.5" letterSpacing="2.2">
          SOUND SERIES
        </text>
      </g>
    </svg>
  );
}

function Portrait({ person, size = 34 }: { person: number; size?: number }) {
  const skin = ["#ad6350", "#ebae88", "#d89b6d"][person];
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 40 40"
      style={{
        borderRadius: "50%",
        flexShrink: 0,
        background: ["#ffd5ba", "#b3d4ff", "#f6ad82"][person],
      }}
    >
      <path
        d={
          [
            "M7 32Q-1 14 9 10Q11 3 19 5Q28 1 32 12Q38 16 32 32Z",
            "M10 19 Q5 6 16 5Q26 -1 33 8L29 20Z",
            "M5 30Q6 16 10 8 Q15 1 24 6Q32 7 34 31Z",
          ][person]
        }
        fill="#262036"
      />
      <path
        d="M1 43Q4 30 19 29Q37 28 40 43Z"
        fill={["#41459b", "#245a60", "#632853"][person]}
      />
      <path d="M16 24H24V31Q20 36 16 31Z" fill={skin} />
      <ellipse cx="20" cy="19" rx="9" ry="11" fill={skin} />
      <path
        d={
          person === 1
            ? "M11 18L9 9L29 5L30 13Q26 10 24 9L12 14Z"
            : "M10 19L8 9L20 6Q31 6 30 20L22 11Q18 16 10 19Z"
        }
        fill="#262036"
      />
      <path
        d="M15 19h2m5 0h2"
        stroke="#241934"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path d="M18 24q2 2 5 0" fill="none" stroke="#732e36" />
      {person === 1 && (
        <path
          d="M12 19h6v3h-5zm6 0h3m0 0h6l-1 3h-5z"
          fill="#ffffff38"
          stroke="#302544"
        />
      )}
    </svg>
  );
}

function Waveform({ phase, color }: { phase: number; color: string }) {
  return (
    <svg
      aria-hidden="true"
      width="100%"
      height="100%"
      viewBox="0 0 160 60"
      preserveAspectRatio="none"
    >
      {Array.from({ length: 40 }, (_, i) => {
        const h =
          3 +
          48 *
            Math.abs(
              Math.sin(0.236 * i - 0.3) *
                Math.sin(2.37 * i + phase * 5.2) *
                Math.cos(0.044 * i + phase * 0.6),
            );
        return (
          <rect
            key={i}
            x={i * 4}
            y={30 - h / 2}
            width="2.6"
            height={h}
            rx="1.3"
            fill={color}
            opacity={i > 25 + phase * 10 ? 0.46 : 1}
          />
        );
      })}
    </svg>
  );
}

function AppIcon({
  app,
  color,
  size,
}: {
  app: App;
  color: string;
  size: number;
}) {
  return (
    <div
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        display: "grid",
        placeItems: "center",
        background: `linear-gradient(160deg,#ffffff80,transparent 46%,#17103740),${color}`,
        borderRadius: size * 0.26,
        boxShadow:
          "inset 0 1px 1px #ffffffcc, inset 0 -2px 3px #20114540,0 3px 6px #05031c2e",
      }}
    >
      <svg
        aria-hidden="true"
        width="86%"
        height="86%"
        viewBox="0 0 40 40"
        fill="#16142f"
      >
        {app === "inbox" ? (
          <>
            <rect x="4" y="9" width="32" height="23" rx="5" opacity=".84" />
            <path
              d="M4.6 11L20 23.8L35.4 11Q34 8 31 8H9Q6 8 4.6 11Z"
              fill="white"
            />
            <path
              d="M4.3 29L15 20L20 24.2L25 20L35.7 29Q35 32 31 32H9Q5 32 4.3 29Z"
              fill="#fff"
              opacity=".24"
            />
          </>
        ) : app === "audio" ? (
          [9, 20, 30, 17, 8].map((h, i) => (
            <rect
              key={h}
              x={5 + i * 6.5}
              y={20 - h / 2}
              width="4"
              height={h}
              rx="2"
              fill={i === 2 ? "white" : "#332133"}
            />
          ))
        ) : (
          [26, 19, 12].map((y, i) => (
            <path
              key={y}
              d={`M3 ${y}l17 -9 17 9 -17 9Z`}
              fill={["#302670", "#6455b4", "#ffffff"][i]}
            />
          ))
        )}
      </svg>
    </div>
  );
}

function AppBody({
  app,
  color,
  dark,
  phase,
}: {
  app: App;
  color: string;
  dark: boolean;
  phase: number;
}) {
  const line = dark ? "#ffffff20" : "#1621571a";
  if (app === "inbox")
    return (
      <div style={{ padding: "0 16px" }}>
        {["Maya Chen", "Jon Bell", "Eve Park"].map((name, i) => (
          <div
            key={name}
            style={{
              display: "flex",
              alignItems: "center",
              height: 51,
              gap: 11,
              borderTop: `1px solid ${line}`,
            }}
          >
            <Portrait person={i} />
            <div style={{ width: 110, fontSize: 17, fontWeight: 600 }}>
              {name}
            </div>
            <div style={{ fontSize: 15, opacity: 0.8, flex: 1 }}>
              {
                ["Cover approved", "Revised track list", "Final mix attached"][
                  i
                ]
              }
            </div>
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke={color}
              strokeWidth="2.5"
            >
              <path d="M3 9 9 3v4q12 1 12 13-5-7-12-7v4Z" />
            </svg>
          </div>
        ))}
      </div>
    );
  if (app === "audio")
    return (
      <div style={{ borderTop: `1px solid ${line}`, padding: 15 }}>
        <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
          <div style={{ width: 162, height: 58 }}>
            <Waveform phase={phase} color={color} />
          </div>
          <div
            style={{
              width: 199,
              display: "flex",
              gap: 10,
              alignItems: "center",
              paddingLeft: 14,
              borderLeft: `1px solid ${line}`,
            }}
          >
            <Portrait person={0} />
            <span style={{ fontSize: 18 }}>Maya Chen</span>
          </div>
        </div>
        <div
          style={{ display: "flex", gap: 8, alignItems: "center", height: 48 }}
        >
          {[0, 1, 2].map((n) => (
            <Portrait key={n} person={n} size={30} />
          ))}
          <span style={{ marginLeft: 5, fontSize: 16 }}>3 people</span>
        </div>
        <svg
          aria-hidden="true"
          width="152"
          height="36"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          style={{
            // In the line, also where Tailwind makes every symbol a block.
            display: "inline",
            verticalAlign: "baseline",
          }}
        >
          <path d="M18 4a4 4 0 0 1 4 4v9a4 4 0 0 1-8 0V8a4 4 0 0 1 4-4M10 16a8 8 0 0 0 16 0M18 24v4M56 10h15v14H56z M71 15l6-4v12l-6-4" />
          <rect
            x="97"
            width="55"
            height="35"
            rx="18"
            fill="#f35f62"
            stroke="none"
          />
          <path
            d="M114 17q11 -8 22 0v5h-6v-4h-10v4h-6z"
            fill="white"
            stroke="none"
          />
        </svg>
      </div>
    );
  return (
    <div
      style={{
        borderTop: `1px solid ${line}`,
        position: "relative",
        height: 173,
        background: dark ? "#171626" : "#edecf6",
      }}
    >
      <svg
        aria-hidden="true"
        width="54"
        height="174"
        viewBox="0 0 54 174"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      >
        <rect
          x="10"
          y="9"
          width="34"
          height="34"
          rx="8"
          fill={color}
          stroke="none"
        />
        <path d="M20 17L35 25L28 27L24 35Z" fill="#191727" stroke="#191727" />
        <rect x="19" y="58" width="16" height="16" rx="2" />
        <path d="M19 113L22 98L29 94L36 101L32 109Z M19 113L26 106M19 141V137H35V141M27 137V154M23 154H31" />
      </svg>
      <div
        style={{
          position: "absolute",
          top: 14,
          left: 57,
          width: 310,
          height: 144,
          outline: `1.5px solid ${color}`,
        }}
      >
        <Artwork accent={color} phase={phase} />
        {["0%", "100%"].map((x) =>
          ["0%", "100%"].map((y) => (
            <div
              key={x + y}
              style={{
                position: "absolute",
                left: x,
                top: y,
                width: 5,
                height: 5,
                border: `1px solid ${color}`,
                background: "white",
                transform: "translate(-50%,-50%)",
              }}
            />
          )),
        )}
        <svg
          aria-hidden="true"
          width="26"
          height="30"
          style={{
            position: "absolute",
            right: 20 - 25 * phase,
            bottom: 9 - 14 * phase,
          }}
        >
          <path
            d="M2 3L6 26L12 17L23 14Z"
            fill="#171626"
            stroke="white"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <div
        style={{
          position: "absolute",
          right: 17,
          top: 15,
          display: "grid",
          gap: 9,
        }}
      >
        {[color, "#ffcaad", "#faffff", "#5a56af", "#0f0b22"].map((c, index) => (
          <div
            key={`${c}-${index}`}
            style={{
              width: 21,
              height: 21,
              borderRadius: 6,
              background: c,
              boxShadow: `0 0 0 1px ${line}`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

function Trace({
  app,
  color,
  dark,
  phase,
}: {
  app: App;
  color: string;
  dark: boolean;
  phase: number;
}) {
  if (app === "canvas")
    return (
      <div
        style={{
          width: 142,
          height: 66,
          borderRadius: 6,
          overflow: "hidden",
          boxShadow: "0 5px 10px #08062635,inset 0 0 0 1px #ffffff42",
        }}
      >
        <Artwork accent={color} phase={phase} />
      </div>
    );
  if (app === "audio")
    return (
      <div style={{ width: 142, height: 58 }}>
        <Waveform
          phase={phase}
          color={dark ? color : `color-mix(in srgb,${color} 80%, #381e12)`}
        />
      </div>
    );
  return (
    <div style={{ display: "flex", alignItems: "center", paddingRight: 4 }}>
      {[2, 1, 0].map((n, i) => (
        <div
          key={n}
          style={{
            display: "flex",
            marginLeft: -12,
            borderRadius: "50%",
            boxShadow: `0 0 0 2px ${dark ? "#232739" : "#fff"}`,
            transform: `translateY(${12 * (1 - motionEase(phase * 1.6 - 0.3 * i))}px)`,
          }}
        >
          <Portrait person={n} size={38} />
        </div>
      ))}
    </div>
  );
}

export function WindowTimeline(props: WindowTimelineProps) {
  const {
    date = "Tuesday, June 9",
    startHour = 9,
    inbox = "Client replies",
    audio = "Studio sync",
    canvas = "Cover design",
    inboxColor = "#68d6bb",
    audioColor = "#ffab73",
    accent = "#ac9bff",
  } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    background: props.background ?? (dark ? "#101020" : "#e6e8fe"),
  });
  const tl = useTimeline(
    windowTimelineTimeline,
    props,
    scene.length,
    props.timing,
  );
  const fold = tl.get("fold").progress(scene.frame);
  const expand = tl.get("expand").progress(scene.frame);
  const day = motionEase(expand);
  const start = Math.floor(Math.max(0, Math.min(22, startHour))) * 60;
  const entries = [
    {
      app: "inbox",
      title: inbox,
      color: inboxColor,
      offset: 0,
      minutes: 30,
      label: "Mail",
    },
    {
      app: "audio",
      title: audio,
      color: audioColor,
      offset: 30,
      minutes: 45,
      label: "Call",
    },
    {
      app: "canvas",
      title: canvas,
      color: accent,
      offset: 75,
      minutes: 45,
      label: "Canvas",
    },
  ] as const;
  const travel = motionEase(fold / 0.92);
  const orbit = Math.sin(travel * Math.PI);
  const phase = motionEase(scene.frame / 38);
  // The print is drawn for a wide frame. Grow it to cover a tall or square one.
  const unit = Math.min(scene.width / 880, scene.height / 495) * scene.scale;
  const cover = Math.max(
    1,
    scene.width / unit / 1350,
    scene.height / unit / 850,
  );
  const edge = dark ? "#ffffff27" : "#10183620";
  const glass = dark
    ? "linear-gradient(125deg,#39394fee,#181829f7 57%,#222038f2)"
    : "linear-gradient(125deg,#fffffff7,#f3f5ffed 57%,#fffffffa)";
  const rim = dark
    ? "inset 0 1px #ffffff47,inset 1px 0 #ffffff17,inset 0 -1px #0e0a2299"
    : "inset 0 1px white,inset 1px 0 #ffffffa6,inset 0 -1px #35286126";
  return (
    <ProductStage
      scene={scene}
      inline={props.inline}
      designWidth={880}
      designHeight={495}
    >
      <div
        style={{
          position: "relative",
          width: 820,
          height: 456,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {!props.inline && !props.background && (
          <Desktop
            dark={dark}
            accent={accent}
            orbit={travel + day * 0.22}
            cover={cover}
          />
        )}
        {/* The day sheet lifts into place behind the strips. Each 5-minute
          division is 13 px. Rows and tick marks share the same clock. */}
        <div
          style={{
            position: "absolute",
            left: 52,
            top: 11,
            width: 716,
            height: 434,
            borderRadius: 30,
            background: glass,
            boxShadow: `${rim},0 0 0 1px ${edge},0 20px 45px #07062138`,
            opacity: day,
            transform: `perspective(980px) translateY(${28 * (1 - day)}px) rotateX(${16 * (1 - day)}deg) scale(${0.91 + 0.09 * day})`,
          }}
        >
          <div
            style={{
              height: 74,
              margin: "0 26px",
              display: "flex",
              alignItems: "center",
              gap: 14,
              borderBottom: `1px solid ${edge}`,
            }}
          >
            <div
              style={{
                ...motionClip,
                fontSize: 32,
                letterSpacing: "-.045em",
                fontWeight: 600,
              }}
            >
              {date}
            </div>
            <svg
              aria-hidden="true"
              width="56"
              height="22"
              style={{ flexShrink: 0, opacity: 0.65 }}
            >
              <path
                d="M16 5L10 11L16 17M39 5L45 11L39 17"
                stroke="currentColor"
                fill="none"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div
              style={{
                marginLeft: "auto",
                display: "flex",
                alignItems: "center",
                flexShrink: 0,
                gap: 11,
              }}
            >
              <svg
                aria-hidden="true"
                width="40"
                height="40"
                viewBox="0 0 40 40"
              >
                {entries.map(({ app, color, offset, minutes }) => (
                  <circle
                    key={app}
                    cx="20"
                    cy="20"
                    r="16"
                    stroke={color}
                    strokeWidth="6"
                    fill="none"
                    pathLength="120"
                    strokeDasharray={`${(minutes - 2) * motionEase((expand - 0.17) / 0.83)} 120`}
                    transform={`rotate(${-87 + 3 * offset} 20 20)`}
                  />
                ))}
              </svg>
              <span style={{ fontSize: 21, fontWeight: 600 }}>2h tracked</span>
            </div>
          </div>
          <svg
            aria-hidden="true"
            width="98"
            height="341"
            style={{ position: "absolute", top: 77, left: 11 }}
          >
            {Array.from({ length: 25 }, (_, i) => (
              <path
                key={i}
                d={`M${i % 3 === 0 ? 78 : 85} ${14 + i * 13}H91`}
                stroke="currentColor"
                strokeOpacity={i % 3 === 0 ? 0.52 : 0.18}
                strokeWidth="1.5"
              />
            ))}
          </svg>
          <span
            style={{
              position: "absolute",
              top: 91 + 312,
              left: 25,
              fontSize: 19,
              opacity: 0.69,
              transform: "translateY(-50%)",
            }}
          >
            {clock(start + 120)}
          </span>
        </div>
        {entries.map(({ app, color, title, offset, minutes, label }, i) => {
          // Orbit around the central app while the near and far planes
          // travel in opposite directions, then flatten each one in sequence.
          const strip = motionEase((fold - 0.16 - 0.045 * i) / 0.75);
          const open = motionEase((expand - 0.03 * i) / 0.94);
          const depth = 1 - strip;
          const base = 1 - open;
          const w = 428 + 164 * strip + 72 * open;
          const h = 236 - 168 * strip + (minutes * 2.6 - 76) * open;
          const x =
            mix(1 + i * 179, 114, strip) - 37 * open + (i - 1) * 23 * orbit;
          const y =
            mix(5 + i * 88, 115 + i * 79, strip) +
            (102 + offset * 2.6 - 115 - i * 79) * open;
          const line =
            32 * depth + 34 * strip + ((minutes * 2.6 - 8) / 2 - 34) * open;
          const yaw = depth * (-22 + orbit * 33);
          const bank = depth * ((i - 1) * 2.5 + 1 - orbit * 6);
          const scale = 1 - depth * ((2 - i) * 0.055 + 0.135 * orbit);
          const icon = 43 + 3 * strip + 5 * open;
          const body = motionEase(1 - strip * 1.55);
          const trace = motionEase((strip - 0.52) / 0.48);
          const active = (fold > 0 && fold < 1) || (expand > 0 && expand < 1);
          return (
            <div
              key={app}
              style={{
                position: "absolute",
                left: x,
                top: y,
                width: w,
                height: h,
                transform: `perspective(900px) rotateY(${yaw}deg) rotateX(${(6 + orbit * 5) * depth}deg) rotateZ(${bank}deg) scale(${scale})${scene.glide(active)}`,
              }}
            >
              <div
                style={{
                  ...plane,
                  left: 108 * open,
                  overflow: "hidden",
                  borderRadius: 21 - 7 * strip + 2 * open,
                  background: dark ? "#1b1b2b" : "#fafaff",
                  boxShadow: `0 ${4 * depth}px 0 ${dark ? "#131527" : "#c7c9dd"}, 0 ${5 + depth * 18}px ${10 + depth * 30}px rgba(6,5,23,${(0.25 + depth * 0.23) * base}), 0 0 0 1px ${edge}`,
                }}
              >
                <div
                  style={{
                    ...plane,
                    background: `linear-gradient(110deg,${color} 0%, transparent 82%), linear-gradient(165deg, transparent 56%,${color})`,
                    opacity: 0.22 + 0.51 * strip - 0.51 * open,
                  }}
                />
                {body > 0 && (
                  <div
                    style={{
                      position: "absolute",
                      top: 62,
                      width: 428,
                      height: 174,
                      opacity: body,
                    }}
                  >
                    <AppBody
                      app={app}
                      color={color}
                      dark={dark}
                      phase={phase}
                    />
                  </div>
                )}
                <div
                  style={{
                    ...plane,
                    borderRadius: "inherit",
                    background: `linear-gradient(115deg,transparent ${-45 + travel * 170}%,#ffffff17 ${-20 + travel * 170}%,transparent ${12 + travel * 170}%)`,
                    boxShadow: rim,
                  }}
                />
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    top: 12,
                    bottom: 12,
                    width: 5,
                    borderRadius: 4,
                    background: color,
                    opacity: open,
                  }}
                />
                <svg
                  aria-hidden="true"
                  width="42"
                  height="12"
                  style={{
                    position: "absolute",
                    right: 20,
                    top: 26,
                    opacity: body,
                  }}
                >
                  {[5, 21, 37].map((cx) => (
                    <circle
                      key={cx}
                      cx={cx}
                      cy="6"
                      r="4.3"
                      fill="currentColor"
                      opacity=".46"
                    />
                  ))}
                </svg>
                {trace > 0 && (
                  <div
                    style={{
                      position: "absolute",
                      right: 25 + 21 * open,
                      top: "50%",
                      transform: `translateY(-50%) scale(${0.74 + 0.26 * open})`,
                      transformOrigin: "right center",
                      opacity: trace,
                    }}
                  >
                    <Trace
                      app={app}
                      dark={dark}
                      phase={0.4 + 0.6 * day}
                      color={color}
                    />
                  </div>
                )}
                <svg
                  aria-hidden="true"
                  width="12"
                  height="18"
                  style={{
                    position: "absolute",
                    top: "50%",
                    right: 17,
                    transform: "translateY(-50%)",
                    opacity: open * 0.56,
                  }}
                >
                  <path
                    d="M3 3L9 9L3 15"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <div
                style={{
                  position: "absolute",
                  top: line * base,
                  left: 19 * base,
                  transform: "translateY(-50%)",
                  fontSize: 19,
                  opacity: 0.84,
                  letterSpacing: "-.02em",
                }}
              >
                {clock(start + offset)}
              </div>
              <div
                style={{
                  position: "absolute",
                  top: line,
                  left: 89 + 9 * strip + 31 * open,
                  transform: "translateY(-50%)",
                  right: 75 + 84 * strip + 53 * open,
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                }}
              >
                <AppIcon app={app} color={color} size={icon} />
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      ...motionClip,
                      fontSize: 24 + 2 * strip - 2 * open,
                      letterSpacing: "-.036em",
                      fontWeight: 600,
                    }}
                  >
                    {title}
                  </div>
                  <div
                    style={{
                      fontSize: 16,
                      height: 22 * open,
                      opacity: motionEase(open * 1.7 - 0.7) * 0.78,
                      overflow: "hidden",
                      lineHeight: "22px",
                    }}
                  >
                    {label} &nbsp;·&nbsp; {minutes} min
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </ProductStage>
  );
}
