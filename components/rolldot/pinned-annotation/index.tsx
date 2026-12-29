"use client";

import { type ReactNode, useId } from "react";
import {
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type PinnedAnnotationId, pinnedAnnotationTimeline } from "./timeline";

const silence = { x: 412, y: 142, width: 128, height: 152 };

export interface PinnedAnnotationProps extends ProductMotionProps {
  /** Your own content in the 960 by 500 pixel area, in place of the built-in audio editor. */
  children?: ReactNode;
  /** Box to mark: `x`, `y`, `width`, `height` in pixels of the 960 by 500 content area. */
  target?: { x: number; y: number; width: number; height: number };
  /** Text of the note at the end of the arrow. */
  label?: string;
  /** File name in the title bar of the built-in editor. Ignored when you pass `children`. */
  fileName?: string;
  /** Magnification at the start, at least 1. Lowered if the marked box would not fit the picture. */
  zoom?: number;
  /** Angle in degrees that the content has tilted to after the camera pulls back. */
  tilt?: number;
  /** Length of the camera pull back in frames at 30 fps. */
  duration?: number;
  /** Moves, trims or stretches single parts: "box", "label", "arrow", "camera". */
  timing?: Timing<PinnedAnnotationId>;
}

const paths = {
  sound: "M2 10v4m4-8v12M10 3v18m4-14v10m4-12v14m4-9v4",
  export: "M12 16V3m-5 5 5-5 5 5M4 14v5q0 2 2 2h12q2 0 2-2v-5",
  back: "M4 4v16M20 5 9 12l11 7z",
  next: "M20 4v16M4 5l11 7-11 7z",
  play: "M6 4v16l14-8z",
  volume: "M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14",
  cut: "M8 8l13 12M8 16 21 4M9 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
};
function Icon({
  name,
  size = 24,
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
      fill={name === "play" ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
      style={{
        // In the line, also where Tailwind makes every symbol a block.
        display: "inline",
        verticalAlign: "baseline",
      }}
    >
      <path d={paths[name]} />
    </svg>
  );
}

const row = { display: "flex", alignItems: "center", gap: 18 };
const bars = Array.from({ length: 175 }, (_, i) => {
  const x = 45 + i * 5;
  const energy = Math.abs(
    Math.sin(i * 0.153) * 0.54 +
      Math.sin(i * 0.415) * 0.24 +
      Math.cos(i * 0.063) * 0.22,
  );
  const amplitude = x >= silence.x && x <= silence.x + silence.width ? 5 : 126;
  return {
    x,
    height:
      4 + amplitude * energy * (0.62 + 0.38 * Math.abs(Math.sin(i * 4.74))),
  };
});

function Editor({
  scene,
  fileName,
}: {
  scene: ReturnType<typeof useProductMotion>;
  fileName: string;
}) {
  const { dark, color, edge, muted } = scene;
  const surface = dark ? "#1d2027" : "#fff";
  const key = useId();
  const ice = dark ? "#78e2ff" : "#006ab1";
  const violet = dark ? "#b092ff" : "#6227cd";
  const scan = motionEase(scene.frame / 17);
  const play = 6 + scan;
  const line = 48 + play * 54;
  return (
    <div
      style={{
        height: "100%",
        background: dark
          ? "linear-gradient(145deg,#393c46,#21222a 43%,#191920 86%,#272633)"
          : "linear-gradient(145deg,#fff,#edf0f8)",
        borderRadius: 24,
        boxShadow: `inset 0 2px 0 #ffffff4a,inset 0 0 0 1px ${edge},0 4px 0 ${dark ? "#0c0f13" : "#dadde5"},0 40px 72px -15px #06071473,0 10px 24px #08091524`,
      }}
    >
      <div
        style={{
          ...row,
          padding: "0 34px",
          height: 78,
          boxShadow: `0 1px ${edge}`,
          fontSize: 24,
          fontWeight: 600,
        }}
      >
        <div
          style={{
            background: "linear-gradient(145deg,#ffad63,#fa572a)",
            borderRadius: 10,
            padding: 7,
            display: "grid",
            color: "#fff",
            boxShadow: "0 2px 3px #0002,inset 0 1px #fff9",
          }}
        >
          <Icon name="sound" size={25} />
        </div>
        <span style={{ ...motionClip, flex: 1 }}>{fileName}</span>
        <div
          style={{
            ...row,
            gap: 12,
            fontSize: 15,
            fontWeight: 500,
            letterSpacing: 0,
            color: muted,
          }}
        >
          <span>48 kHz</span>
          <span style={{ color: edge }}>/</span>
          <span>24 bit</span>
          <span style={{ color: edge }}>/</span>
          <span>Stereo</span>
        </div>
        <div
          style={{
            ...row,
            gap: 9,
            fontSize: 19,
            background: edge,
            padding: "9px 16px",
            borderRadius: 11,
          }}
        >
          <Icon name="export" size={19} />
          Export
        </div>
      </div>
      <svg
        aria-hidden="true"
        width="960"
        height="326"
        style={{ display: "block" }}
      >
        {Array.from({ length: 9 }, (_, i) => i * 2).map((second) => (
          <g key={second} transform={`translate(${48 + 54 * second} 0)`}>
            <text
              textAnchor="middle"
              fill={muted}
              y="35"
              fontSize="16"
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              00:{String(second).padStart(2, "0")}
            </text>
            <path d="M0 44v9" stroke={muted} strokeWidth="1.5" />
            {second < 16 && (
              <path d="M27 47v5M54 47v5M81 47v5" stroke={muted} opacity=".6" />
            )}
          </g>
        ))}
        <defs>
          <linearGradient
            id={`${key}wave`}
            x1="0"
            x2="0"
            y1="0"
            y2="1"
            gradientUnits="userSpaceOnUse"
            gradientTransform="translate(0 74) scale(1 132)"
          >
            <stop stopColor={violet} />
            <stop offset=".45" stopColor={ice} />
            <stop offset=".5" stopColor={dark ? "#d1f6ff" : "#134cc4"} />
            <stop offset=".65" stopColor={ice} />
            <stop offset="1" stopColor={violet} />
          </linearGradient>
          <linearGradient id={`${key}pane`} x1="0" x2="1" y1=".5" y2=".5">
            <stop stopColor={dark ? "#101829" : "#dceaff"} />
            <stop offset="1" stopColor={dark ? "#161328" : "#ebe5ff"} />
          </linearGradient>
          <pattern
            id={`${key}tick`}
            width="13.5"
            height="19"
            patternUnits="userSpaceOnUse"
            x="48"
            y="64"
          >
            <path
              d="M.5 0V19M0 .5H13.5"
              stroke={muted}
              opacity=".16"
              strokeWidth=".8"
            />
          </pattern>
        </defs>
        <rect
          x="30"
          y="64"
          width="900"
          height="152"
          rx="10"
          stroke={edge}
          strokeWidth="2"
          fill={`url(#${key}pane)`}
        />
        <rect
          x="30"
          y="64"
          width="900"
          height="152"
          rx="10"
          fill={`url(#${key}tick)`}
        />
        <path d="M30 140H930" stroke={ice} strokeWidth="1" opacity=".34" />
        {bars.map(({ x, height: h }, i) => (
          <g key={x}>
            <rect
              x={x - 2.6}
              y={140 - h * 0.63}
              width="5.2"
              height={h * 1.26}
              rx="2"
              opacity=".17"
              fill={violet}
            />
            <rect
              x={x - 1.6}
              y={140 - h * 0.55}
              width="3.2"
              height={h * 1.1}
              rx="1.6"
              fill={`url(#${key}wave)`}
            />
            <rect
              x={x - 1}
              y={140 - h * 0.31}
              width="2"
              height={h * 0.6}
              rx="1"
              fill={dark ? "#e6fcff" : "#6ed3f0"}
              opacity={0.35 + 0.4 * Math.sin(i * 3) ** 2}
            />
          </g>
        ))}
        <g transform={`translate(${line} 0)`}>
          <path d="M0 64V222" stroke={scene.accent} strokeWidth="2" />
          <path d="M-7 46H7V58L0 65 -7 58Z" fill={scene.accent} />
          <path d="M-3 51H3" stroke="#291327" />
        </g>
        <g transform="translate(33,242)">
          <rect
            width="255"
            height="52"
            rx="10"
            fill={dark ? "#0f1015" : "#e6ebf4"}
            stroke={edge}
          />
          {[0, 1].map((n) => (
            <g key={n} transform={`translate(12 ${10 + n * 19})`}>
              <text
                x="0"
                y="11"
                fill={muted}
                fontSize="13"
                fontFamily="Menlo,monospace"
              >
                {n ? "R" : "L"}
              </text>
              {Array.from({ length: 34 }, (_, i) => (
                <rect
                  key={i * 8}
                  rx="1"
                  x={20 + i * 6.2}
                  width="4.3"
                  height="12"
                  fill={
                    i > 25 - n * 3 + Math.sin(9 * scan + n) * 2
                      ? edge
                      : i > 23
                        ? scene.accent
                        : ice
                  }
                />
              ))}
            </g>
          ))}
        </g>
      </svg>
      <div
        style={{
          ...row,
          height: 96,
          padding: "0 38px",
          boxShadow: `0 -1px ${edge}`,
          fontSize: 21,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <Icon name="back" />
        <div
          style={{
            ...row,
            justifyContent: "center",
            background: color,
            boxShadow: "0 4px 9px #0003,inset 0 -3px 4px #0002",
            color: surface,
            width: 50,
            height: 50,
            borderRadius: "50%",
          }}
        >
          <Icon name="play" />
        </div>
        <Icon name="next" />
        <div style={{ flex: 1, marginLeft: 14 }}>
          00:0{play.toFixed(2)}
          <span style={{ color: muted }}> / 00:16.00</span>
        </div>
        <Icon name="cut" />
        <div style={{ width: 1, height: 26, background: edge }} />
        <Icon name="volume" />
        <div
          style={{
            width: 102,
            height: 5,
            borderRadius: 6,
            background: `linear-gradient(to right,${color} 72%,${edge} 72%)`,
          }}
        />
      </div>
    </div>
  );
}

export function PinnedAnnotation(props: PinnedAnnotationProps) {
  const {
    children,
    target = silence,
    label = "Trim silence",
    fileName = "Field notes.wav",
    zoom = 2.25,
    tilt = 10,
    accent = "#ff9056",
  } = props;
  const scene = useProductMotion({
    ...props,
    accent,
    background:
      props.background ??
      (props.theme === "light"
        ? "linear-gradient(145deg,#e1e9fb,#f9faff 60%,#c9d7f0)"
        : "repeating-linear-gradient(123deg,#8a9fff05 0px, transparent 2px, transparent 7px),radial-gradient(ellipse at 75% 4%,#474064,transparent 58%),linear-gradient(125deg,#2c4360,#101321 67%)"),
  });
  const timeline = useTimeline(
    pinnedAnnotationTimeline,
    props,
    scene.length,
    props.timing,
  );
  const progress = (id: PinnedAnnotationId) =>
    motionEase(timeline.get(id).progress(scene.frame));
  const pull = progress("camera"),
    arrow = progress("arrow"),
    box = progress("box"),
    note = progress("label");
  const { x, y, width, height } = target;
  const cx = x + width / 2,
    cy = y + height / 2;
  // Flip toward available space. Anchor the arrow tip just outside the target.
  const sx = cx <= 480 ? 1 : -1,
    sy = cy <= 250 ? 1 : -1;
  const tip = cy + sy * (height / 2 + 12);
  const labelScale = 0.76 + 0.24 * pull;
  const endX = cx + sx * 70,
    endY = tip + sy * 54;
  // Frame the target and callout together, even for an off-centre crop.
  const focusX = cx + sx * 52,
    focusY = cy + sy * 32;
  const close = Math.min(
    Math.max(1, zoom),
    1180 / (width + 110),
    672 / (height + 116),
  );
  const scale = close + (1 - close) * pull;
  const panX = (480 - focusX) * (1 - pull) * scale,
    panY = (250 - focusY) * (1 - pull) * scale;
  const angle = tilt * pull;
  return (
    <ProductStage scene={scene} designWidth={1280}>
      <div
        style={{
          position: "relative",
          width: 960,
          height: 500,
          transform: `translate(${panX}px,${panY}px) perspective(1800px) scale(${scale}) rotateX(${angle * 0.65}deg) rotateY(${-angle}deg) rotateZ(${-angle * 0.32}deg)`,
        }}
      >
        <div style={{ position: "absolute", inset: 0, isolation: "isolate" }}>
          {children ?? <Editor scene={scene} fileName={fileName} />}
        </div>
        <svg
          aria-hidden="true"
          width="960"
          height="500"
          style={{ position: "absolute", inset: 0, overflow: "visible" }}
          fill="none"
          stroke={accent}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect
            x={x}
            y={y}
            width={width}
            height={height}
            rx={10}
            fill={accent}
            fillOpacity={0.04 + 0.08 * box}
            strokeOpacity={0.53 + 0.47 * box}
          />
          {children == null && target === silence && (
            <g opacity={box} stroke={accent} fill={accent}>
              {[x, x + width].map((edge) => (
                <g key={edge}>
                  <rect
                    x={edge - 5}
                    y={cy - 14}
                    width={10}
                    height={28}
                    rx={4}
                  />
                  <path
                    d={`M${edge} ${cy - 7}v14`}
                    stroke="#2e190e"
                    strokeWidth={1.6}
                  />
                </g>
              ))}
            </g>
          )}
          <g transform={`translate(${cx} ${tip}) scale(${sx} ${sy})`}>
            <path
              d="M64 54 Q3 54 0 0"
              pathLength="1"
              strokeDasharray="1"
              strokeDashoffset={1 - arrow}
              opacity={Math.min(1, arrow * 30)}
              strokeWidth="4"
            />
            <path
              d="M-12 17 0 0 16 13"
              opacity={motionEase((arrow - 0.8) * 5)}
              strokeWidth="4"
            />
          </g>
        </svg>
        <div
          style={{
            ...motionClip,
            position: "absolute",
            left: endX,
            top: endY,
            opacity: note,
            transformOrigin: sx === 1 ? "left center" : "right center",
            transform: `translate(${sx === 1 ? 0 : -100}%,-50%) scale(${labelScale * (0.9 + 0.1 * note)})`,
            background: scene.dark ? "#12151a" : "white",
            boxShadow: "0 6px 21px #0003,inset 0 1px 0 #fff2",
            border: `2px solid ${accent}`,
            padding: "10px 18px",
            borderRadius: 16,
            fontSize: Math.min(
              26,
              Math.max(19, 320 / Math.max(1, label.length)),
            ),
            fontWeight: 600,
            width: "max-content",
            maxWidth: 260,
            boxSizing: "border-box",
          }}
        >
          {children == null && target === silence && (
            <span
              style={{
                display: "inline-block",
                verticalAlign: "middle",
                marginRight: 10,
                color: accent,
              }}
            >
              <Icon name="cut" size={22} />
            </span>
          )}
          {label}
        </div>
      </div>
    </ProductStage>
  );
}
