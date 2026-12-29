"use client";

import type { CSSProperties, ReactNode } from "react";
import { useSceneConfig, useSceneFrame } from "@/lib/rolldot/frame-rate";
import { useGlide } from "@/lib/rolldot/glide";
import { useSceneFont } from "@/lib/rolldot/scene-font";

export interface FoldSceneProps {
  /** Dark or light version of the scene. Text and surfaces follow it. */
  theme?: "light" | "dark";
  /** Text color. Without it, the theme picks one. */
  ink?: string;
  /** Background of the frame, any CSS color or gradient. Replaces the soft light of the scene. */
  background?: string;
  /** Main color, for highlights and active parts. */
  accent?: string;
  /** Size of the scene in the frame. 0.8 leaves more room around it, 1.2 comes closer. */
  scale?: number;
  /** Typeface of all text. Instrument Sans loads by itself, load any other one yourself. */
  fontFamily?: string;
  /** Frames at 30 fps before the motion starts. */
  delay?: number;
  /** 2 is twice as fast. Shorten the sequence to match. */
  speed?: number;
}

export const foldPeople = [
  "Lina Park",
  "Alex Cruz",
  "Sam Ellis",
  "Lea Wu",
  "Eli Novak",
  "Joe Hart",
];
/**
 * One line of text that ends in an ellipsis when it runs out of room. Tight
 * letter spacing also counts behind the last letter, so its ink reaches past
 * the box: the clip leaves it that much. A browser that knows no `clip` keeps
 * `hidden`.
 */
export const foldClip: CSSProperties = {
  minWidth: 0,
  minHeight: 0,
  overflow: "hidden",
  overflowX: "clip",
  overflowY: "clip",
  overflowClipMargin: ".1em",
  whiteSpace: "nowrap",
  textOverflow: "ellipsis",
};
export const foldEase = (p: number) => p * p * p * (10 - 15 * p + 6 * p * p);
export const foldPop = (p: number) => 1 - (1 - p) ** 4 * Math.cos(6.8 * p);

export function useFoldScene({
  theme = "dark",
  speed = 1,
  delay = 0,
  ink,
  accent = "#FF5834",
  scale = 1,
  fontFamily = "Instrument Sans",
  background,
}: FoldSceneProps) {
  useSceneFont(fontFamily);
  const { width, height, durationInFrames } = useSceneConfig();
  const frame = Math.max(0, useSceneFrame() - delay) * speed;
  const glide = useGlide();
  const dark = theme === "dark";
  const unit = Math.min(width / 1080, height / 720) * scale;
  const color = ink ?? (dark ? "#fafbfc" : "#101419");
  const panel: CSSProperties = {
    background: dark
      ? "linear-gradient(130deg,#303136,#191a1e 76%)"
      : "linear-gradient(130deg,#fff,#f8f9fc)",
    boxShadow: dark
      ? "inset 0 1px 0 #ffffff28, 0 22px 40px -10px #0009,0 4px 12px #0003"
      : "inset 0 1px 0 #fff,0 15px 34px -8px #11192f26,0 3px 6px #11192f09",
    border: dark ? "1px solid #ffffff17" : "1px solid #0e22350c",
    borderRadius: 22,
    boxSizing: "border-box",
  };
  return {
    width,
    height,
    frame,
    length: Math.max(1, (durationInFrames - delay) * speed),
    dark,
    unit,
    glide,
    color,
    background,
    accent,
    panel,
    font: `"${fontFamily}", Arial, sans-serif`,
    muted: dark ? "#b0b3bc" : "#58646e",
    line: dark ? "#ffffff1c" : "#18263416",
  };
}

export function FoldStage({
  scene,
  children,
  warm = false,
}: {
  scene: ReturnType<typeof useFoldScene>;
  children: ReactNode;
  warm?: boolean;
}) {
  const { background, unit, color, font, dark, accent } = scene;
  const base = warm ? accent : dark ? "#181a1f" : "#e7edf1";
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        display: "grid",
        placeItems: "center",
        background: background ?? base,
        color,
        fontFamily: font,
        lineHeight: 1.15,
      }}
    >
      {background === undefined && (
        <>
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `radial-gradient(ellipse at 48% 42%, ${dark && !warm ? "#ffffff12" : "#ffffff55"},transparent 72%),linear-gradient(135deg,#fff1,transparent 58%,#0001)`,
            }}
          />
          {[-1, 1].map((side) => (
            <div
              key={side}
              style={{
                position: "absolute",
                width: "100%",
                height: "200%",
                transform: `skewX(-31deg) translateX(${side * 94}%) scaleX(${side})`,
              }}
            >
              {Array.from({ length: 7 }, (_, i) => (
                <div
                  key={i}
                  style={{
                    position: "absolute",
                    inset: `0 0 0 ${i * 2}%`,
                    background: `linear-gradient(90deg,${warm ? "#ffffff38" : dark ? "#ffffff0d" : "#ffffffa8"},transparent 4%)`,
                    boxShadow: "-3px 0 10px #08182b21",
                  }}
                />
              ))}
            </div>
          ))}
        </>
      )}
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: 0,
          height: 0,
          transform: `scale(${unit})`,
        }}
      >
        <div
          style={{
            position: "absolute",
            transform: "translate(-50%, -50%)",
            width: "max-content",
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

const foldColors = [
  ["#1659cf", "#7fc6ff"],
  ["#6e35cd", "#e1a3ff"],
  ["#114f47", "#8ff1b6"],
  ["#9a2c39", "#ffb5a3"],
  ["#4c387f", "#e1aeef"],
  ["#194668", "#84efd6"],
];
export function FoldAvatar({
  name,
  index,
  size = 58,
}: {
  name: string;
  index: number;
  size?: number;
}) {
  const [a, b] = foldColors[index % foldColors.length];
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => Array.from(s)[0])
    .join("")
    .toUpperCase();
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        display: "grid",
        placeItems: "center",
        fontSize: size * 0.36,
        letterSpacing: "-.045em",
        fontWeight: 600,
        flexShrink: 0,
        color: "#fff",
        background: `radial-gradient(ellipse at 65% 0%, ${b}, ${a} 76%)`,
        boxShadow: "inset 0 1px 2px #fff8,0 3px 7px #0002",
      }}
    >
      {initials || "?"}
    </div>
  );
}

export function FoldCheck() {
  return (
    <svg
      width="73%"
      height="73%"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 10l4 4 8-9" />
    </svg>
  );
}
