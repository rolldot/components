"use client";
import type { ReactNode } from "react";
import {
  type FoldSceneProps,
  foldClip,
  foldEase,
  useFoldScene,
} from "@/lib/rolldot/fold-scene";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type FoldWipeId, foldWipeTimeline } from "./timeline";

export interface FoldWipeProps extends FoldSceneProps {
  /** Your scene before the wipe. Leave it out for a sample text card. */
  from?: ReactNode;
  /** Your scene after the folded sheets have covered the cut. Leave it out for a sample text card. */
  to?: ReactNode;
  /** Headline of the sample card before the cut. Ignored when `from` is set. */
  fromText?: string;
  /** Headline of the sample card after the cut. Ignored when `to` is set. */
  toText?: string;
  /** Light or dark sample card before the cut. The one after it takes `accent`. Your own `from` and `to` stay as they are. */
  theme?: "light" | "dark";
  /** Frame at 30 fps at the middle of the wipe, where the scene changes. */
  at?: number;
  /** Length of the wipe in frames at 30 fps, at least 2. */
  duration?: number;
  /** Way the sheets sweep across the picture. */
  direction?: "left" | "right";
  /** Moves, trims or stretches single parts: "wipe". */
  timing?: Timing<FoldWipeId>;
}

export function FoldWipe(props: FoldWipeProps) {
  const scene = useFoldScene({ ...props, theme: props.theme ?? "light" });
  const { frame, length, glide } = scene;
  const tl = useTimeline(foldWipeTimeline, props, length, props.timing);
  const {
    direction = "right",
    from,
    to,
    fromText = "Three reports.",
    toText = "One bug.",
  } = props;
  const { width, height, font, accent, unit, dark, color } = scene;
  const p = tl.get("wipe").progress(frame);
  const after = p >= 0.5;
  const content = after ? to : from;
  // Extend beyond both corners at any aspect ratio. Hold all four sheets
  // over the cut so both sides can contain an arbitrary React tree.
  const travel = width + height * 0.8;
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
      {content !== undefined ? (
        content
      ) : (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            fontFamily: font,
            // Stated here, or the base styles of a project with Tailwind would change it.
            lineHeight: "normal",
            background:
              props.background ??
              (after ? accent : dark ? "#181a1f" : "#edf1f4"),
            color: props.ink ?? (after ? "white" : color),
          }}
        >
          <div
            style={{
              ...foldClip,
              fontSize:
                unit *
                Math.min(
                  128,
                  1970 / Math.max(1, (after ? toText : fromText).length),
                ),
              letterSpacing: "-.052em",
              wordSpacing: ".045em",
              fontWeight: 600,
              maxWidth: "94%",
            }}
          >
            {after ? toText : fromText}
          </div>
        </div>
      )}
      {p > 0 && p < 1 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            transform: direction === "left" ? "scaleX(-1)" : undefined,
          }}
        >
          {[0, 1, 2, 3].map((i) => {
            const start = i * 0.06;
            const end = 0.82 + start;
            const x =
              p < 0.5
                ? foldEase(Math.max(0, (p - start) / (0.5 - start))) - 1
                : foldEase(Math.min(1, (p - 0.5) / (end - 0.5)));
            return (
              <div
                key={i}
                style={{
                  position: "absolute",
                  height: height * 1.2,
                  width: travel,
                  top: -height * 0.1,
                  left: (width - travel) / 2,
                  background: `linear-gradient(90deg, #ffffff72,transparent 11%,#0001 68%,#ffffff72),${accent}`,
                  boxShadow: "0 0 46px #3a0d0055",
                  transform: `translateX(${x * travel}px) skewX(-31deg)${glide(true)}`,
                }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
