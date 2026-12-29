"use client";

import type { CSSProperties } from "react";
import {
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductPointer,
  ProductStage,
  samplePointer,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type ConnectorPathId, connectorPathTimeline } from "./timeline";

export interface ConnectorPathProps extends ProductMotionProps {
  /** Draws only the panels, without the audio deck, backdrop or fit to the frame, for your own layout. */
  inline?: boolean;
  /** Name at the top of the first panel. */
  workspace?: string;
  /** Name of the app that gets connected, in the list and on the permission screen. */
  connector?: string;
  /** Line under the app name that says what access is asked for. */
  permission?: string;
  /** Label of the allow button. After the click it changes to Connecting and Connected. */
  action?: string;
  /** Shows or hides the animated mouse pointer. */
  pointer?: boolean;
  /** Extra frames at 30 fps the permission screen waits before the allow click. Negative counts as 0. */
  reviewFrames?: number;
  /** Moves, trims or stretches single parts: "browse", "select", "approve", "connected", "fade". */
  timing?: Timing<ConnectorPathId>;
}

const paths = {
  files: "M12 16V3m-5 5 5-5 5 5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4",
  link: "M9 15l6-6m-5-1 3-3a4.25 4.25 0 0 1 6 6l-3 3m-2 2-3 3a4.25 4.25 0 0 1-6-6l3-3",
  sliders:
    "M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0m7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
  arrow: "m9 6 6 6-6 6",
  plus: "M12 5v14M5 12h14",
  check: "m4 12 5 5L20 6",
};
function Icon({
  name,
  size = 22,
}: {
  name: keyof typeof paths;
  size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flexShrink: 0 }}
    >
      <path d={paths[name]} />
    </svg>
  );
}

const center: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};
const menu = [
  ["files", "Upload files"],
  ["link", "Connectors"],
  ["sliders", "Preferences"],
] as const;
// The cursor and its targets share the same plane throughout the camera move.
const browseTarget = { x: 268, y: 160 };
const addTarget = { x: 576, y: 186 };
const allowTarget = { x: 553, y: 246 };

// A recessed stereo deck. All transport indicators use the same local clock.
function Deck({
  frame,
  custom,
  dark,
  accent,
  open,
  done,
}: {
  frame: number;
  custom: boolean;
  dark: boolean;
  accent: string;
  open: number;
  done: number;
}) {
  const t = frame;
  const metal =
    "conic-gradient(from 25deg,#44454c,#a1a1ad 12%,#34363e 23%,#53555e 36%,#afaeb4 47%,#32333d 62%,#7d7e87 74%,#b0aeb6 80%,#373942 94%,#44454c)";
  const inset = "inset 0 3px 6px #000b,0 1px 1px #ffffff38";
  const playhead = 100 + ((t * 2.35) % 648);
  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        left: -99,
        top: -80,
        width: 810,
        height: 458,
        background: dark
          ? "linear-gradient(125deg,#575763,#272833 50%,#44454e)"
          : "linear-gradient(125deg,#f6f7fc,#afb3c0 55%,#ebedf2)",
        color: "#dedcea",
        transform: `scale(${1 + 0.026 * (1 - open)})`,
        opacity: custom ? 0.62 : 0.94,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: "10px 24px auto",
          height: 42,
          background: "linear-gradient(115deg,#22222c,#101117)",
          borderRadius: 12,
          boxShadow: inset,
          ...center,
          gap: 20,
        }}
      >
        <svg width="86" height="22" viewBox="0 0 86 22" fill="currentColor">
          <path d="M3 4H5V18H3zM6 11l10-7v14zM70 4l10 7-10 7zM81 4h2v14h-2z" />
          <path fill={accent} d="M38 3l13 8-13 8z" />
        </svg>
        <div
          style={{
            fontFamily: "monospace",
            fontSize: 15,
            letterSpacing: 1.6,
            color: accent,
          }}
        >
          00:0{Math.floor(t / 30)}.{String(Math.floor(t % 30)).padStart(2, "0")}
        </div>
        <svg width="298" height="22" viewBox="0 0 298 22">
          {[0, 1].map((i) => (
            <g key={i} transform={`translate(0 ${i * 11 + 2})`}>
              <path
                d="M0 4H298"
                stroke="#373945"
                strokeWidth="6"
                strokeDasharray="4 2"
              />
              <path
                d={`M0 4H${Math.round(194 + 32 * Math.sin(0.28 * t + i) + 23 * Math.sin(0.7 * t + i) + 36 * done)}`}
                stroke={done > 0.5 ? "#6de7c6" : accent}
                strokeWidth="6"
                strokeDasharray="4 2"
              />
            </g>
          ))}
        </svg>
        <div
          style={{ fontSize: 12, letterSpacing: 1, fontFamily: "monospace" }}
        >
          48 kHz
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          inset: "61px 11px 62px",
          borderRadius: 18,
          boxShadow: inset,
          background: "linear-gradient(130deg,#23232f,#0e0e16)",
        }}
      >
        {[0, 1].map((side) => (
          <div
            key={side}
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: side ? 718 : 0,
              width: 70,
              ...center,
              flexDirection: "column",
              gap: 25,
            }}
          >
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                style={{
                  position: "relative",
                  width: 50,
                  height: 50,
                  borderRadius: "50%",
                  background:
                    "repeating-conic-gradient(#888994 0deg 2deg,transparent 2deg 15deg)",
                  ...center,
                }}
              >
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: "50%",
                    background: metal,
                    boxShadow:
                      "0 0 0 3px #15161a,0 4px 7px 3px #0009,inset 0 1px 1px #ffffff99",
                    ...center,
                  }}
                >
                  <div
                    style={{
                      width: 31,
                      height: 31,
                      borderRadius: "50%",
                      background: "linear-gradient(155deg,#53555f,#242631)",
                      boxShadow: "0 1px 1px #fff4,inset 0 0 2px #000",
                      transform: `rotate(${((i * 97 + side * 54) % 210) - 96}deg)`,
                    }}
                  >
                    <div
                      style={{
                        width: 2,
                        height: 9,
                        margin: "1px auto",
                        background: accent,
                        boxShadow: `0 0 5px ${accent}`,
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ))}
        <div
          style={{
            position: "absolute",
            inset: "8px 72px",
            borderRadius: 10,
            overflow: "hidden",
            background: "#101117",
            boxShadow: inset,
          }}
        >
          {[0, 1, 2, 3].map((i) => (
            <svg
              key={i}
              width="644"
              height="78"
              style={{ display: "block", opacity: 0.54 }}
            >
              <rect
                x={(i * 34) % 67}
                y="4"
                width={590 - i * 24}
                height="69"
                rx="6"
                fill={i % 2 ? "#72badb" : accent}
                opacity=".2"
              />
              <path
                stroke={i % 2 ? "#72badb" : accent}
                strokeWidth="2"
                d={Array.from({ length: 190 }, (_, j) => {
                  const a =
                    3 +
                    Math.abs(
                      Math.sin(j * 0.085 + i) *
                        Math.cos(j * 0.46) *
                        Math.sin(j * 0.89 + i),
                    ) *
                      28;
                  return `M${j * 3 + ((i * 34) % 67)} ${39 - a}v${2 * a}`;
                }).join("")}
              />
            </svg>
          ))}
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          bottom: 11,
          left: 24,
          right: 24,
          height: 42,
          borderRadius: 10,
          background: "#15161d",
          boxShadow: inset,
          overflow: "hidden",
        }}
      >
        <svg width="762" height="42">
          <path
            stroke={accent}
            strokeWidth="2"
            d={Array.from({ length: 248 }, (_, i) => {
              const h =
                1 +
                Math.abs(
                  Math.sin(i * 0.14) * Math.cos(i * 0.77) * Math.sin(i * 0.047),
                ) *
                  15;
              return `M${10 + i * 3} ${21 - h}v${h * 2}`;
            }).join("")}
          />
          <rect width={playhead} height="42" fill={accent} opacity=".18" />
          <path
            transform={`translate(${playhead},0)`}
            fill="#fff"
            d="M-5 0H5L1 7V42H-1V7Z"
          />
        </svg>
      </div>
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: dark
            ? "radial-gradient(ellipse,#06061380,#0a091a33 65%,#0b0a1255)"
            : "#1d213617",
        }}
      />
    </div>
  );
}

export function ConnectorPath(props: ConnectorPathProps) {
  const {
    workspace = "Orbit",
    connector = "Cadence",
    permission = "Read your audio library",
    action = "Allow access",
    inline = false,
    pointer = true,
    accent = "#a593ff",
  } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    background: props.background ?? (dark ? "#101015" : "#eeedf4"),
    ink: props.ink ?? (dark ? "#f6f5fb" : "#201f2b"),
  });
  const { frame, edge, color, muted } = scene;
  const tl = useTimeline(
    connectorPathTimeline,
    props,
    scene.length,
    props.timing,
  );
  const browse = tl.get("browse"),
    select = tl.get("select"),
    approve = tl.get("approve"),
    connected = tl.get("connected");
  const open = motionEase(browse.progress(frame)),
    review = motionEase(select.progress(frame)),
    done = motionEase(connected.progress(frame));
  const transport = Math.max(0, Math.min(frame, tl.get("fade").end));
  const packet = motionEase(approve.progress(frame));
  const menuFocus = motionEase((frame - browse.start + 10) / 7);
  const plusFocus = motionEase((frame - select.start + 10) / 7);
  const tip = samplePointer(
    [
      { frame: browse.start - 22, x: 176, y: 229 },
      { frame: browse.start - 3, ...browseTarget, bend: -0.14 },
      { frame: browse.start, ...browseTarget, click: true },
      { frame: browse.end, ...browseTarget },
      { frame: select.start - 3, ...addTarget, bend: -0.09 },
      { frame: select.start, ...addTarget, click: true },
      { frame: Math.max(select.end, approve.start - 20), ...addTarget },
      { frame: approve.start - 3, ...allowTarget, bend: 0.15 },
      { frame: approve.start, ...allowTarget, click: true },
    ],
    frame,
  );

  const panel: CSSProperties = {
    ...scene.panel,
    position: "absolute",
    width: 300,
    border: 0,
    borderRadius: 24,
    background: dark
      ? "linear-gradient(132deg,#393945,#21212c 42%,#16161e 88%,#23222d)"
      : "linear-gradient(120deg,#fff,#eeedf6)",
    boxShadow: `inset 0 1.5px 1px #ffffff57,inset 0 0 0 1px ${edge},0 1px 0 #090a1088,0 4px 0 ${dark ? "#12121c" : "#c3c4d2"},0 7px 14px #0006,0 28px 48px -12px #050615b3`,
  };
  const tint = (weight: number) =>
    `color-mix(in srgb, ${accent} ${weight}%, transparent)`;
  const success = dark ? "#77e4ba" : "#107856";
  const badge = (name: "orbit" | "wave" | "pages" | "prism", size = 36) => (
    <div
      style={{
        ...center,
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: size * 0.3,
        color: "#fff",
        position: "relative",
        background: {
          orbit: `radial-gradient(circle at 30% 5%,#f0deff,${accent} 26%,#6f3cd6 72%,#40247e)`,
          wave: "linear-gradient(145deg,#ffe5a7,#ff8043 35%,#e8354c 78%,#99253b)",
          pages: "linear-gradient(160deg,#95fbff,#238dda 57%,#3551b8)",
          prism: "linear-gradient(150deg,#b7ffd4,#21c49f 45%,#01695e)",
        }[name],
        boxShadow:
          "inset 0 1.5px 1px #fff9,inset 0 -2px 3px #0003,0 2px 3px #0004,0 5px 10px #0002",
      }}
    >
      <svg
        aria-hidden="true"
        width={size}
        height={size}
        viewBox="0 0 48 48"
        style={{ filter: "drop-shadow(0 1.5px 1px #0004)" }}
      >
        {name === "orbit" ? (
          <g transform="rotate(-35 24 24)">
            <circle cx="24" cy="24" r="11" fill="white" />
            <path
              d="M13 18 Q2 19 5 26 Q11 34 36 29 Q50 21 35 18"
              fill="none"
              stroke="#552897"
              strokeWidth="3"
            />
            <ellipse
              cx="24"
              cy="24"
              rx="19"
              ry="6.5"
              stroke="white"
              fill="none"
              strokeWidth="2.2"
            />
            <circle cx="24" cy="22" r="9" fill="#fff" />
          </g>
        ) : name === "wave" ? (
          [5, 9, 14, 10, 6].map((h, i) => {
            const amplitude = h * (1 + 0.15 * Math.sin(i + transport * 0.32));
            return (
              <rect
                key={i}
                x={9 + i * 6.4}
                y={24 - amplitude}
                width="4.3"
                height={2 * amplitude}
                rx="2.15"
                fill="white"
              />
            );
          })
        ) : name === "pages" ? (
          <g>
            <rect
              x="11"
              y="12"
              width="21"
              height="25"
              rx="4"
              transform="rotate(-14 22 24)"
              fill="#b9e8ff"
            />
            <rect x="16" y="10" width="21" height="26" rx="4" fill="white" />
            <path
              stroke="#3893d8"
              strokeWidth="2"
              d="M20 17h13M20 22h13M20 27h7"
            />
          </g>
        ) : (
          <g>
            <path fill="white" d="M24 7 8 34 24 29Z" />
            <path fill="#bcffe6" d="M24 7V29L40 34Z" />
            <path fill="#6fe9d4" d="M8 34 24 29 40 34 24 40Z" />
          </g>
        )}
      </svg>
    </div>
  );
  const apps = [
    ["pages", "Notebook"],
    ["wave", connector],
    ["prism", "Facet"],
  ] as const;
  return (
    <ProductStage
      scene={scene}
      inline={inline}
      designWidth={800}
      designHeight={450}
    >
      {!inline && (
        <Deck
          frame={transport}
          custom={props.background !== undefined}
          dark={dark}
          accent={accent}
          open={open}
          done={done}
        />
      )}
      <div
        style={{
          position: "relative",
          width: 612,
          height: 298,
          fontSize: 20,
          letterSpacing: "-.025em",
          transform: `scale(${1 + 0.18 * (1 - open) + 0.14 * review}) translate(${156 * (1 - open) - 46 * review}px,${16 * (1 - open) - 16 * review}px)`,
        }}
      >
        <div
          style={{
            ...panel,
            left: 0,
            top: 0,
            height: 266,
            opacity: 1,
            transformOrigin: "right center",
            transform: `perspective(940px) rotateY(${-12 * review}deg) scale(${1 - 0.19 * review})`,
            filter: `brightness(${1 - 0.21 * review})`,
          }}
        >
          <div
            style={{
              ...center,
              height: 74,
              padding: "0 22px",
              gap: 12,
              justifyContent: "start",
              fontWeight: 650,
              fontSize: 23,
            }}
          >
            {badge("orbit", 38)}
            <span style={motionClip}>{workspace}</span>
          </div>
          <div style={{ margin: "0 20px", height: 1, background: edge }} />
          {menu.map(([icon, label], i) => (
            <div
              key={icon}
              style={{
                display: "flex",
                alignItems: "center",
                position: "absolute",
                left: 10,
                right: 10,
                top: browseTarget.y - 26 + (i - 1) * 56,
                height: 52,
                borderRadius: 14,
                paddingLeft: 18,
                gap: 14,
                background:
                  i === 1
                    ? `linear-gradient(105deg,${tint(menuFocus * 40)},${tint(menuFocus * 18)})`
                    : "transparent",
                boxShadow:
                  i === 1
                    ? `inset 0 1px 0 ${tint(menuFocus * 55)},inset 0 0 0 1px ${tint(menuFocus * 22)}`
                    : "none",
              }}
            >
              <Icon name={icon} />
              {label}
              {i === 1 && (
                <div
                  style={{
                    ...center,
                    position: "absolute",
                    left: browseTarget.x - 22,
                    width: 24,
                    height: 24,
                  }}
                >
                  <Icon name="arrow" size={20} />
                </div>
              )}
            </div>
          ))}
        </div>
        <div
          style={{
            ...panel,
            left: 312,
            top: 32,
            height: 266,
            opacity: open,
            transformOrigin: "left center",
            transform: `translateX(${-18 * (1 - open)}px) scale(${0.92 + 0.08 * open})`,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              opacity: 1 - motionEase(review * 2),
            }}
          >
            <div
              style={{
                ...center,
                justifyContent: "start",
                paddingLeft: 24,
                height: 64,
                fontSize: 21,
                fontWeight: 650,
              }}
            >
              Browse connectors
            </div>
            {apps.map(([icon, label], i) => (
              <div
                key={icon}
                style={{
                  display: "flex",
                  alignItems: "center",
                  position: "absolute",
                  left: 10,
                  right: 10,
                  top: addTarget.y - 32 - 28 + (i - 1) * 62,
                  height: 56,
                  paddingLeft: 12,
                  borderRadius: 14,
                  gap: 14,
                  background: i === 1 ? tint(plusFocus * 18) : "transparent",
                }}
              >
                {badge(icon)}
                <span style={{ ...motionClip, maxWidth: 152 }}>{label}</span>
                <div
                  style={{
                    ...center,
                    position: "absolute",
                    left: addTarget.x - 312 - 10 - 16,
                    width: 32,
                    height: 32,
                    borderRadius: 10,
                    boxShadow: "inset 0 1px 1px #ffffff40,0 2px 3px #0002",
                    background:
                      i === 1
                        ? `color-mix(in srgb,${accent} ${100 * plusFocus}%,${edge})`
                        : edge,
                    color: i === 1 && plusFocus > 0.5 ? "#161620" : color,
                  }}
                >
                  <Icon name="plus" size={20} />
                </div>
              </div>
            ))}
          </div>
          <div
            style={{
              ...center,
              position: "absolute",
              inset: 0,
              flexDirection: "column",
              opacity: motionEase((review - 0.35) / 0.65),
              transform: `translateX(${60 * (1 - review)}px)`,
            }}
          >
            <div style={{ ...center, position: "absolute", top: 30 }}>
              {badge("orbit", 50)}
              <svg
                aria-hidden="true"
                width="72"
                height="24"
                viewBox="0 0 72 24"
              >
                <path
                  d="M5 12H67"
                  stroke={muted}
                  strokeWidth="2"
                  strokeDasharray="3 4"
                />
                <path
                  d="M5 12H67"
                  stroke={success}
                  strokeWidth="3"
                  pathLength={1}
                  strokeDasharray={1}
                  strokeDashoffset={1 - done}
                />
                <g
                  transform={`translate(${5 + 62 * packet} 12)`}
                  opacity={1 - done}
                >
                  <circle r="10" fill={accent} opacity=".16" />
                  <circle r="6" fill={accent} opacity=".38" />
                  <circle r="3.5" fill={accent} />
                  <circle r="2" fill="white" />
                </g>
              </svg>
              {badge("wave", 50)}
            </div>
            <div
              style={{
                ...motionClip,
                position: "absolute",
                top: 99,
                maxWidth: 260,
                fontSize: 26,
                fontWeight: 650,
              }}
            >
              {connector}
            </div>
            <div
              style={{
                ...motionClip,
                position: "absolute",
                top: 137,
                maxWidth: 260,
                fontSize: 17,
                color: muted,
              }}
            >
              {permission}
            </div>
            <div
              style={{
                ...center,
                position: "absolute",
                top: allowTarget.y - 32 - 26,
                height: 52,
                width: 256,
                borderRadius: 14,
                gap: 8,
                fontSize: 19,
                fontWeight: 650,
                background: `color-mix(in srgb, ${accent} ${100 * (1 - done)}%, ${dark ? "#77e4ba" : "#92ecc5"})`,
                color: "#161620",
                backgroundImage:
                  "linear-gradient(175deg,#ffffff45,transparent 65%,#0001)",
                boxShadow: `inset 0 1px 1px #fff9,inset 0 -2px 1px #0002,0 3px 5px #0003,0 6px 20px ${tint(16)}`,
              }}
            >
              {done > 0.5 && <Icon name="check" size={20} />}
              <span style={{ ...motionClip, maxWidth: 168 }}>
                {done > 0.5
                  ? "Connected"
                  : frame >= approve.start
                    ? "Connecting…"
                    : action}
              </span>
            </div>
          </div>
        </div>
        {pointer && (
          <ProductPointer
            x={tip.x}
            y={tip.y}
            age={tip.age}
            size={36}
            color={dark ? "#fff" : "#111322"}
            accent={accent}
            opacity={1 - motionEase(tl.get("fade").progress(frame))}
          />
        )}
      </div>
    </ProductStage>
  );
}
