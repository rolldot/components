"use client";
import { useId } from "react";

import {
  motionClamp,
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import {
  defaultCards,
  type SearchReelId,
  searchReelTimeline,
} from "./timeline";

export interface SearchReelCard {
  title: string;
  value: string;
  detail?: string;
  color?: string;
  chart?: "bars" | "line" | "dial";
  samples?: readonly number[];
  progress?: number;
}

export interface SearchReelProps extends ProductMotionProps {
  /** Draws only the search pill and screens, without backdrop, so they sit inside your own layout. */
  inline?: boolean;
  /** Search text in the pill. */
  query?: string;
  /** Phone screens: `title`, `value`, `detail`, `color`, `chart`, `samples`, `progress`, or "title | value | detail". */
  cards?: readonly (SearchReelCard | string)[];
  /** Which card grows in the middle, counted from 0. Rounded and kept within the list. */
  selected?: number;
  /** Search time in frames at 30 fps before the screens start to appear. */
  searchFrames?: number;
  /** Moves, trims or stretches single parts: "search", "reel", "focus", "chart". */
  timing?: Timing<SearchReelId>;
}

const colors = ["#54deff", "#be9aff", "#ffdb73", "#ff5464", "#58ffbc"];
const charts = ["line", "bars", "dial", "line", "bars"] as const;
const series = [
  [15, 22, 18, 36, 45, 43, 59, 48, 50, 62, 55, 80, 74, 89],
  [63, 90, 65, 58, 81, 73, 93],
  [14, 22, 35, 28, 40, 65, 70, 58, 90, 68, 54, 76, 45],
  [
    42, 42, 45, 41, 42, 37, 89, 13, 44, 42, 53, 43, 41, 42, 41, 45, 41, 42, 36,
    95, 10, 49, 42, 54, 43, 41, 42, 41, 45, 41, 42, 37, 91, 13, 44, 42, 53, 43,
    42,
  ],
  [25, 42, 21, 68, 36, 83, 91],
];

function parseCard(entry: SearchReelCard | string): SearchReelCard {
  if (typeof entry !== "string") return entry;
  const [title, value = "", detail] = entry
    .split("|")
    .map((part) => part.trim());
  return { title, value, detail };
}

const route =
  "M14 125 L29 82 L45 88 L58 42 L104 54 L111 35 L130 39 L146 18 L180 41 L153 73 L175 98 L132 144 L103 117 L90 138 L56 117 L43 135 Z";

function Sprinter({ color, play }: { color: string; play: number }) {
  return (
    <g transform={`translate(${-12 * (1 - play)} 0)`} fill="#fff">
      {[55, 66, 79, 86, 108, 116].map((y, i) => (
        <path
          key={i}
          d={`M${37 + i * 3} ${y}l50 -2 -5 3Z`}
          opacity={0.18 + i * 0.06}
          fill={color}
        />
      ))}
      <path d="M109 65Q101 54 94 58L72 65L52 88L58 89L79 73L91 72L79 94Q75 104 86 110L103 113L110 94L105 93L123 72L119 62Z" />
      <path d="M116 55Q111 42 122 39Q137 39 134 50L136 54L133 54L130 61L122 59L119 65L110 60Z" />
      <path
        d="M120 45L132 46L135 50L129 50Z M78 72L99 63L87 77L80 78Z M108 66L110 79L121 69L120 79L105 91L89 97Z"
        fill="#121715"
      />
      <path
        d="M109 73L124 87L148 69L156 68L150 75L133 95Q126 102 119 97L101 84Z"
        stroke="#131a15"
        strokeWidth="2"
      />
      <path
        d="M89 102L112 91Q130 84 134 95L136 130L147 137L130 136L119 105L105 116L91 116Z"
        stroke="#131a15"
        strokeWidth="2"
      />
      <path
        d="M80 99L69 113L46 106L39 98L38 110L46 113L71 128Q79 130 94 111Z"
        fill={color}
      />
      <path
        d="M101 70L82 97L98 92L110 78Z M100 112L118 99L128 116L122 97Z"
        fill={color}
      />
    </g>
  );
}

function Chart({
  card,
  slot,
  play,
  color,
}: {
  card: SearchReelCard;
  slot: number;
  play: number;
  color: string;
}) {
  const uid = useId();
  const chart = card.chart ?? charts[slot];
  const data = card.samples?.filter(Number.isFinite);
  const values = data && data.length >= 2 ? data : series[slot];
  const high = values.reduce((a, b) => Math.max(a, b), 1);
  const amount = motionClamp(card.progress ?? 0.81) * play;
  const isRoute = slot === 0 && chart === "line" && !data?.length;
  const path = isRoute
    ? route
    : values
        .map(
          (value, i) =>
            `${i ? "L" : "M"}${9 + (184 * i) / (values.length - 1)} ${140 - (112 * Math.max(0, value)) / high}`,
        )
        .join(" ");
  const lit = `url(#${uid}lit)`;
  const fade = `url(#${uid}fade)`;
  return (
    <svg
      aria-hidden="true"
      width="202"
      height="172"
      viewBox="0 0 202 172"
      style={{ display: "block", overflow: "hidden" }}
    >
      <defs>
        <linearGradient id={`${uid}lit`} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="white" />
          <stop offset=".37" stopColor={color} />
          <stop offset="1" stopColor={color} stopOpacity=".4" />
        </linearGradient>
        <linearGradient id={`${uid}fade`} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor={color} />
          <stop offset="1" stopColor={color} stopOpacity=".02" />
        </linearGradient>
      </defs>
      {chart === "dial" ? (
        <>
          <g transform="translate(101 88)">
            <circle r="77" fill="none" stroke={color} strokeOpacity=".2" />
            {Array.from({ length: 98 }, (_, i) => (
              <path
                key={i}
                d={i % 8 ? "M0 -87V-81" : "M0 -88V-77"}
                stroke={i % 8 ? color : "white"}
                opacity={i % 8 ? 0.5 : 0.95}
                transform={`rotate(${-150 + (300 * i) / 97})`}
              />
            ))}
            <circle
              r="68"
              transform="rotate(120)"
              strokeWidth="10"
              stroke={color}
              opacity=".14"
              fill="none"
              pathLength="360"
              strokeDasharray="300 60"
            />
            {[24, 14, 9].map((n) => (
              <circle
                key={n}
                r="68"
                transform="rotate(120)"
                fill="none"
                stroke={n === 9 ? lit : color}
                strokeWidth={n}
                pathLength="360"
                strokeDasharray={`${amount * 300} 360`}
                opacity={n === 9 ? 1 : 0.1}
              />
            ))}
            <g transform={`rotate(${-150 + 300 * amount})`}>
              <path d="M0 -81L6 -62H-6Z" fill="white" />
              <path d="M0 -74V-65" stroke="#171717" strokeWidth="2" />
            </g>
          </g>
          <Sprinter color={color} play={play} />
          <text
            x="101"
            y="164"
            fill={color}
            fontSize={19}
            fontWeight={800}
            textAnchor="middle"
            fontStyle="italic"
          >
            {Math.round(amount * 100)}%
          </text>
        </>
      ) : chart === "bars" ? (
        slot === 1 && !card.chart ? (
          <>
            {Array.from({ length: 22 }, (_, j) => {
              const wave = Array.from({ length: 80 }, (_, i) => {
                const f = (i / 79) * (values.length - 1);
                const k = Math.min(values.length - 2, Math.floor(f));
                const h =
                  values[k] + (values[k + 1] - values[k]) * motionEase(f - k);
                return `${i ? "L" : "M"}${i * 2.7 - 5} ${118 + j * 2.7 - (h / high) * play * (88 - 2 * j) + Math.sin(i * 0.18 + j * 0.17 + play * 3) * 11}`;
              }).join(" ");
              return (
                <path
                  key={j}
                  d={wave}
                  fill="none"
                  stroke={j === 0 ? "white" : color}
                  strokeWidth={1.4}
                  opacity={1 - j * 0.038}
                />
              );
            })}
            <path d="M40 11a14 14 0 1 0 13 19A16 16 0 0 1 40 11" fill={lit} />
            {[18, 54, 76, 108, 144, 157, 184].map((x, i) => (
              <circle
                key={i}
                cx={x}
                cy={11 + ((i * 23) % 36)}
                r={i % 2 ? 0.8 : 1.4}
                fill="white"
                opacity={0.44 + 0.44 * Math.sin(i + play * 6)}
              />
            ))}
          </>
        ) : (
          values.map((v, i) => {
            const w = 168 / values.length;
            const h =
              ((106 * Math.max(0, v)) / high) *
              motionEase(1.35 * play - (0.35 * i) / values.length);
            return (
              <g
                key={i}
                transform={`translate(${12 + i * w} ${156 - (i * 26) / values.length - h})`}
              >
                <path
                  d={`M0 0l${w * 0.62} 4V${h + 4}l${-w * 0.62} -4Z`}
                  fill={fade}
                />
                <path
                  d={`M${w * 0.62} 4l${w * 0.35} -7v${h}l${-w * 0.35} 7Z`}
                  fill={color}
                  opacity=".29"
                />
                <path
                  d={`M0 0l${w * 0.35} -7 ${w * 0.62} 4 ${-w * 0.35} 7Z`}
                  fill={lit}
                />
              </g>
            );
          })
        )
      ) : (
        <>
          {isRoute ? (
            <g transform="rotate(17 101 86)" fill="none">
              {Array.from({ length: 15 }, (_, i) => (
                <path
                  key={i}
                  d={`M${i * 19 - 28} -50V240 M-40 ${i * 17 - 30}h290`}
                  stroke={color}
                  strokeWidth={i % 4 ? 1 : 3.5}
                  opacity={0.19}
                />
              ))}
              <path
                d="M-20 174L69 87L76 85L155 85L225 16"
                stroke={color}
                opacity=".22"
                strokeWidth="6"
              />
              <path
                d="M-10 42Q66 104 69 132T189 158"
                stroke={color}
                opacity=".23"
                strokeWidth="14"
              />
            </g>
          ) : (
            <>
              {[35, 70, 105, 140].map((y) => (
                <path
                  key={y}
                  d={`M8 ${y}h186`}
                  stroke="white"
                  opacity=".27"
                  strokeDasharray="2 4"
                />
              ))}
              <path d={`${path} V157H9Z`} fill={fade} opacity={0.38 * play} />
            </>
          )}
          {[14, 7, 3].map((n) => (
            <path
              key={n}
              d={path}
              fill="none"
              stroke={n === 3 ? lit : color}
              strokeWidth={n}
              opacity={n === 3 ? 1 : 0.12}
              pathLength="1"
              strokeDasharray="1"
              strokeDashoffset={1 - play}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          <circle
            cx={isRoute ? 14 : 193}
            cy={isRoute ? 125 : 140 - (112 * values[values.length - 1]) / high}
            r="5"
            stroke="white"
            strokeWidth="2"
            fill={color}
            opacity={isRoute ? 1 : motionEase(play * 8 - 7)}
          />
        </>
      )}
    </svg>
  );
}
function Screen({
  card,
  slot,
  color,
  play,
}: {
  card: SearchReelCard;
  slot: number;
  color: string;
  play: number;
}) {
  const tint = (percent: number) =>
    `color-mix(in srgb,${color} ${percent}%, transparent)`;
  const values = card.samples?.length ? card.samples : series[slot];
  const high = values.reduce((a, b) => Math.max(a, b), 1);
  return (
    <div
      style={{
        position: "relative",
        width: 220,
        height: 430,
        borderRadius: 36,
        padding: 3,
        boxSizing: "border-box",
        background:
          "linear-gradient(124deg,#4d5055,#eceff3 9%,#5f636b 19%,#242529 58%,#8d9297 81%,#151619)",
        boxShadow:
          "0 26px 36px -17px #000b, 0 7px 10px -4px #0008, inset 0 0 1px 1px #ffffff66",
      }}
    >
      <div
        style={{
          position: "relative",
          overflow: "hidden",
          border: "6px solid #060607",
          boxSizing: "border-box",
          borderRadius: 34,
          width: "100%",
          height: "100%",
          background: `linear-gradient(153deg,${tint(32)}, transparent 42%),linear-gradient(5deg, #101114 11%,${tint(9)} 38%, transparent 76%),#0a0c10`,
          color: "white",
        }}
      >
        <div
          style={{
            fontWeight: 700,
            fontSize: 10,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            height: 26,
            padding: "0 16px",
          }}
        >
          9:41
          <div
            style={{
              position: "absolute",
              left: 77,
              top: 5,
              width: 48,
              height: 13,
              borderRadius: 9,
              background: "#000",
            }}
          />
          <svg
            aria-hidden="true"
            width="30"
            height="9"
            viewBox="0 0 36 10"
            fill="currentColor"
          >
            <path d="M0 9V6H2V9 M3 9V4H5V9 M6 9V2H8V9 M9 9V0H11V9 M16 1H33V9H16Z M34 3H36V7H34Z" />
          </svg>
        </div>
        <div
          style={{
            padding: "5px 14px 0",
            display: "flex",
            alignItems: "center",
            gap: 7,
            height: 28,
          }}
        >
          <svg aria-hidden="true" width="21" height="16" fill={color}>
            <path d="M0 15L8 1H12L4 15ZM6 15L14 1H18L10 15ZM12 15L18 5L21 15Z" />
          </svg>
          <div
            style={{ ...motionClip, flex: 1, fontSize: 17, fontWeight: 700 }}
          >
            {card.title}
          </div>
          <svg aria-hidden="true" width="18" height="6" fill="currentColor">
            {[3, 9, 15].map((x) => (
              <circle key={x} cx={x} cy="3" r="1.5" />
            ))}
          </svg>
        </div>
        <div
          style={{
            ...motionClip,
            margin: "4px 13px 0",
            height: 52,
            lineHeight: "52px",
            letterSpacing: "-.065em",
            fontWeight: 750,
            fontStyle: "italic",
            fontSize: Math.max(
              20,
              Math.min(54, 285 / Math.max(1, card.value.length)),
            ),
          }}
        >
          {card.value}
        </div>
        <div
          style={{
            ...motionClip,
            margin: "0 15px 6px",
            fontSize: 14,
            fontWeight: 550,
            color: "#e1e2e5",
            height: 19,
          }}
        >
          {card.detail}
        </div>
        <Chart card={card} slot={slot} color={color} play={play} />
        <div
          style={{
            display: "flex",
            alignItems: "center",
            margin: "11px 14px 0",
            borderTop: "1px solid #ffffff24",
            height: 42,
            justifyContent: "space-between",
          }}
        >
          {["M", "T", "W", "T", "F", "S", "S"].map((day, i) => {
            const value = values[Math.floor((i / 7) * values.length)] / high;
            return (
              <div
                key={i}
                style={{
                  textAlign: "center",
                  fontWeight: 600,
                  fontSize: 10,
                  color: i === 6 ? color : "#bbbcc2",
                }}
              >
                <svg
                  aria-hidden="true"
                  width="18"
                  height="19"
                  style={{ display: "block" }}
                >
                  <circle
                    cx="9"
                    cy="9"
                    r="6"
                    stroke="#ffffff22"
                    strokeWidth="2.7"
                    fill="none"
                  />
                  <circle
                    cx="9"
                    cy="9"
                    r="6"
                    stroke={color}
                    strokeLinecap="round"
                    strokeWidth="2.7"
                    fill="none"
                    transform="rotate(-90 9 9)"
                    pathLength="1"
                    strokeDasharray={`${motionClamp(value * play) * 0.96} 1`}
                  />
                </svg>
                {day}
              </div>
            );
          })}
        </div>
        <svg
          aria-hidden="true"
          width="202"
          height="27"
          viewBox="0 0 202 27"
          fill="none"
          stroke="#cbcdd4"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M25 14L32 7L39 14V21H25Z M95 19V12 M101 19V6 M107 19V10 M164 21Q170 10 176 21" />
          <circle cx="170" cy="10" r="3" />
          <path d="M95 19V12 M101 19V6 M107 19V10" stroke={color} />
        </svg>
        <div
          style={{
            position: "absolute",
            bottom: 6,
            left: 65,
            width: 72,
            height: 3,
            borderRadius: 3,
            background: "#ffffffbe",
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `linear-gradient(115deg,transparent ${play * 130 - 65}%,#ffffff0d ${play * 130 - 36}%, transparent ${play * 130 - 8}%)`,
          }}
        />
      </div>
    </div>
  );
}
export function SearchReel(props: SearchReelProps) {
  const {
    query = "Activity dashboards",
    cards = defaultCards,
    selected = 2,
    inline = false,
  } = props;
  const scene = useProductMotion({
    ...props,
    background:
      props.background ??
      (props.theme === "light"
        ? "linear-gradient(165deg,#fbfcfe,#dfe3e7)"
        : "linear-gradient(165deg,#23272b,#0d1013 57%,#15191c)"),
    accent: props.accent ?? "#d3ff63",
  });
  const timeline = useTimeline(
    searchReelTimeline,
    props,
    scene.length,
    props.timing,
  );
  const progress = (id: SearchReelId) => timeline.get(id).progress(scene.frame);
  const reel = progress("reel");
  const reveal = motionEase(reel * 2.25);
  const focus = motionEase(progress("focus"));
  const chosen = Math.min(cards.length - 1, Math.max(0, Math.round(selected)));
  // Rotate the ordering around the selection without cloning a screen.
  const middle = Math.floor(cards.length / 2);
  const distance = Math.min(3, middle + 1.15) * 238 * (1 - motionEase(reel));
  const result = `${cards.length} ${cards.length === 1 ? "match" : "matches"}`;

  return (
    <ProductStage
      scene={scene}
      inline={inline}
      designWidth={1280}
      designHeight={720}
    >
      <div
        style={{
          position: "relative",
          width: 1280,
          height: 720,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: 360 - (cards.length ? 296 * reveal : 0),
            padding: "11px 20px",
            borderRadius: 60,
            border: `1px solid ${scene.edge}`,
            background: scene.dark ? "#ffffff07" : "#ffffff73",
            boxShadow: scene.dark
              ? "inset 0 1px 0 #ffffff08"
              : "0 5px 16px #0f172509",
            transform: `translate(-50%, -50%) scale(${1.42 - 0.42 * reveal})`,
            display: "flex",
            alignItems: "center",
            gap: 16,
            width: "max-content",
            maxWidth: 820,
          }}
        >
          <svg
            aria-hidden="true"
            width="34"
            height="34"
            viewBox="0 0 34 34"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            style={{ flexShrink: 0 }}
          >
            <circle cx="14" cy="14" r="11" opacity={0.2 + 0.8 * reveal} />
            <circle
              cx="14"
              cy="14"
              r="11"
              strokeDasharray="36 36"
              transform={`rotate(${progress("search") * 360} 14 14)`}
            />
            <path d="M22 22L31 31" />
          </svg>
          <div style={{ ...motionClip, fontWeight: 600, fontSize: 34 }}>
            {query}
          </div>
          <div
            style={{
              position: "relative",
              flexShrink: 0,
              fontSize: 21,
              fontWeight: 550,
              color: scene.muted,
              width: Math.max(140, result.length * 15),
              whiteSpace: "nowrap",
              height: 32,
              overflow: "hidden",
              lineHeight: "32px",
              textAlign: "center",
              borderLeft: `1px solid ${scene.edge}`,
              paddingLeft: 12,
            }}
          >
            <div style={{ transform: `translateY(${-32 * reveal}px)` }}>
              Searching
            </div>
            <div style={{ transform: `translateY(${-32 * reveal}px)` }}>
              {result}
            </div>
          </div>
        </div>
        {!inline && props.background === undefined && (
          <svg
            aria-hidden="true"
            width="1280"
            height="720"
            style={{
              position: "absolute",
              inset: 0,
              opacity: 0.095 * reveal,
              pointerEvents: "none",
            }}
            fill="none"
            stroke="currentColor"
          >
            {Array.from({ length: 8 }, (_, i) => (
              <path
                key={i}
                d={`M-300 ${536 + 46 * i} Q${565 - 39 * i} ${905 + 44 * i} 1500 ${225 + 72 * i}`}
                strokeWidth={1.4}
              />
            ))}
          </svg>
        )}
        {cards.map((entry, i) => {
          const card = parseCard(entry);
          const position = (i - chosen + middle + cards.length) % cards.length;
          const delta = position - middle;
          const slot = i % colors.length;
          const x = delta * 233 + distance + Math.sign(delta) * 35 * focus;
          const enter = motionEase(
            (reel - 0.13 - Math.min(5, position) * 0.043) * 2.75,
          );
          const scale =
            0.82 +
            0.18 * enter +
            (delta === 0 ? 0.255 : -0.036 * Math.abs(delta)) * focus;
          if (Math.abs(x) > 785 || !enter) return null;
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                left: 530,
                top: 181,
                transform: `perspective(1200px) translate(${x}px,${(1 - enter) * 115 + (Math.abs(delta) * 8 - 6) * focus}px) rotateY(${(1 - enter) * -30 - delta * 6 * focus}deg) rotateX(${(1 - enter) * 9}deg) scale(${scale})`,
                opacity: enter,
              }}
            >
              <Screen
                card={card}
                slot={slot}
                color={
                  card.color ?? (delta === 0 ? scene.accent : colors[slot])
                }
                play={
                  delta === 0
                    ? 0.24 + 0.76 * motionEase(progress("chart"))
                    : motionEase(
                        (reel - 0.22 - Math.min(5, position) * 0.036) * 1.67,
                      )
                }
              />
            </div>
          );
        })}
      </div>
    </ProductStage>
  );
}
