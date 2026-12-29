"use client";

import {
  motionClamp,
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type AgentActivityId, agentActivityTimeline } from "./timeline";

export interface AgentActivityProps extends ProductMotionProps {
  /** Draws only the panel, without the stage background, to place it in your own layout. */
  inline?: boolean;
  /** Task names, one row each, completed one after another. An empty list shows the example tasks. */
  steps?: string[];
  /** Number of accounts in the header "Checked X of Y accounts", at least 1. X counts up as the steps progress. */
  total?: number;
  /** Time for all steps together, in frames at 30 fps. Each step gets an equal share. */
  duration?: number;
  /** Panel width in pixels, before scaling. Below 540, the tick marks are hidden and text gets smaller. */
  width?: number;
  /** Moves, trims or stretches single parts: "step:0", "step:1" and so on. */
  timing?: Timing<AgentActivityId>;
}

export function AgentActivity(props: AgentActivityProps) {
  const { inline = false, width = 840, accent = "#ff5834" } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    ink: props.ink ?? (dark ? "#faf8f3" : "#1a1918"),
    background: props.background ?? (dark ? "#10100f" : "#eae8e3"),
  });
  const { frame, length, color } = scene;
  const { elements } = useTimeline(
    agentActivityTimeline,
    props,
    length,
    props.timing,
  );
  const total = Math.max(1, Math.round(props.total ?? 48));
  const progress =
    elements.reduce((sum, step) => sum + step.progress(frame), 0) /
    elements.length;
  const checked = Math.floor(total * progress);
  const muted = dark ? "#b5b2ab" : "#615e59";
  const edge = dark ? "#faf8f31c" : "#1a19181f";
  const surface = dark ? "#1a1918" : "#fff";
  const compact = width < 540;
  const ticks = Math.min(total, Math.max(1, Math.floor((width - 425) / 8)));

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
          width,
          padding: "0 26px 10px",
          borderColor: edge,
          borderRadius: 24,
          background: surface,
          boxShadow: inline
            ? "none"
            : dark
              ? "0 26px 60px #0007, inset 0 1px #ffffff0a"
              : "0 24px 60px #3325111a",
          fontVariantNumeric: "tabular-nums",
          letterSpacing: "-.016em",
        }}
      >
        <div
          style={{ display: "flex", alignItems: "center", height: 72, gap: 24 }}
        >
          <span
            style={{
              ...motionClip,
              color: muted,
              fontSize: compact ? 19 : 23,
              fontWeight: 500,
            }}
          >
            Checked <span style={{ color, fontWeight: 650 }}>{checked}</span> of{" "}
            {total} {total === 1 ? "account" : "accounts"}
          </span>
          {!compact && (
            <div
              style={{
                display: "flex",
                marginLeft: "auto",
                alignItems: "center",
                gap: 4,
              }}
            >
              {Array.from({ length: ticks }, (_, index) => {
                const fill = motionClamp(progress * ticks - index);
                return (
                  <span
                    key={index}
                    style={{
                      width: 4,
                      height: 19 + 7 * Math.sin(Math.PI * fill),
                      borderRadius: 2,
                      background: edge,
                      overflow: "hidden",
                    }}
                  >
                    <span
                      style={{
                        display: "block",
                        height: "100%",
                        background: accent,
                        opacity: fill,
                      }}
                    />
                  </span>
                );
              })}
            </div>
          )}
        </div>
        {elements.map((step) => {
          const p = step.progress(frame);
          const done = p >= 1;
          const active = frame >= step.start && !done;
          const finish = motionEase((p - 0.8) / 0.2);
          return (
            <div
              key={step.id}
              style={{
                boxSizing: "border-box",
                height: 56,
                display: "flex",
                alignItems: "center",
                gap: 14,
                borderTop: `1px solid ${edge}`,
                fontSize: compact ? 17 : 20,
                color: active ? color : muted,
              }}
            >
              <svg
                aria-hidden="true"
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ flexShrink: 0 }}
              >
                <circle cx="12" cy="12" r="10" stroke={edge} />
                <circle
                  cx="12"
                  cy="12"
                  r="10"
                  stroke={accent}
                  pathLength="1"
                  strokeDasharray="1"
                  strokeDashoffset={1 - p}
                  transform="rotate(-90 12 12)"
                  opacity={1 - finish}
                />
                <circle cx="12" cy="12" r={11 * finish} fill={color} />
                <path
                  d="m7.5 12 3 3 6-6"
                  stroke={surface}
                  strokeWidth="2.4"
                  pathLength="1"
                  strokeDasharray="1"
                  strokeDashoffset={1 - finish}
                  opacity={finish}
                />
              </svg>
              <span
                style={{
                  ...motionClip,
                  flex: 1,
                  fontWeight: active ? 600 : 500,
                }}
              >
                {step.label}
              </span>
              <span
                style={{
                  fontSize: 16,
                  color: active ? color : muted,
                  opacity: active ? 1 : 0.8,
                }}
              >
                {done ? "Done" : active ? `${Math.floor(p * 100)}%` : "Queued"}
              </span>
            </div>
          );
        })}
      </div>
    </ProductStage>
  );
}
