"use client";

import { type CSSProperties, useId } from "react";
import {
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type CodeMirrorCardId, codeMirrorCardTimeline } from "./timeline";

export interface CodeMirrorCardProps extends ProductMotionProps {
  /** Draws only the cards, without backdrop, tilt or fit to the frame, so they can sit inside your own layout. */
  inline?: boolean;
  /** Song title on the player and in the code. The cover art shows its first 18 characters. */
  track?: string;
  /** Artist name on the player and in the code. */
  artist?: string;
  /** Color before the change to `accent`. Only #rgb or #rrggbb, anything else falls back to the sample color. */
  fromAccent?: string;
  /** Length of the color change in frames at 30 fps, at least 1. */
  duration?: number;
  /** Moves, trims or stretches single parts: "select", "color", "release". */
  timing?: Timing<CodeMirrorCardId>;
}

function hex(value: string | undefined, fallback: string) {
  if (!value) return fallback;
  if (/^#[a-f\d]{3}$/i.test(value)) return value.replace(/[a-f\d]/gi, "$&$&");
  return /^#[a-f\d]{6}$/i.test(value) ? value : fallback;
}

// Quantize once so the visible hex literal always describes the exact artwork fill.
function tint(start: string, end: string, progress: number) {
  const values = [1, 3, 5].map((i) => {
    const from = Number.parseInt(start.slice(i, i + 2), 16);
    const to = Number.parseInt(end.slice(i, i + 2), 16);
    return Math.round(from + (to - from) * progress);
  });
  const [r, g, b] = values;
  return {
    color: `#${values
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()}`,
    contrast: r * 0.299 + g * 0.587 + b * 0.114 > 140 ? "#101116" : "#ffffff",
  };
}

function Cover({
  color,
  contrast,
  phase,
  flight,
  track,
}: {
  color: string;
  contrast: string;
  phase: number;
  flight: number;
  track: string;
}) {
  const key = useId();
  const face = `url(#${key}sky)`;
  const shade = `url(#${key}shade)`;
  const grooves =
    "repeating-radial-gradient(circle at center,transparent 0 1.25px,#ffffff28 1.5px 1.9px,#0009 2px 2.45px)";
  const ridge = (n: number) =>
    Array.from({ length: 92 }, (_, i) => {
      const x = i * 3 - 20 * flight;
      const wave =
        16 * Math.sin(0.033 * i * 3 + n * 5) +
        6 * Math.sin(0.13 * i + 0.5) +
        Math.sin(i * 12) * 2 +
        Math.cos(i * 1.1) * 1.3;
      return `L${x.toFixed(2)} ${(115 + wave + n * 19).toFixed(2)}`;
    }).join("");
  return (
    <div
      style={{
        position: "relative",
        width: 344,
        height: 246,
        borderRadius: 17,
        overflow: "hidden",
        background: `radial-gradient(ellipse at 34% 50%,${color},#13141b 78%)`,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(125deg,#06040d90,#12122433 50%,#080b1100)",
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 220,
          height: 220,
          top: 13,
          right: 14 + 18 * (1 - phase),
          borderRadius: "50%",
          background: `${grooves},conic-gradient(from ${8 + 13 * flight}deg,#06060a,#0e0e14 6%,#474751 14%,#16161c 19%,#08080b 21%,#15151d 31%,#353441 34%,#181920 38%,#050506 44%,#060609 50%,#424451 63%,#191920 68%,#000 73%,#08080b 80%,#505161 88%,#181920 92%,#06060a)`,
          boxShadow: "inset 0 0 0 2px #111,0 0 0 1px #fff3,0 6px 12px #000b",
          display: "grid",
          placeItems: "center",
        }}
      >
        <div
          style={{
            width: 78,
            height: 78,
            borderRadius: "50%",
            boxShadow:
              "0 0 0 5px #08080b,0 0 0 6px #ffffff38,inset 0 0 0 3px #0001",
            background: color,
            display: "grid",
            placeItems: "center",
            transform: `rotate(${-35 + flight * 180}deg)`,
          }}
        >
          <div
            style={{
              position: "absolute",
              width: 57,
              height: 57,
              borderRadius: "50%",
              border: `1px solid ${contrast}`,
              opacity: 0.8,
              display: "grid",
              placeItems: "center",
            }}
          >
            <div
              style={{
                width: 9,
                height: 9,
                background: "#0b0b10",
                borderRadius: "50%",
              }}
            />
          </div>
          <div
            style={{
              position: "absolute",
              top: 13,
              color: contrast,
              fontWeight: 700,
              fontSize: 10,
            }}
          >
            33⅓
          </div>
        </div>
      </div>
      <svg
        aria-hidden="true"
        width="212"
        height="212"
        viewBox="0 0 212 212"
        style={{
          position: "absolute",
          left: 16,
          top: 17,
          transform: `rotate(${-5 + 4 * phase}deg)`,
          background: color,
          borderRadius: 3,
          boxShadow: "2px 4px 11px #0009, 0 12px 19px #0004, 1px 0 1px #fff8",
        }}
      >
        <defs>
          <linearGradient id={`${key}sky`} x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#0d1220" />
            <stop offset=".48" stopColor="#101221" stopOpacity=".02" />
            <stop offset=".68" stopColor="#fff" stopOpacity=".6" />
          </linearGradient>
          <radialGradient id={`${key}shade`} cx=".75" cy=".29" r=".65">
            <stop stopColor="#ffffff" />
            <stop offset=".28" stopColor="#ffffff" stopOpacity=".7" />
            <stop offset=".78" stopColor={color} />
            <stop offset="1" stopColor="#0f182b" />
          </radialGradient>
        </defs>
        <rect width="212" height="212" fill={face} />
        {Array.from({ length: 55 }, (_, i) => (
          <circle
            key={i * 17}
            cx={(i * 137) % 209}
            cy={(i * i * 31) % 97}
            r={i % 8 ? 0.45 : 1}
            fill="#fff"
            opacity={0.45 + (i % 5) * 0.11}
          />
        ))}
        <g transform={`translate(106 ${91 - flight * 12}) rotate(-21)`}>
          <circle r="49" fill={color} />
          <circle r="49" fill={shade} />
          <ellipse
            rx="87"
            ry="12"
            stroke="white"
            opacity=".85"
            strokeWidth="1.25"
            fill="none"
            strokeDasharray="230 98 220"
          />
          <ellipse
            rx="79"
            ry="9"
            stroke="white"
            opacity=".7"
            fill="none"
            strokeWidth=".5"
          />
        </g>
        {[0, 1, 2, 3].map((n) => (
          <path
            key={n}
            d={`M-20 240 ${ridge(n)}V240Z`}
            fill="#0c101c"
            opacity={0.36 + n * 0.21}
          />
        ))}
        <text
          x="15"
          y="188"
          fill="#ffffff"
          style={{
            fontWeight: 550,
            fontSize: Math.min(26, 276 / Math.max(1, track.length)),
            letterSpacing: "-.055em",
          }}
        >
          {Array.from(track).slice(0, 18).join("")}
        </text>
        <path d="M16 16h10m-5-5v10" stroke="white" strokeWidth="1.3" />
        <rect
          width="212"
          height="212"
          fill="none"
          stroke="#fff5"
          strokeWidth="1.2"
        />
      </svg>
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `linear-gradient(${112 + flight * 6}deg,transparent 29%,#fff2 35%,transparent 40%)`,
          border: "1px solid #fff2",
          borderRadius: 17,
        }}
      />
    </div>
  );
}

export function CodeMirrorCard(props: CodeMirrorCardProps) {
  const {
    inline = false,
    track = "Solar Drift",
    artist = "Aster Club",
  } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    background: props.background ?? (dark ? "#101113" : "#f0f1f3"),
    ink: props.ink ?? (dark ? "#fafafa" : "#18191c"),
  });
  const timeline = useTimeline(
    codeMirrorCardTimeline,
    props,
    scene.length,
    props.timing,
  );
  const progress = (id: CodeMirrorCardId) =>
    motionEase(timeline.get(id).progress(scene.frame));
  const focus = progress("select") * (1 - progress("release"));
  const mix = progress("color");
  const pulse = Math.sin(Math.PI * mix);
  const { color, contrast } = tint(
    hex(props.fromAccent, "#69e4b7"),
    hex(props.accent, "#a898ff"),
    mix,
  );
  const muted = dark ? "#a1a1aa" : "#676974";
  const flight = motionEase(
    scene.frame / Math.max(1, timeline.get("release").end),
  );
  const ground =
    props.background || inline
      ? scene.background
      : `radial-gradient(ellipse at ${14 + 23 * mix}% 85%,color-mix(in srgb,${color} ${dark ? 24 : 32}%,transparent),transparent 65%),linear-gradient(150deg,${dark ? "#1a1d2a,#090a0f 45%,#20212a" : "#f2f4ff,#dae1e8 50%,#cbd2e4"})`;
  const panel: CSSProperties = {
    ...scene.panel,
    background: dark
      ? "linear-gradient(146deg,#292a35,#15151c 67%,#1d1c24)"
      : "linear-gradient(146deg,#fff,#f8faff)",
    borderRadius: 26,
    boxShadow: inline
      ? "none"
      : dark
        ? "0 30px 60px -8px #0007,0 4px 8px #0003,inset 0 1px #ffffff26"
        : "0 16px 38px #11142810, 0 3px 6px #11142808",
  };
  const row: CSSProperties = { display: "flex", alignItems: "center" };
  const literal = dark ? "#e1c19b" : "#96541d";
  const property = dark ? "#9ac9ff" : "#2864a4";
  const line = (name: string, value: string) => (
    <div
      style={{ ...row, paddingLeft: "2ch", position: "relative", height: 48 }}
    >
      {name === "accent" && (
        <div
          style={{
            position: "absolute",
            inset: "2px 0 2px -10px",
            background: color,
            opacity: focus * (dark ? 0.13 : 0.22),
            borderRadius: 8,
            clipPath: `inset(0 ${100 * (1 - focus)}% 0 0)`,
          }}
        />
      )}
      <span style={{ color: property }}>{name}</span>=
      <span style={{ color: literal }}>{'"'}</span>
      <span style={{ ...motionClip, color: literal }}>
        {value.replaceAll("&", "&amp;").replaceAll('"', "&quot;")}
      </span>
      <span style={{ color: literal }}>{'"'}</span>
      {name === "accent" && (
        <>
          <span
            style={{
              height: 27,
              width: 2,
              marginLeft: 2,
              background: scene.color,
              opacity: focus,
            }}
          />
          <span
            style={{
              width: 21,
              height: 21,
              borderRadius: 5,
              background: color,
              marginLeft: 14,
              boxShadow: "inset 0 0 0 1px #8883",
            }}
          />
        </>
      )}
    </div>
  );
  return (
    <ProductStage
      scene={{ ...scene, background: ground }}
      inline={inline}
      designWidth={1160}
      designHeight={652}
    >
      <div
        style={{
          ...row,
          width: 968,
          height: 384,
          transform: inline
            ? undefined
            : `perspective(2200px) scale(${1 + 0.083 * focus}) rotateY(${(1 - flight) * -8 + 4 * mix}deg) rotateX(${(1 - flight) * 4}deg)`,
        }}
      >
        <div style={{ ...panel, width: 370, height: 384, padding: 12 }}>
          <Cover
            color={color}
            contrast={contrast}
            phase={mix}
            flight={flight}
            track={track}
          />
          <div style={{ ...row, margin: "18px 12px 0", gap: 14 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ ...motionClip, fontSize: 30, fontWeight: 650 }}>
                {track}
              </div>
              <div
                style={{
                  ...motionClip,
                  fontSize: 20,
                  color: muted,
                  marginTop: 4,
                }}
              >
                {artist}
              </div>
            </div>
            <svg aria-hidden="true" width="52" height="52" viewBox="0 0 52 52">
              <circle cx="26" cy="26" r="26" fill={color} />
              <path
                d="M21 17.8Q21 15.5 23 16.8L36 24.7Q38 26 36 27.3L23 35.2Q21 36.5 21 34.2Z"
                fill={contrast}
              />
            </svg>
          </div>
          <div
            style={{
              margin: "19px 12px 0",
              height: 5,
              borderRadius: 5,
              background: scene.edge,
              position: "relative",
            }}
          >
            <div
              style={{
                position: "relative",
                height: "100%",
                width: "37%",
                borderRadius: 5,
                background: color,
              }}
            >
              <div
                style={{
                  position: "absolute",
                  right: -4,
                  top: -3,
                  width: 11,
                  height: 11,
                  borderRadius: 9,
                  background: color,
                  boxShadow: "0 1px 3px #0003",
                }}
              />
            </div>
          </div>
        </div>
        <svg
          aria-hidden="true"
          width="122"
          height="80"
          viewBox="0 0 122 80"
          style={{ marginTop: 60 }}
        >
          <path d="M0 40H122" stroke={muted} strokeWidth="2" opacity=".45" />
          <path
            d="M122 40H0"
            stroke={color}
            strokeWidth="3"
            pathLength="1"
            strokeDasharray="1"
            strokeDashoffset={1 - mix}
            opacity={focus}
          />
          <g transform={`translate(61 40) scale(${1 + 0.1 * pulse})`}>
            <circle
              r="26"
              fill={dark ? "#25262b" : "#fff"}
              stroke={scene.edge}
            />
            <circle r="26" fill={color} opacity={focus} />
            <path
              d="M-3 -5H-7a5 5 0 0 0 0 10h4M3 -5h4a5 5 0 0 1 0 10H3M-5 0H5"
              fill="none"
              stroke={focus > 0.5 ? contrast : scene.color}
              strokeWidth="2.5"
              strokeLinecap="round"
              transform="rotate(-40)"
            />
          </g>
        </svg>
        <div style={{ ...panel, width: 476, height: 338 }}>
          <div
            style={{
              ...row,
              height: 59,
              borderBottom: `1px solid ${scene.edge}`,
              padding: "0 26px",
              gap: 12,
              fontSize: 21,
              fontWeight: 600,
            }}
          >
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24">
              <path
                d="M6 7 1 12l5 5m12-10 5 5-5 5M14 3l-4 18"
                fill="none"
                stroke={muted}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Player.tsx
            <svg width="20" height="20" stroke={muted} strokeWidth="1.6">
              <path d="M5 5l10 10M5 15 15 5" />
            </svg>
            <div
              style={{
                marginLeft: "auto",
                display: "flex",
                alignItems: "center",
                gap: 10,
                fontSize: 15,
                color: muted,
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 5,
                  background: color,
                  boxShadow: `0 0 8px ${color}`,
                }}
              />
              Live preview
            </div>
          </div>
          <div
            style={{
              ...row,
              padding: "18px 24px",
              fontFamily: "ui-monospace, Menlo, monospace",
              fontSize: 24,
              lineHeight: "48px",
              letterSpacing: "-.025em",
              color: muted,
              gap: 20,
            }}
          >
            <div
              style={{
                fontSize: 18,
                opacity: 0.8,
                textAlign: "right",
                minWidth: 18,
              }}
            >
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i}>{i}</div>
              ))}
            </div>
            <div style={{ flex: 1, minWidth: 0, position: "relative" }}>
              <span
                style={{
                  position: "absolute",
                  left: 2,
                  top: 48,
                  height: 144,
                  borderLeft: `1px solid ${scene.edge}`,
                }}
              />
              &lt;
              <span style={{ color: dark ? "#cca8fc" : "#7848af" }}>
                Player
              </span>
              {line("title", track)}
              {line("accent", color)}
              {line("artist", artist)}
              /&gt;
            </div>
          </div>
        </div>
      </div>
    </ProductStage>
  );
}
