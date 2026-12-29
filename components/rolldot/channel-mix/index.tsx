"use client";

import {
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import {
  type ChannelMixId,
  channelMixTimeline,
  defaultLabels,
} from "./timeline";

function numbers(input: string | number[] | undefined) {
  return typeof input === "string"
    ? input.split(",").map((token) => (token.trim() ? Number(token) : NaN))
    : input;
}

export interface ChannelMixProps extends ProductMotionProps {
  /** Draws only the card, without the stage background, to place it in your own layout. */
  inline?: boolean;
  /** Three starting amounts, as an array or comma-separated text. Negative or invalid entries count as 0. */
  previous?: number[] | string;
  /** Three end amounts, as an array or comma-separated text. Negative or invalid entries count as 0. */
  values?: number[] | string;
  /** Names of the three rows. Missing names are filled in, and more than three are ignored. */
  labels?: string[];
  /** Text before each amount, such as a currency sign. */
  prefix?: string;
  /** Heading above the bar. */
  title?: string;
  /** Time for the amounts to change from previous to values, in frames at 30 fps. */
  duration?: number;
  /** Moves, trims or stretches single parts: "distribution". */
  timing?: Timing<ChannelMixId>;
}

const money = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

function amount(value: number) {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

// Allocate spare units to the biggest fractions so the rows add up to the total.
function roundRows(numbers: number[], total: number) {
  const rounded = numbers.map(Math.floor);
  const remaining = Math.round(total) - rounded.reduce((a, b) => a + b, 0);
  const fractions = numbers.map((n, i) => ({ i, fraction: n - rounded[i] }));
  fractions.sort((a, b) => b.fraction - a.fraction);
  for (const { i } of fractions.slice(0, remaining)) rounded[i]++;
  return rounded;
}

export function ChannelMix(props: ChannelMixProps) {
  const {
    inline = false,

    labels = defaultLabels,
    title = "Revenue by channel",
    prefix = "$",
    accent = "#ff5834",
  } = props;
  const previous = numbers(props.previous) ?? [20000, 28000, 32000];
  const values = numbers(props.values) ?? [48000, 28800, 19200];
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    ink: props.ink ?? (dark ? "#fafafa" : "#191919"),
    background: props.background ?? (dark ? "#101010" : "#ededee"),
  });
  const timeline = useTimeline(
    channelMixTimeline,
    props,
    scene.length,
    props.timing,
  );
  const progress = motionEase(
    timeline.get("distribution").progress(scene.frame),
  );
  const amounts = defaultLabels.map((_, i) => {
    const start = amount(previous[i]);
    return start + (amount(values[i]) - start) * progress;
  });
  const total = amounts.reduce((sum, n) => sum + n, 0);
  const shares = amounts.map((n) => (total ? (n / total) * 100 : 0));
  const dollars = roundRows(amounts, total);
  const percentages = roundRows(shares, total ? 100 : 0);
  const muted = dark ? "#99999f" : "#626267";
  const edge = dark ? "#ffffff18" : "#19191918";
  const surface = dark ? "#191919" : "#ffffff";
  const colors = [
    accent,
    dark ? "#dedee1" : "#38383d",
    dark ? "#696970" : "#a8a8ae",
  ];

  return (
    <ProductStage
      scene={scene}
      inline={inline}
      designWidth={600}
      designHeight={338}
    >
      <div
        style={{
          ...scene.panel,
          width: 440,
          height: 220,
          flexShrink: 0,
          padding: 24,
          borderColor: edge,
          borderRadius: 22,
          background: surface,
          boxShadow: inline
            ? "none"
            : dark
              ? "0 24px 60px #0006"
              : "0 24px 60px #0001",
          fontVariantNumeric: "tabular-nums",
          letterSpacing: "-.016em",
        }}
      >
        <div
          style={{
            ...motionClip,
            fontSize: 19,
            fontWeight: 500,
            lineHeight: "24px",
          }}
        >
          {title}
        </div>
        <div
          aria-hidden="true"
          style={{
            display: "flex",
            height: 16,
            margin: "18px 0 16px",
            borderRadius: 5,
            overflow: "hidden",
            background: edge,
          }}
        >
          {defaultLabels.map((key, i) => (
            <div
              key={key}
              style={{
                width: `${shares[i]}%`,
                background: colors[i],
                boxShadow: shares.slice(0, i).some((n) => n > 0)
                  ? `inset 2px 0 ${surface}`
                  : "none",
              }}
            />
          ))}
        </div>
        {defaultLabels.map((key, i) => (
          <div
            key={key}
            style={{
              display: "grid",
              gridTemplateColumns: "10px minmax(0, 1fr) 146px 60px",
              alignItems: "center",
              gap: 10,
              height: 32,
              fontSize: 16,
            }}
          >
            <span
              style={{ height: 10, borderRadius: 3, background: colors[i] }}
            />
            <span style={motionClip}>{labels[i] ?? key}</span>
            <span
              style={{ ...motionClip, textAlign: "right", fontWeight: 600 }}
            >
              {prefix}
              {money.format(dollars[i])}
            </span>
            <span style={{ color: muted, textAlign: "right" }}>
              {percentages[i]}%
            </span>
          </div>
        ))}
      </div>
    </ProductStage>
  );
}
