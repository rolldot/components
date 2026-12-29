"use client";
import type { CSSProperties, ReactNode } from "react";
import { useSceneConfig, useSceneFrame } from "@/lib/rolldot/frame-rate";
import { useGlide } from "@/lib/rolldot/glide";
import { useSceneFont } from "@/lib/rolldot/scene-font";

export interface ProductMotionProps {
  /** Dark or light version of the scene. Text and surfaces follow it. */
  theme?: "dark" | "light";
  /** Typeface of all text. Instrument Sans loads by itself, load any other one yourself. */
  fontFamily?: string;
  /** Background of the frame, any CSS color or gradient. Replaces the colored glow. */
  background?: string;
  /** Text color. Without it, the theme picks one. */
  ink?: string;
  /** Main color, for highlights and active parts. */
  accent?: string;
  /** Size of the scene in the frame. 0.8 leaves more room around it, 1.2 comes closer. */
  scale?: number;
  /** Frames at 30 fps before the motion starts. */
  delay?: number;
  /** 2 is twice as fast. Shorten the sequence to match. */
  speed?: number;
}

export const motionClamp = (p: number) => Math.max(0, Math.min(p, 1));
export const motionEase = (p: number) => {
  const t = motionClamp(p);
  return t * t * t * (10 + t * (-15 + 6 * t));
};
export const motionSpring = (p: number) =>
  1 - (1 - motionClamp(p)) ** 4 * Math.cos(6.6 * motionClamp(p));
/**
 * One line of text that ends in an ellipsis when it runs out of room. Tight
 * letter spacing also counts behind the last letter, so its ink reaches past
 * the box: the clip leaves it that much. A browser that knows no `clip` keeps
 * `hidden`.
 */
export const motionClip: CSSProperties = {
  whiteSpace: "nowrap",
  minWidth: 0,
  minHeight: 0,
  overflow: "hidden",
  overflowX: "clip",
  overflowY: "clip",
  overflowClipMargin: ".1em",
  textOverflow: "ellipsis",
};

export function useProductMotion({
  theme = "dark",
  fontFamily = "Instrument Sans",
  background,
  ink,
  accent = "#91a5ff",
  scale = 1,
  delay = 0,
  speed = 1,
}: ProductMotionProps) {
  useSceneFont(fontFamily);
  const { width, height, durationInFrames } = useSceneConfig();
  const frame = (useSceneFrame() - delay) * speed;
  const glide = useGlide();
  const dark = theme === "dark";
  const color = ink ?? (dark ? "#f8f9ff" : "#191c2b");
  const muted = dark ? "#a0a5ba" : "#64697a";
  const edge = dark ? "#ffffff1c" : "#18223c1c";
  const type: CSSProperties = {
    fontFamily: `"${fontFamily}",Arial,sans-serif`,
    color,
    fontWeight: 500,
    letterSpacing: "-.035em",
    lineHeight: 1.15,
  };
  const panel: CSSProperties = {
    boxSizing: "border-box",
    background: dark
      ? "linear-gradient(155deg,#262937,#141620 85%)"
      : "linear-gradient(155deg,#fff,#f8f9ff)",
    boxShadow: dark
      ? "0 24px 54px -14px #05061bb0, 0 4px 10px #02041552,inset 0 1px 0 #ffffff17"
      : "0 20px 50px -14px #1c24512b, 0 3px 7px #16224b0a,inset 0 1px 0 white",
    border: `1px solid ${edge}`,
    borderRadius: 18,
  };
  return {
    dark,
    color,
    muted,
    edge,
    accent,
    background,
    type,
    panel,
    width,
    height,
    glide,
    scale,
    frame,
    length: Math.max(1, (durationInFrames - delay) * speed),
  };
}

export function ProductStage({
  scene,
  children,
  inline = false,
  zoom = 1,
  designWidth = 1200,
  designHeight = 720,
}: {
  scene: ReturnType<typeof useProductMotion>;
  children: ReactNode;
  inline?: boolean;
  zoom?: number;
  designWidth?: number;
  designHeight?: number;
}) {
  const { width, height, scale, dark, type, background, accent } = scene;
  if (inline)
    return (
      <div
        style={{
          ...type,
          position: "relative",
          display: "inline-flex",
          verticalAlign: "middle",
          transformOrigin: "top left",
          transform: `scale(${scale})`,
        }}
      >
        {children}
      </div>
    );
  const unit =
    Math.min(width / designWidth, height / designHeight) * scale * zoom;
  return (
    <div
      style={{
        ...type,
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        background: background ?? (dark ? "#0c0e1c" : "#e7ebf7"),
      }}
    >
      {background === undefined && (
        <>
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `radial-gradient(ellipse at 68% 115%, ${accent},transparent 63%),radial-gradient(ellipse at 0% 5%, ${accent},transparent 58%)`,
              opacity: dark ? 0.52 : 0.4,
            }}
          />
          <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
            {Array.from({ length: 10 }, (_, i) => (
              <div
                key={i}
                style={{
                  position: "absolute",
                  width: width * 1.6,
                  height: height * 2.7,
                  borderRadius: "50%",
                  top: -height * (1.88 - i * 0.043),
                  left: -width * (0.79 - i * 0.024),
                  transform: "rotate(-28deg)",
                  border: `1px solid ${dark ? "#dce4ff15" : "#ffffff70"}`,
                  boxShadow: dark
                    ? "inset -12px -8px 26px #ccd7ff09, 6px 6px 36px #06061626"
                    : "inset -14px -10px 24px #ffffff42, 4px 8px 30px #5861a814",
                }}
              />
            ))}
          </div>
        </>
      )}
      <div
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          width: "max-content",
          transform: `translate(-50%,-50%) scale(${unit})`,
        }}
      >
        {children}
      </div>
    </div>
  );
}

export interface PointerWaypoint {
  frame: number;
  x: number;
  y: number;
  click?: boolean;
  bend?: number;
}

/** Sample a time-ordered path once in local coordinates for hit testing and drawing. */
export function samplePointer(
  points: readonly PointerWaypoint[],
  frame: number,
) {
  if (!points.length) return { x: 0, y: 0, age: Infinity };
  let x = points[0].x,
    y = points[0].y,
    age = Infinity;
  for (let i = 0; i < points.length; i++) {
    const current = points[i],
      prev = points[i - 1];
    if (current.click && frame >= current.frame - 4)
      age = frame - current.frame;
    if (!prev || frame < prev.frame) continue;
    const t = motionEase(
      (frame - prev.frame) / Math.max(0.0001, current.frame - prev.frame),
    );
    const dx = current.x - prev.x,
      dy = current.y - prev.y;
    const curve = 4 * t * (1 - t) * (current.bend ?? 0.12);
    x = prev.x + dx * t - dy * curve;
    y = prev.y + dy * t + dx * curve;
  }
  return { x, y, age };
}

export function ProductPointer({
  x,
  y,
  age,
  size = 44,
  color = "#fff",
  accent = "#91a5ff",
  label,
  ring = true,
  opacity = 1,
}: {
  x: number | string;
  y: number | string;
  age: number;
  size?: number;
  color?: string;
  accent?: string;
  label?: string;
  ring?: boolean;
  opacity?: number;
}) {
  const wave = motionClamp(age / 16);
  const down = motionEase((age + 4) / 4) * (1 - motionSpring(age / 10));
  return (
    <div
      style={{
        position: "absolute",
        pointerEvents: "none",
        left: x,
        top: y,
        width: 0,
        height: 0,
        zIndex: 30,
        opacity,
      }}
    >
      {ring && wave > 0 && wave < 1 && (
        <div
          style={{
            position: "absolute",
            width: size * 2.15,
            height: size * 2.15,
            boxSizing: "border-box",
            borderRadius: "50%",
            border: `${size * 0.052}px solid ${accent}`,
            background: `radial-gradient(transparent 46%, ${accent})`,
            opacity: (1 - wave) ** 1.6,
            transform: `translate(-50%,-50%) scale(${0.08 + 0.92 * (1 - (1 - wave) ** 3)})`,
          }}
        />
      )}
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        style={{
          position: "absolute",
          left: -size / 8,
          top: -size / 8,
          overflow: "visible",
          filter: "drop-shadow(0px 3px 3px #0005)",
          transformOrigin: "12.5% 12.5%",
          transform: `scale(${1 - 0.21 * down})`,
        }}
      >
        <path
          d="M6 6 41 28 25 30 17 44Z"
          fill={color}
          stroke={color.toLowerCase() === "#111322" ? "white" : "#10121b"}
          strokeWidth="2.3"
          strokeLinejoin="round"
        />
      </svg>
      {label && (
        <div
          style={{
            ...motionClip,
            position: "absolute",
            top: size * 0.81,
            left: size * 0.65,
            fontSize: size * 0.44,
            padding: ".36em .74em",
            borderRadius: ".7em",
            borderTopLeftRadius: ".18em",
            maxWidth: size * 6,
            background: accent,
            color: "#fff",
            textShadow: "0 1px 2px #0004",
            boxShadow: "0 5px 16px #0002",
            fontWeight: 600,
          }}
        >
          {label}
        </div>
      )}
    </div>
  );
}
