import { Fragment } from "react";
import {
  motionClip,
  motionEase,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { useTimeline } from "@/lib/rolldot/timeline";
import type { RetentionGridProps } from ".";
import { retentionGridTimeline } from "./timeline";

const defaultData = [
  [100, 74, 58, 46, 39, 34],
  [100, 78, 64, 52, 45],
  [100, 71, 56, 49],
  [100, 83, 69],
  [100, 86],
  [100],
];

/** The rows of `data`, NaN where a cell of the text is empty. */
export const rowsOf = (input: RetentionGridProps["data"] = defaultData) =>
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

/** The clock and the colors, the same for the card and the house. */
export const useGridScene = (props: RetentionGridProps) =>
  useProductMotion({
    ...props,
    accent: props.accent ?? "#ff5834",
    ink: props.ink ?? (props.theme !== "light" ? "#fafafa" : "#191919"),
  });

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

/**
 * The flat card: what `inline` and a transparent background draw. Scenes that
 * only need the card import it from here and stay free of the house.
 */
export function RetentionGridCard(props: RetentionGridProps) {
  const {
    title = "Customer retention",
    inline = false,
    accent = "#ff5834",
  } = props;
  const data = rowsOf(props.data);
  const dark = props.theme !== "light";
  const scene = useGridScene(props);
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
