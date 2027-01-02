"use client";

import {
  motionClip,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { ChannelMixCard } from "../channel-mix/card";
import { MetricPulse } from "../metric-pulse";
import { RangeSwitch } from "../range-switch";
import { RetentionGridCard } from "../retention-grid/card";
import { TargetTrackerCard } from "../target-tracker/card";
import { TrendCompareCard } from "../trend-compare/card";
import { type RevenueDashboardId, revenueDashboardTimeline } from "./timeline";

export interface RevenueDashboardProps extends ProductMotionProps {
  /** Draws only the card, without backdrop or fit to the frame, so it can sit inside your own layout. */
  inline?: boolean;
  /** Company name next to the logo mark at the top. An empty string hides both. */
  brand?: string;
  /** February revenue, the value the numbers start from. Rounded, and negative values count as 0. */
  from?: number;
  /** March revenue, the value the numbers change to. Rounded, and negative values count as 0. */
  to?: number;
  /** Monthly revenue goal of the target tile. Rounded and at least 1. */
  target?: number;
  /** Currency sign in front of the money amounts. */
  prefix?: string;
  /** Moves, trims or stretches single parts: "update", "trend", "retention". */
  timing?: Timing<RevenueDashboardId>;
}

function channels(total: number, directShare: number) {
  const direct = Math.round(total * directShare);
  const partners = Math.round(total * 0.2);
  return [direct, total - direct - partners, partners];
}

export function RevenueDashboard(props: RevenueDashboardProps) {
  const {
    theme = "dark",
    accent = "#ff5834",
    brand = "Monthra",
    prefix = "$",
    target = 100000,
    delay = 0,
    speed = 1,
  } = props;
  const dark = theme === "dark";
  const scene = useProductMotion({
    ...props,
    accent,
    ink: props.ink ?? (dark ? "#fafafa" : "#191919"),
    background: props.background ?? (dark ? "#101010" : "#efefef"),
  });
  const timeline = useTimeline(
    revenueDashboardTimeline,
    props,
    scene.length,
    props.timing,
  );
  const update = timeline.get("update");
  const tile = {
    inline: true,
    theme,
    accent,
    ink: scene.color,
    fontFamily: props.fontFamily,
    speed,
  };
  // Each inline tile reads the composition clock. Convert only its start to pre-speed frames.
  function cue(id: RevenueDashboardId) {
    const { start, length } = timeline.get(id);
    return { delay: delay + start / speed, duration: length };
  }
  const summary = { ...tile, ...cue("update"), prefix };
  const from = Math.max(0, Math.round(props.from ?? 80000));
  const to = Math.max(0, Math.round(props.to ?? 96000));
  const previous = [34, 38, 47, 43, 54, 61, 55, 66, 74, 70, 85, 90, 100].map(
    (pct) => Math.round((from * pct) / 100),
  );
  const current = [34, 43, 40, 57, 60, 54, 70, 73, 67, 85, 88, 83, 100].map(
    (pct) => Math.round((to * pct) / 100),
  );

  return (
    <ProductStage
      scene={scene}
      inline={props.inline}
      designWidth={1440}
      designHeight={810}
    >
      <div style={{ width: 1352 }}>
        <div
          style={{
            position: "relative",
            zIndex: 2,
            display: "flex",
            alignItems: "center",
            height: 48,
            gap: 12,
            marginBottom: 20,
          }}
        >
          {brand && (
            <>
              <svg
                aria-hidden="true"
                width={36}
                height={36}
                viewBox="0 0 36 36"
                fill={accent}
              >
                <path d="M1 30 12 6h7L8 30Zm11 0L23 6h7L19 30Zm11 0 8-17 4 8-4 9Z" />
              </svg>
              <span
                style={{
                  ...motionClip,
                  maxWidth: 620,
                  fontSize: 32,
                  fontWeight: 700,
                  letterSpacing: "-.055em",
                }}
              >
                {brand}
              </span>
              <span
                style={{
                  marginInline: 6,
                  color: dark ? "#555559" : "#adadb2",
                  fontSize: 27,
                  fontWeight: 400,
                }}
              >
                /
              </span>
            </>
          )}
          <span
            style={{
              ...motionClip,
              flex: 1,
              fontSize: 23,
              color: dark ? "#bcbcc2" : "#57575e",
            }}
          >
            Revenue overview
          </span>
          <RangeSwitch
            {...tile}
            delay={delay}
            clickAt={update.start}
            initial={1}
            selected={2}
            pointer
          />
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 440px)",
            gap: 16,
          }}
        >
          <MetricPulse
            {...summary}
            from={from}
            to={to}
            values={current}
            previous={previous}
          />
          <TargetTrackerCard {...summary} from={from} to={to} target={target} />
          <ChannelMixCard
            {...summary}
            previous={channels(from, 0.45)}
            values={channels(to, 0.5)}
          />
          <div style={{ gridColumn: "span 2" }}>
            <TrendCompareCard
              {...tile}
              {...cue("trend")}
              previous={previous}
              current={current}
              labels={["Start", "25%", "50%", "75%", "End"]}
              prefix={prefix}
            />
          </div>
          <RetentionGridCard latestOnly {...tile} {...cue("retention")} />
        </div>
      </div>
    </ProductStage>
  );
}
