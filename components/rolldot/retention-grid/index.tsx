"use client";

import { Fragment } from "react";
import {
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type RetentionGridId, retentionGridTimeline } from "./timeline";

export interface RetentionGridProps extends ProductMotionProps {
  /** Draws only the card, without backdrop or fit to the frame, so it can sit inside your own layout. */
  inline?: boolean;
  /** Animates only the newest month of each row. The earlier months are visible from the start. */
  latestOnly?: boolean;
  /** Heading of the card. */
  title?: string;
  /** Row names from top to bottom, up to six. If empty, month names from Oct are used, one per row of data. */
  cohorts?: string[];
  /** Percent per row and month, up to 6 by 6, clamped to 0 to 100. As text: commas split months, "/" splits rows. */
  data?: number[][] | string;
  /** Length of the reveal in frames at 30 fps. The rows fill one after another within this time. */
  duration?: number;
  /** Moves, trims or stretches single rows: "row:0", "row:1" and so on up to "row:5". */
  timing?: Timing<RetentionGridId>;
}

const defaultData = [
  [100, 74, 58, 46, 39, 34],
  [100, 78, 64, 52, 45],
  [100, 71, 56, 49],
  [100, 83, 69],
  [100, 86],
  [100],
];

const months = [0, 1, 2, 3, 4, 5];

function heat(accent: string, value: number) {
  const intensity = 0.22 + 0.78 * (value / 100);
  const background = `color-mix(in srgb, ${accent} ${intensity * 100}%, black)`;
  // Pick a legible foreground even when the accent changes.
  const hex = accent.replace(
    /^#([\da-f])([\da-f])([\da-f])$/i,
    "#$1$1$2$2$3$3",
  );
  const linear = (start: number) => {
    const channel =
      (Number.parseInt(hex.slice(start, start + 2), 16) * intensity) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  };
  const luminance =
    0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
  return { background, color: luminance > 0.179 ? "#000" : "#fff" };
}

export function RetentionGrid(props: RetentionGridProps) {
  const {
    title = "Customer retention",
    inline = false,
    data: input = defaultData,
    accent = "#ff5834",
  } = props;
  const data =
    typeof input === "string"
      ? input
          .split("/")
          .slice(0, 6)
          .map((row) =>
            row
              .split(",")
              .slice(0, 6)
              .map((cell) => (cell.trim() ? Number(cell) : NaN)),
          )
      : input;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    ink: props.ink ?? (dark ? "#fafafa" : "#191919"),
    background: props.background ?? (dark ? "#10100f" : "#eae8e3"),
  });
  const { elements } = useTimeline(
    retentionGridTimeline,
    props,
    scene.length,
    props.timing,
  );
  const muted = dark ? "#99999f" : "#68686e";
  const empty = dark ? "#ffffff09" : "#19191909";

  return (
    <ProductStage
      scene={scene}
      inline={inline}
      designWidth={820}
      designHeight={480}
    >
      <div
        style={{
          ...scene.panel,
          width: inline ? 440 : 648,
          height: 416,
          padding: 24,
          borderColor: dark ? "#ffffff18" : "#19191918",
          borderRadius: 22,
          background: dark ? "#191919" : "#fff",
          boxShadow: inline
            ? "none"
            : dark
              ? "0 26px 60px #0007"
              : "0 24px 60px #3325111a",
          display: "grid",
          gridTemplateRows: inline ? "24px 279px 18px" : "30px 279px 24px",
          alignContent: "space-between",
          fontVariantNumeric: "tabular-nums",
          fontSize: inline ? 13 : 18,
          letterSpacing: "-.015em",
        }}
      >
        <div
          style={{
            ...motionClip,
            fontSize: inline ? 19 : 23,
            fontWeight: 500,
            letterSpacing: "-.03em",
          }}
        >
          {title}
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `${inline ? 54 : 80}px repeat(6, minmax(0, 1fr))`,
            gridTemplateRows: `21px repeat(${elements.length}, minmax(0, 1fr))`,
            gap: 5,
            color: muted,
            textAlign: "center",
            alignItems: "center",
          }}
        >
          <span style={{ textAlign: "left" }}>Cohort</span>
          {months.map((month) => (
            <span key={month}>M{month}</span>
          ))}
          {elements.map((row, i) => {
            const progress = row.progress(scene.frame);
            const values = data[i] ?? [];
            const last = Math.max(
              0,
              Math.min(values.length, months.length) - 1,
            );
            return (
              <Fragment key={row.id}>
                <span
                  style={{
                    ...motionClip,
                    textAlign: "left",
                    fontSize: inline ? 14 : 18,
                    color: progress > 0 ? scene.color : muted,
                  }}
                >
                  {row.label}
                </span>
                {months.map((month) => {
                  const value = values[month];
                  const pct = Math.max(0, Math.min(100, Math.round(value)));
                  const offset = last ? (month / last) * 0.42 : 0;
                  const reveal =
                    props.latestOnly && month < last
                      ? 1
                      : motionEase((progress - offset) / (last ? 0.58 : 1));
                  return (
                    <div
                      key={month}
                      style={{
                        alignSelf: "stretch",
                        background: empty,
                        borderRadius: 7,
                      }}
                    >
                      {Number.isFinite(value) && (
                        <span
                          style={{
                            ...heat(accent, pct),
                            display: "grid",
                            placeItems: "center",
                            height: "100%",
                            borderRadius: "inherit",
                            fontWeight: 600,
                            opacity: reveal,
                            transform: `scale(${0.86 + reveal * 0.14})`,
                          }}
                        >
                          {pct}%
                        </span>
                      )}
                    </div>
                  );
                })}
              </Fragment>
            );
          })}
        </div>
        <div
          style={{
            display: "flex",
            gap: 4,
            alignItems: "center",
            color: muted,
          }}
        >
          <span style={{ marginRight: "auto" }}>Months since signup</span>
          <span style={{ marginRight: 4 }}>0%</span>
          {[0, 20, 40, 60, 80, 100].map((value) => (
            <span
              key={value}
              style={{
                width: inline ? 15 : 22,
                height: inline ? 10 : 14,
                borderRadius: 3,
                background: heat(accent, value).background,
              }}
            />
          ))}
          <span style={{ marginLeft: 4 }}>100%</span>
        </div>
      </div>
    </ProductStage>
  );
}
