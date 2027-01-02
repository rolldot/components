"use client";

import {
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { PLATE, Plate } from "./plate";
import {
  defaultResponse,
  responseLines,
  type StreamingResponseId,
  streamingResponseTimeline,
} from "./timeline";

export interface StreamingResponseProps extends ProductMotionProps {
  /** Draws only the panel with smaller text, without the stage background, to place it in your own layout. */
  inline?: boolean;
  /** Text written word by word, one numbered row per line. Words inside `**` pairs are bold. */
  text?: string;
  /** Heading at the top of the panel. */
  title?: string;
  /** Time to write all words, in frames at 30 fps. */
  duration?: number;
  /** Width of the text column in pixels, before scaling, so a smaller one films larger letters. The filmed plate stays at 520 or more. */
  width?: number;
  /** Moves, trims or stretches single parts: "word:0", "word:1" and so on, counted across all lines. */
  timing?: Timing<StreamingResponseId>;
}

export function StreamingResponse(props: StreamingResponseProps) {
  const {
    inline = false,
    width = 840,
    accent = "#ff5834",
    title = "Email drafts",
    text = defaultResponse,
  } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    ink: props.ink ?? (dark ? "#faf8f3" : "#1a1918"),
    background: props.background ?? (inline ? undefined : PLATE[dark ? 0 : 1]),
  });
  const { frame, length, color } = scene;
  const { elements } = useTimeline(
    streamingResponseTimeline,
    props,
    length,
    props.timing,
  );
  const lines = responseLines(text);
  // Alone in its frame the answer is burned into a sheet of metal. Inline or on a transparent background it is part of
  // another picture: the bare panel, flat and still.
  if (!inline && props.background !== "transparent")
    return (
      <Plate
        scene={scene}
        text={text}
        rows={lines}
        words={elements}
        title={title}
        width={width}
        sheet={props.background !== undefined}
      />
    );
  const muted = dark ? "#b5b2ab" : "#615e59";
  const edge = dark ? "#faf8f31c" : "#1a19181f";
  const compact = width < 540;
  const finished = elements.every((word) => frame >= word.end);
  const cursor = elements.reduce(
    (last, word, index) => (word.progress(frame) >= 0.35 ? index : last),
    -1,
  );
  const pulse = 0.75 + 0.25 * Math.cos(frame * 0.32);
  return (
    <ProductStage
      scene={scene}
      inline={inline}
      designWidth={Math.max(1080, width + 200)}
      designHeight={Math.max(600, 180 + lines.length * 76)}
    >
      <div
        style={{
          ...scene.panel,
          width,
          padding: "0 26px 10px",
          borderColor: edge,
          borderRadius: 24,
          background: dark ? "#1a1918" : "#fff",
          boxShadow: inline
            ? "none"
            : dark
              ? "0 26px 60px #0007, inset 0 1px #ffffff0a"
              : "0 24px 60px #3325111a",
          letterSpacing: "-.016em",
        }}
      >
        <div
          style={{ display: "flex", alignItems: "center", height: 72, gap: 12 }}
        >
          <svg
            aria-hidden="true"
            width="25"
            height="25"
            viewBox="0 0 24 24"
            fill="none"
            stroke={accent}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ flexShrink: 0 }}
          >
            <path d="M12 20h9M4 16 17 3a2.83 2.83 0 0 1 4 4L8 20l-5 1zM14 6l4 4" />
          </svg>
          <span
            style={{
              ...motionClip,
              fontSize: compact ? 19 : 23,
              fontWeight: 600,
            }}
          >
            {title}
          </span>
          <span
            style={{
              marginLeft: "auto",
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: inline ? 16 : 18,
              color: muted,
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: finished ? color : accent,
                opacity: finished ? 1 : pulse,
              }}
            />
            {finished ? "Ready" : "Writing"}
          </span>
        </div>
        {lines.map((line, row) => (
          <div
            key={row}
            style={{
              boxSizing: "border-box",
              minHeight: inline ? 62 : 76,
              borderTop: `1px solid ${edge}`,
              display: "flex",
              alignItems: "center",
              gap: 16,
              padding: "12px 0",
            }}
          >
            <span
              style={{
                fontSize: inline ? 15 : 18,
                fontVariantNumeric: "tabular-nums",
                color: muted,
                opacity: line.some(
                  (word) => frame >= elements[word.index].start,
                )
                  ? 1
                  : 0.35,
              }}
            >
              {String(row + 1).padStart(2, "0")}
            </span>
            <div
              style={{
                minWidth: 0,
                fontSize: compact ? 17 : inline ? 20 : 26,
                lineHeight: 1.45,
                overflowWrap: "anywhere",
                color: muted,
              }}
            >
              {line.map(({ index, label, bold }, i) => {
                const p = motionEase(elements[index].progress(frame));
                return (
                  <span key={index}>
                    {i > 0 && " "}
                    <span
                      style={{
                        opacity: p,
                        position: "relative",
                        top: 3 * (1 - p),
                        color: bold ? color : muted,
                        fontWeight: bold ? 650 : 500,
                      }}
                    >
                      {label}
                    </span>
                    {!finished && cursor === index && (
                      <span style={{ position: "relative" }}>
                        <span
                          style={{
                            position: "absolute",
                            left: 2,
                            top: "0.1em",
                            height: "1em",
                            width: 3,
                            borderRadius: 2,
                            background: accent,
                            opacity: pulse,
                          }}
                        />
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </ProductStage>
  );
}
