"use client";

import type { ReactNode } from "react";
import {
  motionClamp,
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { Beams, WALL } from "./beams";
import {
  defaultReasons,
  type ResultRevealId,
  resultRevealTimeline,
} from "./timeline";

export interface ResultRevealProps extends ProductMotionProps {
  /** Draws only the panel, without the stage background, to place it in your own layout. */
  inline?: boolean;
  /** Account names, one row each, up to three, and an empty list shows examples. Ignored with children. */
  names?: string[];
  /** Risk signal text per row, matched by position, with a dash for a missing one. Ignored with children. */
  reasons?: string[];
  /** Risk score per row, 0 to 100, counted up with its bar, and missing ones are filled in. Ignored with children. */
  scores?: number[];
  /** Time when the first row or your children start to appear, in frames at 30 fps. */
  revealAt?: number;
  /** Panel width in pixels, before scaling. The filmed beams stay at 520 or more, the flat panel moves the reason under the name below 720. */
  width?: number;
  /** Your content on one plate in place of the rows. It fades in over placeholder lines. */
  children?: ReactNode;
  /** Moves, trims or stretches single parts: "row:0", "row:1", "row:2", or "content" with children. */
  timing?: Timing<ResultRevealId>;
}

const defaultScores = [92, 86, 81];

function Placeholder({
  frame,
  index,
  edge,
}: {
  frame: number;
  index: number;
  edge: string;
}) {
  const sweep = ((((frame - index * 4) % 40) + 40) % 40) / 40;
  return (
    <div
      style={{
        display: "flex",
        gap: 14,
        alignItems: "center",
        height: 72,
        opacity: 0.6 + 0.4 * Math.sin(sweep * Math.PI) ** 2,
      }}
    >
      <div
        style={{ width: 38, height: 38, borderRadius: 12, background: edge }}
      />
      <div
        style={{
          width: `${[17, 13, 16][index]}%`,
          height: 15,
          borderRadius: 6,
          background: edge,
        }}
      />
      <div
        style={{
          marginLeft: "auto",
          width: "36%",
          height: 12,
          borderRadius: 6,
          background: edge,
        }}
      />
      <div
        style={{
          marginLeft: "auto",
          width: "17%",
          height: 14,
          borderRadius: 6,
          background: edge,
        }}
      />
    </div>
  );
}

export function ResultReveal(props: ResultRevealProps) {
  const {
    inline = false,
    width = 840,
    accent = "#ff5834",
    children,
    reasons = defaultReasons,
    scores = defaultScores,
  } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    ink: props.ink ?? (dark ? "#faf8f3" : "#1a1918"),
    background: props.background ?? (inline ? undefined : WALL[dark ? 0 : 1]),
  });
  const { frame, length, color } = scene;
  const { elements } = useTimeline(
    resultRevealTimeline,
    props,
    length,
    props.timing,
  );
  const muted = dark ? "#b5b2ab" : "#615e59";
  const edge = dark ? "#faf8f31c" : "#1a19181f";
  const compact = width < 720;
  const grid = {
    display: "grid",
    gridTemplateColumns: compact
      ? "minmax(0,1fr) 100px"
      : "minmax(0,1fr) minmax(0,1.35fr) 148px",
    alignItems: "center",
    columnGap: 16,
  };
  const custom = children != null;
  const content = custom ? motionEase(elements[0].progress(frame)) : 0;
  const count = (progress: number, index: number) =>
    Math.round(
      100 *
        motionClamp((scores[index] ?? defaultScores[index]) / 100) *
        motionEase(progress),
    );
  // Alone in its frame each result is a heavy beam that falls over to its finished face. Inline or on a transparent
  // background it is part of another picture: the bare panel, flat and still.
  if (!inline && props.background !== "transparent")
    return (
      <Beams
        scene={scene}
        width={width}
        content={custom ? { node: children, shown: content } : undefined}
        rows={
          custom
            ? []
            : elements.map((row, index) => ({
                id: row.id,
                name: row.label,
                reason: reasons[index] ?? "—",
                value: count(row.progress(frame), index),
                digits: String(count(1, index)).length,
                progress: row.progress(frame),
              }))
        }
      />
    );

  return (
    <ProductStage
      scene={scene}
      inline={inline}
      designWidth={Math.max(1080, width + 200)}
      designHeight={600}
    >
      <div
        style={{
          ...scene.panel,
          position: "relative",
          width,
          padding: compact ? "0 18px 8px" : "0 26px 8px",
          borderColor: edge,
          borderRadius: 24,
          background: dark ? "#1a1918" : "#fff",
          boxShadow: inline
            ? "none"
            : dark
              ? "0 26px 60px #0007, inset 0 1px #ffffff0a"
              : "0 24px 60px #3325111a",
          fontVariantNumeric: "tabular-nums",
          letterSpacing: "-.016em",
          overflow: "hidden",
        }}
      >
        {custom ? (
          <div style={{ position: "relative", height: 274, fontSize: 22 }}>
            {content < 1 && (
              <div
                style={{
                  position: "absolute",
                  inset: "33px 0 auto",
                  opacity: 1 - content,
                }}
              >
                {[0, 1, 2].map((index) => (
                  <Placeholder
                    key={index}
                    index={index}
                    frame={frame}
                    edge={edge}
                  />
                ))}
              </div>
            )}
            <div
              style={{
                position: "absolute",
                inset: "8px 0 0",
                display: "grid",
                alignItems: "center",
                opacity: content,
                transform: `translateY(${12 * (1 - content)}px)`,
              }}
            >
              {children}
            </div>
          </div>
        ) : (
          <>
            <div
              style={{
                ...grid,
                height: 58,
                color: muted,
                fontSize: 17,
                fontWeight: 550,
              }}
            >
              <span>Account</span>
              {!compact && <span>Risk signal</span>}
              <span style={{ textAlign: "right" }}>Risk score</span>
            </div>
            {elements.map((row, index) => {
              const progress = row.progress(frame);
              const enter = motionEase(progress * 1.6);
              const value = count(progress, index);
              const signal = (
                <span
                  style={{
                    ...motionClip,
                    color: muted,
                    fontSize: compact ? 15 : 19,
                  }}
                >
                  {reasons[index] ?? "—"}
                </span>
              );
              return (
                <div
                  key={row.id}
                  style={{
                    position: "relative",
                    boxSizing: "border-box",
                    height: 72,
                    borderTop: `1px solid ${edge}`,
                  }}
                >
                  {enter < 1 && (
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        opacity: 1 - enter,
                      }}
                    >
                      <Placeholder index={index} frame={frame} edge={edge} />
                    </div>
                  )}
                  <div
                    style={{
                      ...grid,
                      height: "100%",
                      opacity: enter,
                      transform: `translateY(${9 * (1 - enter)}px)`,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        minWidth: 0,
                      }}
                    >
                      {width >= 500 && (
                        <span
                          style={{
                            display: "grid",
                            placeItems: "center",
                            flexShrink: 0,
                            width: 38,
                            height: 38,
                            background: dark ? "#2b2a28" : "#f5f4f1",
                            borderRadius: 12,
                            boxShadow: `inset 0 0 0 1px ${edge}`,
                            fontSize: 19,
                            fontWeight: 650,
                          }}
                        >
                          {Array.from(row.label.trim())[0]?.toUpperCase()}
                        </span>
                      )}
                      <div style={{ display: "grid", minWidth: 0, gap: 3 }}>
                        <span
                          style={{
                            ...motionClip,
                            fontSize: compact ? 19 : 22,
                            fontWeight: 600,
                          }}
                        >
                          {row.label}
                        </span>
                        {compact && signal}
                      </div>
                    </div>
                    {!compact && signal}
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "flex-end",
                        gap: compact ? 8 : 14,
                      }}
                    >
                      <svg
                        aria-hidden="true"
                        width={compact ? 50 : 90}
                        height="20"
                        viewBox="0 0 100 20"
                        preserveAspectRatio="none"
                      >
                        <path
                          d="M0 10H100"
                          stroke={edge}
                          strokeWidth="18"
                          strokeDasharray="6 4"
                        />
                        <path
                          d={`M0 10H${value}`}
                          stroke={accent}
                          strokeWidth="18"
                          strokeDasharray="6 4"
                        />
                      </svg>
                      <span
                        style={{
                          textAlign: "right",
                          minWidth: 40,
                          color,
                          fontSize: compact ? 21 : 24,
                          fontWeight: 650,
                        }}
                      >
                        {value}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>
    </ProductStage>
  );
}
